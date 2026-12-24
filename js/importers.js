// 把外来文件变成统一的记录数组，不写存储。
import { zipEntries, zipStream, zipBytes, zipText } from './zip.js';
import { describeTable, mapTable, jsonRows, localDay, validRecord, roleOf, parseDate } from './import-table.js';
import { fromNotes } from './import-notes.js';
import { isTemplate, fromTemplate } from './template.js';
import { fromChat } from './import-chat.js';
export { parseDate, fromTable, mapTable } from './import-table.js';
export { fromNotes } from './import-notes.js';
export { fromChat, ASK_AI } from './import-chat.js';

const MAX_TEXT = 16 * 1024 * 1024;
const MAX_FILES = 400; // 一天一份的日记，一次能丢一年的
const readable = (e) => e?.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '无法读取，请先完整下载文件再试';
const invalidApple = '请选择苹果健康导出的 ZIP 或其中的导出 XML 文件';
const typeError = '这是肉身证券备份，请单独从「恢复备份」导入';

function tableResult(rows, today, kind = 'table', known) {
  const table = describeTable(rows);
  try { return { kind, table, ...readTable(table, today, known) }; }
  catch (e) { return { kind, table, recs: [], bad: [], error: readable(e) }; }
}

// “早餐”“训练”这类列里写的是话，不是一个数：按那天的一句话来读，其余的列照旧对应
const WORDY = /早|午|晚|餐|夜宵|宵夜|零食|饮食|吃|训练|力量|有氧|运动|锻炼|健身/;
export function readTable(table, today, known) {
  const { head, rows, roles } = table, has = (r) => roles.includes(r);
  const wordy = head.map((h, i) => {
    const r = roles[i], alone = r === 'meal' && !has('food') || r === 'sport' && !has('min') || r === 'lift' && !has('reps') || r === 'food' && rows.some((x) => /[\u4e00-\u9fff]{2}/.test((x[i] || '').replace(/千卡|大卡|大约/g, '')));
    return (alone || !r && WORDY.test(h) && !/目标|计划|备注|评价|剩|差/.test(h)) && !(has('type') || has('value'));
  });
  if (!has('date') || !wordy.some(Boolean)) return mapTable(table, today);
  const at = roles.indexOf('date'), text = rows.filter((r) => parseDate(r[at], today)).map((r) => [parseDate(r[at], today), ...head.map((h, i) => {
    const c = (r[i] || '').replace(/<br\s*\/?>/gi, '，').trim();
    return wordy[i] && c && !/^[-—/无]+$/.test(c) ? `${h}：${c}${/^\d{2,4}$/.test(c) && /早|午|晚|餐|宵|零食|饮食|吃/.test(h) ? '千卡' : ''}` : '';
  }).filter(Boolean)].join('\n')).join('\n');
  const { recs, miss, asks } = fromChat(text, { today, known });
  let rest = { recs: [], bad: [] };
  try { rest = mapTable({ ...table, roles: roles.map((r, i) => wordy[i] ? '' : r) }, today); } catch (e) { if (!recs.length && !asks.length) throw e; }
  return { recs: [...rest.recs, ...recs], bad: recs.length ? [] : rest.bad, miss, asks };
}

// Markdown 里的链接、图片、网页标签和笔记软件写在最前面的属性，都不是记录
const plain = (s) => s.replace(/^\ufeff/, '').replace(/^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?=\r?\n|$)/, (_, x) => x.split(/\r?\n/).filter((l) => /^(?:date|日期|day|weight|体重|sleep|睡眠)\s*[:：]/i.test(l)).sort((a, b) => /^(?:date|day|日期)/i.test(b) - /^(?:date|day|日期)/i.test(a)).join('\n').replace(/^weight/im, '体重').replace(/^sleep/im, '睡眠').replace(/^(?:date|day)\s*[:：]\s*['"]?([\d-]+).*$/im, '$1'))
  .replace(/^[^\p{L}\p{N}[\n]*(?:\[\[[^\]\n]*\]\][^\p{L}\p{N}[\n]*){2,}$/gmu, '').replace(/!\[[^\]]*\]\([^)]*\)|!\[\[[^\]]*\]\]|<!--[\s\S]*?-->|%%[\s\S]*?%%/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/<br\s*\/?>(?=[^|\n]*\n)/gi, '，').replace(/<\/?[a-z][^>\n]*>/gi, ' ').replace(/https?:\/\/[^\s）)，。]+/g, '');
const mdRows = (s) => s.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.includes('|') && !/^[-|:\s]+$/.test(l)).map((l) => l.replace(/^\||\|$/g, '').split('|').map((v) => v.trim()));
// 文件名里写了日期（2026-12-18.md），里面没写日期的就算那天；只写了年月的，给“18 日”这种标题补上年月
export function nameDate(name, today) {
  const m = name.match(/(?:^|\D)(20\d\d)[-_.年 ](\d{1,2})[-_.月 ](\d{1,2})(?!\d)/) || name.match(/(?:^|\D)(20\d\d)(\d\d)(\d\d)(?!\d)/), x = !m && name.match(/(\d{1,2})月(\d{1,2})[日号]/), y = name.match(/(?:^|\D)(20\d\d)[-_.年 ]?(\d{1,2})(?:月|(?=\D|$))/);
  const d = parseDate(m ? `${m[1]}-${m[2]}-${m[3]}` : x ? `${x[1]}-${x[2]}` : '', today);
  return { day: d && d <= today ? d : null, month: y && +y[2] >= 1 && +y[2] <= 12 ? `${y[1]}-${y[2].padStart(2, '0')}` : null };
}

// 粘贴或手打的文字。整本月记、表格、JSON 交给原来的规则，其余当成随口说的话来拆
export function readPaste(str, { today, day = today, now, known, month } = {}) {
  const s = str.trim(), said = plain(s), chat = () => ({ kind: 'chat', chat: true, ...fromChat(said, { today, day, now, known, month }) });
  if (!s || s.length > MAX_TEXT || /^https?:\/\/\S+$/i.test(s)) return readText(s, today);
  if (isTemplate(s)) return { kind: 'notes', ...fromTemplate(str, today) }; // 照模板写的月记，行号要和原文件对得上，不去掉开头的空行
  if (/^[{[]/.test(s)) {
    let data; try { data = JSON.parse(s); } catch { return chat(); }
    if (data?.app === 'roushen-securities') return readText(s, today);
    let rows; try { rows = jsonRows(data); } catch { return chat(); }
    // 没有日期列就算在选定的那天
    return rows[0].some((h) => ['date', 'time'].includes(roleOf(h))) && rows[0].some((h) => roleOf(h) === 'date') ? tableResult(rows, today, 'json') : tableResult(rows.map((r, i) => [i ? day : '日期', ...r]), today, 'json');
  }
  const first = s.split(/\r?\n/, 1)[0], cols = csvRows(first)[0] || [];
  const wide = /^\|?\s*(?:日期|date|记录日|交易日)\s*\|/im.test(s);
  const table = wide || cols.length > 1 && !/\d/.test(first) && s.includes('\n') && cols.filter((c) => roleOf(c)).length > 1;
  // 只贴了月记里的一两天：日期标题下面是“餐次｜内容｜热量”表，表外没有别的数字
  const daily = /^\s*\|?\s*餐次?\s*\|\s*内容\s*\|/m.test(s) && /^#{1,6}\s*(?:\d{4}|\d{1,2}\s*[-/.月])/m.test(s) && !/\d/.test(s.split(/\r?\n/).filter((l) => !/^\s*(?:\||#)/.test(l)).join(''));
  const monthly = daily || /^#{0,6}\s*(?:饮食与?睡眠|饮食|训练|健康)[^\n]{0,12}\d{4}\s*年\s*\d{1,2}\s*月|^\s*\|?\s*夜晚\s*[|\t]/m.test(s);
  if (!table && !monthly) return chat();
  // 表格外面还写了别的，两边都要读
  if (wide && !monthly) {
    const r = tableResult(mdRows(s), today, 'table', known), rest = plain(s.split(/\r?\n/).filter((l) => !l.includes('|')).join('\n')).trim();
    const more = /\d/.test(rest) ? fromChat(rest, { today, day, now, known, month }) : null;
    if (!r.recs.length && !r.asks?.length && more?.recs.length) return chat();
    return more?.recs.length || more?.asks.length ? { ...r, recs: [...r.recs, ...more.recs], miss: [...(r.miss || []), ...more.miss], asks: [...(r.asks || []), ...more.asks] } : r;
  }
  try {
    const rows = cols.length > 1 && !monthly && !cols.some((c) => roleOf(c) === 'date') ? csvRows(s).map((r, i) => [i ? day : '日期', ...r]) : null;
    const r = rows ? tableResult(rows, today) : readText(s, today);
    if (r.recs?.length || r.table) return r;
  } catch { /* 按表格或月记读不出来，再当普通文字读 */ }
  return chat();
}

export function readText(str, today) {
  const s = str.trim();
  if (!s) throw new Error('没有内容，请选择文件或粘贴记录');
  if (s.length > MAX_TEXT) throw new Error('内容过长，请按月分批导入');
  if (/^https?:\/\/\S+$/i.test(s)) throw new Error('请打开云文档，复制正文粘贴到这里，或从系统文件中选择云盘文件');
  if (/^[{[]/.test(s)) {
    let data;
    try { data = JSON.parse(s); } catch { throw new Error('JSON 不完整，请重新复制或下载'); }
    if (data?.app === 'roushen-securities' && data.state) return { kind: 'backup', text: s };
    return tableResult(jsonRows(data), today, 'json');
  }
  if (isTemplate(s)) return { kind: 'notes', ...fromTemplate(str, today) };
  const first = s.split(/\r?\n/, 1)[0];
  if (/^\|?\s*(?:日期|date|记录日|交易日)\s*\|/im.test(s)) {
    return tableResult(mdRows(s), today);
  }
  if (/^#{1,6}\s|^(?:饮食与睡眠|训练记录)|^\s*\|?\s*(?:夜晚|餐次?|食物)\s*[|\t]/m.test(s) ||
      /^(?:\d{4}[-/.年])?\d{1,2}[-/.月]\d{1,2}日?(?:[（( \t，,]|$)/.test(first)) {
    try { return { kind: 'notes', ...fromNotes(s, today) }; } catch (e) {
      const r = fromChat(s, { today });
      if (r.recs.length <= r.miss.length) throw e; // 多半是说明文档，不是记录
      return { kind: 'chat', ...r };
    }
  }
  return tableResult(csvRows(s), today);
}

// 一份文字，按文件名决定怎么读：表格文件要认列，其余当成写给人看的
export function readDoc(str, name, { today, day, known }) {
  if (!str.trim()) throw new Error('这份文件是空的');
  if (/\.(?:csv|tsv)$/i.test(name)) return tableResult(csvRows(str), today, 'table', known);
  const at = nameDate(name, today), r = readPaste(str, { today, day: at.day || day || today, month: at.month, known });
  if (r.kind !== 'backup' && !r.recs.length && !r.table && !r.asks?.length && !r.issues?.length && !r.notes?.length) throw new Error(r.miss?.length ? `没认出能记的。“${r.miss[0].text}”：${r.miss[0].why}` : '没读到饮食、睡眠、训练或体重');
  return r;
}
// Word：一段一行，表格的一行用竖线隔开，标题补上 #
function docxText(xml) {
  const words = (s) => [...s.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*>/g)].map((m) => m[1] ?? (m[2] === 'tab' ? '\t' : '\n')).join('');
  const paras = (s, sep) => [...s.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)].map((m) => (/<w:pStyle\s[^>]*w:val="(?:[1-6]|heading|标题)/i.test(m[1]) && !sep ? '## ' : '') + words(m[1])).join(sep || '\n');
  return unxml(paras(xml.replace(/<w:tr[\s>][\s\S]*?<\/w:tr>/g, (tr) => `<w:p><w:t>| ${[...tr.matchAll(/<w:tc[\s>][\s\S]*?<\/w:tc>/g)].map((c) => paras(c[0], '，')).join(' | ')} |</w:t></w:p>`)));
}

export async function readFile(file, onProgress, { today, mode = 'auto', day, known } = {}) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer()), name = file.name || '', opts = { today, day, known };
  if (mode !== 'restore' && mode !== 'apple') {
    if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44) throw new Error('PDF 读不了。请导出成 Word 或 Markdown，或者复制文字贴进来');
    if (/^(?:image|video|audio)\//.test(file.type) || /\.(?:jpe?g|png|heic|webp|gif|mp4|mov|m4a|mp3)$/i.test(name)) throw new Error('图片、视频和录音读不了。请把文字复制出来贴进来');
    if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error('旧版 Office 文件读不了，请另存为 .docx 或 .xlsx 再丢进来');
  }
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const list = await zipEntries(file);
    if (list.some((e) => e.name === 'xl/workbook.xml')) {
      if (mode === 'apple') throw new Error(invalidApple);
      return tableResult(await xlsxRows(file, list), today, 'table', known);
    }
    const word = list.find((e) => e.name === 'word/document.xml');
    if (word && mode !== 'apple') return readDoc(docxText(await zipText(file, word)), name, opts);
    // 只取健康主文件，跳过临床报告、运动路线和 macOS 的资源文件。
    const entries = list.filter((e) => !/(^|\/)(?:__MACOSX|[.])/.test(e.name));
    const xml = entries.filter((e) => /(?:^|\/)(?:export|导出|輸出|匯出|导出数据)\.xml$/i.test(e.name))[0]
      || entries.filter((e) => /\.xml$/i.test(e.name) && !/cda|^xl\/|^word\//i.test(e.name)).sort((a, b) => b.size - a.size)[0];
    if (xml && mode !== 'custom') return { kind: 'apple', ...await parseHealth(await zipStream(file, xml), xml.size, onProgress) };
    if (mode === 'apple') throw new Error(invalidApple);
    const docs = entries.filter((e) => /\.(md|markdown|txt|tsv|csv|json)$/i.test(e.name));
    if (!docs.length) throw new Error('压缩包中没有可用的月记或表格，请解压后直接选择文件');
    if (docs.length > MAX_FILES || docs.reduce((sum, e) => sum + e.size, 0) > MAX_TEXT) throw new Error('压缩包内容过多，请解压后按月选择');
    const sources = [];
    for (const doc of docs) {
      const name = doc.name.split('/').slice(-2).join('/');
      try {
        const result = readDoc(decode(await zipBytes(file, doc, MAX_TEXT)), name, opts);
        if (result.kind === 'backup') throw new Error(typeError);
        sources.push({ ...result, name });
      } catch (e) { sources.push({ name, error: readable(e), recs: [] }); }
    }
    return { kind: 'archive', sources };
  }
  if (/\.xml$/i.test(name)) {
    if (mode === 'custom') throw new Error('苹果健康 XML 请从「官方数据」导入');
    return { kind: 'apple', ...await parseHealth(file.stream(), file.size, onProgress) };
  }
  if (mode === 'apple') throw new Error(invalidApple);
  if (/\.xls$/i.test(name)) throw new Error('旧版 .xls 读不了，用 Excel 另存为 .xlsx 或 .csv 再导入');
  if (mode !== 'restore' && file.size > MAX_TEXT) throw new Error('单个文件超过 16 MB，请拆成几份再导入');
  return readDoc(decode(new Uint8Array(await file.arrayBuffer())), name, opts);
}

// 一次可选多个月份、同名的饮食和训练文件。坏文件单独报错，不影响其他文件预览。
export async function readInputs(files, { today, mode = 'custom', onProgress, day, known } = {}) {
  if (!files.length || files.length > MAX_FILES) throw new Error(`一次最多选 ${MAX_FILES} 个文件`);
  const sources = [];
  for (const [i, file] of files.entries()) {
    const name = file.name || '粘贴内容';
    try {
      const result = await readFile(file, (p) => onProgress?.((i + p) / files.length), { today, mode, day, known });
      if (result.kind === 'backup') throw new Error(typeError);
      if (result.sources) sources.push(...result.sources);
      else sources.push({ ...result, name });
    } catch (e) { sources.push({ name, error: readable(e), recs: [] }); }
    onProgress?.((i + 1) / files.length);
  }
  if (sources.length > MAX_FILES) throw new Error('文件过多，请分批导入');
  if (!sources.some((s) => s.recs.length || s.table || s.asks?.length)) throw new Error(sources[0].error || '没读到可用的记录');
  return sources;
}

// Excel 中文版另存的 CSV 常是 GBK 编码
export function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('gbk').decode(bytes); }
}
export function csvRows(str) {
  const s = str.replace(/^\ufeff/, ''), line = s.slice(0, s.search(/[\r\n]/) + 1 || undefined);
  const sep = line.includes('\t') ? '\t' : !line.includes(',') && line.includes(';') ? ';' : !line.includes(',') && line.includes('，') ? '，' : ',';
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += c; i++; } else quoted = false; } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => (h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : ENT[n] ?? m));
async function xlsxRows(file, list) {
  const texts = (s) => [...s.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join('');
  const ss = list.find((e) => e.name === 'xl/sharedStrings.xml');
  const shared = ss ? [...(await zipText(file, ss)).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1])) : [];
  const sheet = list.filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.name)).sort((a, b) => a.name.length - b.name.length || (a.name < b.name ? -1 : 1))[0];
  if (!sheet) throw new Error('表格里没有工作表');
  const rows = [];
  for (const m of (await zipText(file, sheet)).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of m[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = c[1].match(/\br="([A-Z]+)/)?.[1], type = c[1].match(/\bt="(\w+)"/)?.[1], v = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      const i = ref ? [...ref].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : row.length;
      if (i < 200) row[i] = (type === 's' ? shared[+v] : type === 'inlineStr' ? texts(c[2] || '') : unxml(v ?? '')) ?? '';
    }
    if (row.some(Boolean)) rows.push(Array.from(row, (x) => (x ?? '').trim()));
  }
  return rows;
}

// ---------- 表格 ----------
export const TEMPLATE = '\ufeff' + [
  '日期,时间,类型,项目,数值,次数',
  '2026-12-20,07:20,体重,,82.6,',
  '2026-12-20,07:00,睡眠,,7.5,',
  '2026-12-20,12:30,饮食,牛肉面,620,',
  '2026-12-20,18:30,力量,深蹲,100,5',
  '2026-12-20,19:30,有氧,跑步,30,',
].join('\r\n') + '\r\n';

// ---------- 苹果健康 ----------
const WORKOUT = { Walking: ['快走', 4.3], Running: ['跑步', 8.3], Cycling: ['骑车', 6.8], Swimming: ['游泳', 7], Hiking: ['徒步', 6], Elliptical: ['椭圆机', 5], Rowing: ['划船机', 7], StairClimbing: ['爬楼', 6.8], Stairs: ['爬楼', 6.8], StepTraining: ['爬楼', 6.8], JumpRope: ['跳绳', 11], HighIntensityIntervalTraining: ['HIIT', 8], Basketball: ['篮球', 6.5], Badminton: ['羽毛球', 5.5], Soccer: ['足球', 7], Tennis: ['网球', 7.3], TableTennis: ['乒乓球', 4], Yoga: ['瑜伽', 2.8], Pilates: ['普拉提', 3], SocialDance: ['跳舞', 5.5], CardioDance: ['跳舞', 5.5], Dance: ['跳舞', 5.5], TraditionalStrengthTraining: ['力量训练', 5], FunctionalStrengthTraining: ['力量训练', 5], CoreTraining: ['核心训练', 4], MixedCardio: ['有氧', 6], Cooldown: ['放松', 2.5] };
const attr = (s, n) => { const m = s.match(new RegExp(`\\s${n}="([^"]*)"`)); return m ? unxml(m[1]) : ''; };
// 取设备记录时的当地时间，不随导入时的时区变。
function wall(s) {
  const m = s.match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)/);
  if (!m || +m[1] < 1990 || +m[4] > 23 || +m[5] > 59 || +m[6] > 59) return NaN;
  const ms = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return new Date(ms).toISOString().slice(0, 10) === s.slice(0, 10) ? ms : NaN;
}
const iso = (ms) => new Date(ms).toISOString();

export async function parseHealth(stream, size, onProgress) {
  const TAG = /<(?:Record\b(?=[^>]*?\stype="(?:HKQuantityTypeIdentifierBodyMass|HKQuantityTypeIdentifierBodyFatPercentage|HKCategoryTypeIdentifierSleepAnalysis|HKQuantityTypeIdentifierDietaryEnergyConsumed)")|Workout\b|WorkoutStatistics\b|\/Workout\b|\/?HealthData\b)[^>]*>/g;
  const weight = new Map(), fats = new Map(), asleep = [], inBed = [], food = new Map(), work = [];
  let cur = null, started = false, ended = false;
  const take = (s) => {
    if (s.startsWith('<HealthData')) { started = true; return; }
    if (s.startsWith('</HealthData')) { ended = true; return; }
    if (s.startsWith('</Workout')) { cur = null; return; }
    if (s.startsWith('<WorkoutStatistics')) {
      if (cur && attr(s, 'type') === 'HKQuantityTypeIdentifierActiveEnergyBurned') cur.kcal = +attr(s, 'sum') / (attr(s, 'unit') === 'kJ' ? 4.184 : 1);
      return;
    }
    const a = wall(attr(s, 'startDate')), b = wall(attr(s, 'endDate'));
    if (Number.isNaN(a)) return;
    if (/^<Workout\s/.test(s)) {
      const type = attr(s, 'workoutActivityType').replace('HKWorkoutActivityType', ''), [name, met] = WORKOUT[type] || ['其他运动', 5], unit = attr(s, 'durationUnit');
      const min = +attr(s, 'duration') * (unit === 'hr' ? 60 : unit === 's' ? 1 / 60 : 1) || (b - a) / 6e4, total = +attr(s, 'totalEnergyBurned');
      cur = { a, name, met, min, kcal: total > 0 ? total / (attr(s, 'totalEnergyBurnedUnit') === 'kJ' ? 4.184 : 1) : null };
      work.push(cur);
      if (/\/>$/.test(s)) cur = null;
      return;
    }
    if (s.includes('BodyMass"')) {
      const kg = +attr(s, 'value') * (attr(s, 'unit') === 'lb' ? 0.45359237 : attr(s, 'unit') === 'st' ? 6.35029 : attr(s, 'unit') === 'g' ? 0.001 : 1);
      const d = localDay(iso(a).slice(0, 10), iso(a).slice(11, 16));
      if (kg >= 25 && kg <= 400 && (!weight.has(d) || weight.get(d).a > a)) weight.set(d, { a, kg });
    } else if (s.includes('BodyFatPercentage"')) {
      const v = +attr(s, 'value'), d = localDay(iso(a).slice(0, 10), iso(a).slice(11, 16));
      if (v > 0 && (!fats.has(d) || fats.get(d).a > a)) fats.set(d, { a, fat: v <= 1 ? v * 100 : v });
    } else if (s.includes('SleepAnalysis"')) {
      const v = attr(s, 'value');
      if (b > a) { if (v.includes('Asleep')) asleep.push([a, b]); else if (v.includes('InBed')) inBed.push([a, b]); }
    } else {
      const k = +attr(s, 'value') / (attr(s, 'unit') === 'kJ' ? 4.184 : 1), key = iso(a).slice(0, 16);
      if (k > 0) food.set(key, (food.get(key) || 0) + k);
    }
  };
  let buf = '', seen = 0, next = 0;
  const reader = stream.getReader(), dec = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    buf += done ? dec.decode() : dec.decode(value, { stream: true });
    const cut = done ? buf.length : buf.lastIndexOf('<');
    if (cut > 0) {
      for (const m of buf.slice(0, cut).matchAll(TAG)) take(m[0]);
      buf = buf.slice(cut);
    }
    if (buf.length > 4e6) { await reader.cancel(); throw new Error(invalidApple); }
    if (done) break;
    seen += value.length;
    if (seen > next) { next = seen + 4e6; onProgress?.(Math.min(0.99, seen / size)); await new Promise((r) => setTimeout(r)); }
  }
  if (started && !ended) throw new Error('苹果健康导出不完整，请重新下载或导出');
  const recs = [...weight].map(([d, w]) => ({ d, k: 'weight', t: iso(w.a).slice(11, 16), kg: w.kg, ...(fats.has(d) && { fat: fats.get(d).fat }) }));
  const nights = nightsOf(asleep), seenNight = new Set(nights.map((n) => n.d));
  const fallback = nightsOf(inBed).filter((n) => !seenNight.has(n.d));
  recs.push(...nights, ...fallback);
  const lastEnd = new Map();
  for (const w of work.sort((x, y) => x.a - y.a)) {
    if (!(w.min >= 1 && w.min <= 1440) || lastEnd.get(w.name) > w.a) continue;
    lastEnd.set(w.name, w.a + w.min * 6e4);
    const t = iso(w.a).slice(11, 16);
    recs.push({ d: localDay(iso(w.a).slice(0, 10), t), k: 'cardio', t, name: w.name, min: w.min, met: w.met, ...(w.kcal > 0 ? { kcal: w.kcal } : {}) });
  }
  for (const [k, kcal] of food) recs.push({ d: localDay(k.slice(0, 10), k.slice(11)), k: 'food', t: k.slice(11), name: '苹果健康饮食', kcal });
  const valid = recs.filter(validRecord);
  if (!valid.length) throw new Error('这份导出里没有可用的体重、睡眠、运动或饮食记录');
  return { recs: valid, bad: [], inBed: fallback.length, invalid: recs.length - valid.length };
}

// 多个设备会重复记录同一晚：先合并重叠时段，再取当晚最长的一整段
function nightsOf(list) {
  const nights = new Map();
  for (const [a, b] of list) {
    const d = iso(b + 6 * 36e5).slice(0, 10); // 晚上 6 点以后醒来的算第二天
    if (!nights.has(d)) nights.set(d, []);
    nights.get(d).push([a, b]);
  }
  return [...nights].map(([d, l]) => {
    l.sort((x, y) => x[0] - y[0]);
    const runs = [];
    for (const [a, b] of l) {
      const r = runs[runs.length - 1];
      if (r && a <= r.b + 2 * 36e5) { r.ms += Math.max(0, b - Math.max(a, r.b)); r.b = Math.max(r.b, b); } else runs.push({ a, b, ms: b - a });
    }
    const r = runs.sort((x, y) => y.ms - x.ms)[0];
    return { d, k: 'sleep', bed: iso(r.a).slice(11, 16), up: iso(r.b).slice(11, 16), h: r.ms / 36e5 };
  }).filter((n) => n.h >= 1 && n.h <= 16);
}
