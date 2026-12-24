// 本地解析中文月记。只读明确记录的字段，跳过目标、基线、计划和未报项。
import { addDays, ymd } from './engine.js';
import { SPORTS, isFood, catOf, findMove, mendName } from './foods.js';
import { lineSets, plainSets, paceOf, MOVE_WORD } from './import-chat.js';
import { amountIn, nutrientOf, nutritionIn, caffeineIn, dropNutrition } from './nutrition.js';
import { parseDate, parseTime, numeric, hoursIn, kgIn, fatIn, energyIn, workout, sleepRecord, localDay, validRecord } from './import-table.js';

export const DATE = /^((?:\d{4}\s*[-/.年]\s*)?\d{1,2}\s*[-/.月]\s*\d{1,2}日?)(?!\d|\s*(?:kg|公斤|千克|斤|磅|lb|g|克|千卡|大卡|kcal|小时|h\b|km|公里|米|m\b|%|[×xX*]\s*\d))/i; // “12.5 kg”不是 12 月 5 日
export const SPAN = /(\d{1,2}[:：]\d\d)\s*[-–—~～至→]\s*(\d{1,2}[:：]\d\d)/;
const SKIP = /^(?:未报|无记录|待补|未知|暂无|未同步|待算|[-—–]+$)|计划|目标|还差|还剩|建议|可选|未确认|没吃|未吃|下次|基线|对比/;
const NON_RECORD = /^(?:合计|对照|与.+对比|判定|未报|(?:训练|饮食|运动|明日|下次)?计划|课表|(?:训练|饮食|当日|每日)?目标|基线|参考)/;
export const cells = (line) => line.replace(/^\||\|$/g, '').split(line.includes('\t') ? '\t' : '|').map((s) => s.trim());
// 只写了是哪一顿、没写几点的，给一个排序用的时间。先看括号外面的字，免得“早餐（和昨晚一样）”算成晚餐
const MEAL_AT = [[/^早[餐饭]后/, '10:00'], [/^[午中][餐饭]后/, '16:00'], [/^晚[餐饭]后/, '21:00'], [/^早/, '08:00'], [/^[午中][餐饭]/, '12:30'], [/^晚[餐饭]/, '19:00'], [/睡前|夜宵|宵夜/, '22:00'], [/赛后|练后|运动后|晚间加餐|晚上加餐|夜间/, '21:00'], [/赛前|练前|运动前/, '18:00'], [/早/, '08:00'], [/上午/, '10:00'], [/加餐|下午/, '16:00'], [/午/, '12:30'], [/晚/, '19:00']];
const timeOf = (label) => MEAL_AT.find(([re]) => re.test(label.split(/[（(]/)[0]))?.[1];
const REPORT = /(\d{1,2}[:：]\d\d)\s*[^\d，,；;）)]{0,5}?(?:报|确认|提及|截图|更正|补)/; // “10:16 报”是什么时候说的，不是什么时候吃的
// 旧版给的名字和时间，用来认出以前导入过的同一条
const oldTime = (label) => /睡前|夜宵/.test(label) ? '22:00' : /加餐|下午/.test(label) ? '16:00' : /早/.test(label) ? '08:00' : /上午/.test(label) ? '10:00' : /午/.test(label) ? '12:30' : /赛后|练后/.test(label) ? '21:00' : '19:00';
export const isTotal = (s) => /^(?:全天|今日|当日|当天|全日|总计|合计)(?:饮食|总?摄入|总计|合计|热量|总热量|$)/.test(s);

export function night(row, year, today) {
  const [left, right] = row[0].split(/\s*(?:→|->|至)\s*/);
  if (!right) return null;
  const start = parseDate(year && !/^\d{4}/.test(left) ? year + '-' + left : left, today);
  if (!start) return null;
  const d = addDays(start, 1);
  // “12-31→01-01”跨年，“03-31→01”跨月。不能把夜晚整列算在入睡日。
  const end = /^\d{1,2}日?$/.test(right) ? +right.replace('日', '') === +d.slice(-2)
    : parseDate(/^\d{4}/.test(right) ? right : d.slice(0, 5) + right) === d;
  const span = row[1]?.match(SPAN), h = hoursIn(row[2]);
  if (!end || !h) return null;
  return sleepRecord(d, parseTime(span?.[1]), parseTime(span?.[2]), h);
}

// 吃都吃了，整餐跳过比估个数错得更多：“约 760–1040”取中间值，“165 + 85”相加。范围太宽的仍然不猜。
export function mealEnergy(raw) {
  const one = energyIn(raw);
  return one != null ? one : addUp(raw.replace(/千卡|大卡|kcal/gi, ''));
}
// 蛋白质那一栏：“约 32 g”“约 140–150 g”“约 18.4 g 起”
export function proteinIn(raw) {
  const s = raw.replace(/[（(].*?[）)]/g, '').replace(/(\d)\s*(?:g|克)/gi, '$1').replace(/以上|左右|起|\*/g, '').trim(), one = numeric(s), n = !s || SKIP.test(raw) ? null : one ?? addUp(s);
  return n >= 0 && n <= 600 ? n : null;
}
// 其他营养：表格里有那一列就读那一列，再看写了“营养：”的那句。咖啡因散在正文里的也认，先看吃的那格，没有再看备注
export function mealNutrition(table, row, content) {
  const note = row[table.note] || '', nu = {};
  const caf = caffeineIn(dropNutrition(content)) ?? (/(?:今[日天]|全天|当[日天]|累计|合计|共计)[^，。；]{0,4}咖啡因/.test(note) ? null : caffeineIn(dropNutrition(note)));
  if (caf != null) nu.caf = caf;
  for (const [i, key, head] of table.nu) { const v = amountIn(row[i], key, head); if (v != null) nu[key] = v; }
  Object.assign(nu, nutritionIn(content), nutritionIn(note));
  return Object.keys(nu).length ? nu : null;
}
function addUp(raw) {
  let sum = 0;
  for (const part of raw.replace(/[（(].*?[）)]/g, '').replace(/暂估|估算|约|≈|\s/gi, '').split(/[+＋]/)) {
    const m = part.match(/^(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(?:[-–—~～至](\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?))?$/);
    if (!m) return null;
    const [lo, hi] = [m[1], m[2] ?? m[1]].map((x) => Number(x.replace(/,/g, '')));
    if (hi < lo || hi > lo * 1.6) return null;
    sum += (lo + hi) / 2;
  }
  return Math.round(sum * 10) / 10;
}

// 从“3 个全蛋＋豆浆 1 碗（甜度没说）约 340 kcal；油没说”里取出菜名，最能说明这一顿的排最前面：“鸡蛋、豆浆”
const UNIT = '个|只|颗|粒|枚|串|片|块|根|条|张|碗|杯|份|瓶|罐|盒|盘|笼|袋|包|勺|对|听|大勺|小勺';
const LEAD_QTY = new RegExp(`^(?:约\\s*)?(?:\\d+(?:[./]\\d+)?|[一二两三四五六半])\\s*(?:${UNIT}|g|克|ml|毫升)\\s*`, 'i');
const TAIL = new RegExp(`(?:约|共|各|再加|吃|全冰|少冰|去冰|不另外加糖|不加糖|无糖|半糖|生重|熟重|净重|可食|去皮|带皮|带骨|若干|少许|几[${UNIT.replace(/\|/g, '')}口]|整单|一人吃完|整?[一二两三四五六半整][${UNIT.replace(/\|/g, '')}]?全吃|[一二两三四五六半整]\\s*(?:${UNIT})|一半|\\s[冰热])$`);
const CUP = /(?:超大|特大|加大|标准|[大中小])杯/g;
const NUTRIENT = /^(?:蛋白质?|脂肪|碳水(?:化合物)?|咖啡因|热量|能量|膳食纤维|纤维|钠|糖)\s*(?:约|≈|区间)?\s*[\d.–—~～-]+\s*(?:g|克|mg|毫克|千卡|kcal)/i;
// 说明的话，不是吃的
const REMARK = /^(?:库|估算|按|暂|数值|来源|酱料|喷?油$|油[/没未]|无(?:$|[添额油糖需])|其中|共|总(?!汇)|均|约|其余|另|备注|注|如(?!意)|若|与|和(?!牛)|冰$|热$)|[未没不]在|未[报记称确给带]|没[记多]|不详|待补|口径|数据|合计|营养(?!快线|粥|餐)|标签|计划|吃完|全部|出肉|换|不变|不作|不另外|含|每|卖家|商家|官方|用户|确认|改[吃为成]|喝水|未知/;
const SWAP = /^.*改(?:为|成|吃|喝)\s*/; // “原计划 2 袋牛肉干改为豆腐脑 1 碗”，吃的是后面那样
const NOT_EATEN = /[未没](?:吃|喝|动)|吃剩|放回|退回|未带/;
export function dishName(content) {
  let s = content.replace(/\*/g, '');
  for (let i = 0; i < 4; i++) s = s.replace(/[（(][^（）()]*[）)]/g, ' ');
  s = s.replace(/[（(].*$/, '').split('。')[0].replace(/\d+(?:\.\d+)?\s*(?:%|寸)/g, ' ').replace(/0\s*(?=[脂糖卡])/g, '零');
  // “番茄鸡蛋面：鸡蛋 2 个……”冒号后面是配料；“某某外卖整单：烤鸡……”冒号前面不是吃的
  const head = s.match(/^([^：:；;，,+＋、\d]{2,16})[：:](.+)$/);
  if (head) s = isFood(head[1].trim()) ? head[1] : head[2];
  const out = [];
  for (const [i, all] of s.split(/([；;，,])/).entries()) {
    const clause = all.replace(SWAP, '');
    if (i % 2 || NOT_EATEN.test(clause)) continue;
    const loose = clause !== all || /[，,]/.test(s.split(/([；;，,])/)[i - 1] || ''); // 逗号后面多半是说明，认得出是吃的才要
    for (const raw of clause.split(/[+＋、]/)) {
      const part = raw.trim().replace(LEAD_QTY, '');
      if (NUTRIENT.test(part)) continue;
      const kcal = Number(part.match(/(\d{2,4})(?:\.\d+)?\s*(?:千卡|大卡|kcal|[/／]\s*(?:\d|蛋白))/i)?.[1] || 0);
      const [x, y] = part.replace(/^(?:同款|同上|自制|自煮)\s*/, '').split(/[·・]/);
      let name = (y && /手作|外卖|出品|自营/.test(x) ? y : x).split(/[/／—]|\s*(?:约|≈)\s*\d|\d/)[0].replace(CUP, ' ').trim();
      for (let k = 0; k < 4; k++) name = name.replace(TAIL, '').trim();
      name = name.replace(/^[冰热]\s*(?=.{3})/, '').replace(/([一-龥])\s+(?=[一-龥])/g, '$1');
      if (!/[一-龥A-Za-z]{2}/.test(name) || REMARK.test(name) || loose && !isFood(name)) continue;
      out.push({ name: name === '全蛋' ? '鸡蛋' : name, kcal });
    }
  }
  const list = out.some((x) => x.name.endsWith('鸡蛋')) ? out.filter((x) => x.name !== '蛋白') : out;
  // 每样都写了热量，或者有一样过了 300 千卡，就是最多的排前面；不然重口味和主食排前面
  const rank = (x) => { const c = catOf(x.name); return ['fried', 'feast', 'dessert', 'sweet', 'booze'].includes(c) ? 2 : ['noodle', 'rice', 'bun', 'meat'].includes(c) || /碗|饭|面|卷|堡/.test(x.name) ? 1 : 0; };
  const most = Math.max(0, ...list.map((x) => x.kcal)), known = most >= 300 || list.every((x) => x.kcal), top = list.reduce((a, x) => (!a || (known ? x.kcal > a.kcal : rank(x) > rank(a)) ? x : a), null);
  let name = '';
  for (const x of new Set([top, ...list].filter(Boolean).map((x) => x.name))) { const next = name ? `${name}、${x}` : x; if ([...next].length > 30) break; name = next; }
  return name;
}

export function mealRecord(d, label, name, raw, time, prot = null, nu = null) {
  if (!d || SKIP.test(label) || SKIP.test(raw) || /^(?:待补|未报|未吃|没吃|计划)/.test(name)) return null;
  const kcal = mealEnergy(raw);
  if (kcal == null || kcal <= 0) return null;
  const said = REPORT.exec(label), real = said ? parseTime(label.replace(new RegExp(REPORT, 'g'), ' ')) : time, known = time && real && !/截图/.test(label);
  const t = (known && real) || timeOf(label) || parseTime(said?.[1]) || '19:00', tag = label.split(/[（(]/)[0], total = name === '当天合计';
  const was = { name: name || tag, t: time || oldTime(label) };
  return { d: localDay(d, known ? t : null), k: 'food', t, ...(!known && { timeUnknown: true }), name: total ? name : dishName(dropNutrition(name)) || ([...name].length <= 12 && name) || tag, kcal, ...(prot != null && { prot }), ...(nu && { nu }), ...(!total && { was }) };
}

// 按组展开只写明确的重量与次数。辅助的重量记成负数；没写重量、计划区间都不能当作实际负重。
function strength(d, t, line, lift = '') {
  const s = line.replace(/[*xX]/g, (c, i) => (/TR$/i.test(line.slice(0, i).slice(-2)) ? c : '×')).replace(/公斤|千克/gi, 'kg').replace(/／/g, '/').replace(/\s+/g, '')
    .replace(/[（(](?:原)?计划[^（）()]*[）)]/g, '').replace(/第(\d+)[-–—~至到](\d+)组/g, (_, a, b) => `前${b - a + 1}组`)
    .replace(/\d+(?:\.\d+)?kg[（(](?:每手|单边)(\d+(?:\.\d+)?)(?:kg)?[）)]/gi, '$1kg').replace(/(\d+组?×\d+)自重/, '自重$1').replace(/×(?:每侧|每边|单侧)(?=\d)/g, '×');
  if (/辅助(?!\d)|待定|次未报|记不清|不确定|\d[-–—~至]\d|或\d|^计划|按计划范围|未完成/.test(s)) return [];
  const first = s.search(/(?:[+＋]?\d+(?:\.\d+)?kg|自重[×\d])/i);
  const pull = /引体/.test(lift || s.slice(0, 18));
  if (first < 0 && !pull && !/自重/.test(s)) return [];
  let prefix = s.slice(0, Math.max(0, first)).replace(/(\d组[，,]?)每[侧边]$/, '$1').replace(/(?:单边|每手|辅助)$/, '').replace(/(?:第|前)?\d+组[，,]?$/, '').replace(/[（(:：，、]+$/, '');
  // “卷腹：4组×14，第1组30kg、后3组35kg”：次数写在前面，后面只写每组的重量
  const each = prefix.match(/^(.*?)[:：，,]?(\d+)组×(\d+)(?:个|次)?$/);
  if (each) prefix = each[1];
  const name = pull ? '引体向上' : mendName((lift || prefix).replace(/[（(](?:收尾|单边|每手)[）)]$/, ''));
  if (!name || name.length > 24 || /计划|下次|判定|对照|目标|第\d+组|基线|^共|^重量/.test(name)) return [];
  const recs = [];
  const group = (kg, sets, reps) => {
    if (sets < 1 || sets > 40 || reps < 1 || reps > 200) return;
    for (let i = 0; i < sets; i++) recs.push({ d, t: t || '18:30', ...(!t && { timeUnknown: true }), k: 'set', liftName: name, kg, reps });
  };
  const main = s.split(/(?:共\d+组|[（(]计划|[（(]原计划|[（(]是否|。|；备注)/)[0];
  const weights = [...main.matchAll(/(\d+(?:\.\d+)?)kg|自重(?=[×\d])/gi)];
  if (!weights.length && pull) {
    const seq = main.match(/\d+(?:\/\d+)+/);
    const even = !seq && main.match(/(\d+)组?×(\d+)/);
    for (const reps of seq?.[0].split('/') || []) group(0, 1, +reps);
    if (even) group(0, +even[1], +even[2]);
  }
  for (const [i, w] of weights.entries()) {
    const lead = main.slice(0, w.index), before = lead.replace(/辅助$/, ''), kg = (w[1] || 0) * (lead === before ? 1 : -1) || 0;
    const part = main.slice(w.index + w[0].length, weights[i + 1]?.index)
      .replace(/^(?:\/边|\/手|[）)（(，,：:、]|快拉慢放|每侧|每边|每组|各|哑铃|杠铃)+/g, '');
    const count = before.match(/(?:前|后|第)(\d+)组(?:单边|每手)?$/), all = weights.length === 1 && before.match(/[^前后第共\d](\d+)组[，,]?(?:单边|每手|每[侧边])?$/); // “侧平举 4 组 8kg×12”：组数写在重量前面
    const seq = part.match(/^×?(\d+(?:\/\d+)+)/);
    const blocks = [...part.matchAll(/(?:前|后|第)(\d+)组各?(\d+)(?:个|次)/g)];
    const rev = part.match(/^×?(\d+)(?:次|个)?[×，,](\d+)组/);
    const triple = part.match(/^×(\d+)×(\d+)/); // “15kg×16×2”是 16 次 2 组，“40kg×3×10”是 3 组 10 次
    const regular = part.match(/^(\d+)组?×(\d+)/);
    const single = part.match(/^×?(\d+)(?![\d组])(?:次|个)?/); // “3组……”的 3 是组数
    if (seq) for (const reps of seq[1].split('/')) group(kg, 1, +reps);
    else if (blocks.length) for (const b of blocks) group(kg, b[0].startsWith('第') ? 1 : +b[1], +b[2]);
    else if (rev) group(kg, +rev[2], +rev[1]);
    else if (triple) group(kg, Math.min(+triple[1], +triple[2]), Math.max(+triple[1], +triple[2]));
    else if (regular) group(kg, +regular[1], +regular[2]);
    else if (single) group(kg, all ? +all[1] : count && !count[0].startsWith('第') ? +count[1] : 1, +single[1]);
    else if (each) group(kg, weights.length === 1 && !count ? +each[2] : count && !count[0].startsWith('第') ? +count[1] : 1, +each[3]);
  }
  if (recs.some((r) => r.kg < 0)) for (const r of recs) r.bw = true; // 有辅助的就是自重动作
  return each && recs.length !== +each[2] ? [] : recs;
}

// 一场运动可能既有心率法毛消耗，又有净消耗。只采用注明的净值或活动热量。
function sessionLine(session, line) {
  const span = line.match(SPAN);
  if (span && !session.t && !/心率区间|配速/.test(line)) session.t = parseTime(span[1]);
  const duration = line.match(/(运动时长|体能训练时间|总时长|总?用时|时长)\s*[:：]?\s*(\d{1,2}:\d\d:\d\d|\d+(?:\.\d+)?\s*(?:分钟|分))/);
  if (duration && (!session.min || /运动时长|体能训练时间/.test(duration[1]))) session.min = hoursIn(duration[2]) * 60;
  const net = line.match(/(?:记账取|净消耗(?:按[^。；]{1,50}?记)?|净值)\s*[:：]?\s*约?\s*([\d,]+(?:\.\d+)?)\s*(?:千卡|kcal|大卡)/i);
  const active = line.match(/动态\s*([\d,]+)(?:\s*[/／]\s*总\s*[\d,]+)?\s*(?:千卡|kcal|大卡)/i);
  if (net || active && !session.kcal) session.kcal = energyIn((net || active)[1]);
  const gross = line.match(/心率法[^\d，,；;。]{0,8}([\d,]+)\s*(?:千卡|kcal|大卡)/i);
  if (gross) session.gross = energyIn(gross[1]);
}

// 按重量读不出来的，再按计时、距离、只计次数、器械辅助读一遍。
// “24kg 40米 4组”里的 40 不是次数，写了秒、米的先按计时和距离读
const PER_SIDE = /(?:每侧|每边|单侧)\s*各?\s*\d+(?!\.?\d)(?!\s*(?:kg|公斤|千克))|[×xX*]\s*\d+\s*(?:次|个|下|秒|米)?\s*[（(]?\s*(?:每侧|每边|单侧|[/／]\s*[侧边])(?!\s*各?\s*约?\s*\d)/i; // “每边 10 个”“3×10 每侧”是每侧的次数，“15kg/边”是器械一边的重量
const MORE_DONE = /[\d一二两三四五六七八九十]\s*(?:kg|公斤|千克|组|次|个|秒|米|分钟|轮|趟)|未报|记不清|不确定|待定|没做|未完成|计划|辅助/i;
function setsIn(d, t, raw, name, note = '') {
  let text = plainSets(raw, name), full = raw;
  // “4 组 × 每侧 3 次。先往外跳，站稳以后再跳回来”：句号后面没再写数量的，是在说动作怎么做
  const stop = text.indexOf('。');
  if (stop > 0 && COUNT.test(text.slice(0, stop)) && !MORE_DONE.test(text.slice(stop))) { text = text.slice(0, stop); full = raw.split('。')[0]; }
  if (/\d\s*(?:kg|公斤|千克)\s*杆\s*[+＋]/i.test(text)) return []; // 杆加片没算清总重的不猜
  const side = PER_SIDE.test(text), pace = paceOf(note ? `${full}，${note}` : full), done = (list) => list.map((r, i) => ({ ...r, ...(side && { side: true }), ...((r.sec || r.m) && pace?.(i, list.length)) }));
  const sets = readSets(d, t, text, name), title = !name && titleOf(text);
  // “屈膝提踵：腿举器械，4 组×16 次”：冒号前面是动作名，后面是在哪做的
  if (title && (!sets.length || !sets.every((r) => r.liftName.replace(/\s/g, '').startsWith(title.bare) && !/[:：]|[（(][^）)]{7,}/.test(r.liftName)))) {
    const again = readSets(d, t, title.rest, title.name);
    if (again.length) return done(again);
  }
  return done(sets);
}
function titleOf(text) {
  const m = text.match(/^([^:：\d]{2,40}?)\s*[:：]\s*(.+)$/), bare = m?.[1].replace(/[（(][^（）()]*[）)]/g, '').replace(/\s/g, '');
  if (!m || bare.length < 2 || bare.length > 16 || !(findMove(bare) || MOVE_WORD.test(bare)) || SKIP.test(bare)) return null;
  const note = m[1].match(/[（(]([^（）()]*)[）)]/)?.[1] || ''; // 短的说明留在名字里，“（过头）”是另一种做法；长的和“（双脚）”不留
  return { bare, rest: m[2], name: note && note.length <= 6 && !/[，,、]|^双[脚腿手]$|收尾/.test(note) && (bare + note).length <= 14 ? `${bare}（${note}）` : bare };
}
function readSets(d, t, text, name) {
  // “3×9（用弹力带做的，中间挂 6 kg 壶铃，别和绳索的比）”：括号里不是这一组的重量
  text = text.replace(/[（(][^（）()]*[）)]/g, (x) => (/弹力带/.test(x) && /挂|[不别]可?能?(?:直接)?比/.test(x) ? ' ' : x));
  // “4组×7个；头两组做满，后面的幅度未报”：只是说明的半句不碍事
  const plain = text.split(/[；;]/).filter((x, i) => !i || !/未报|不确定/.test(x) || /\d\s*(?:kg|公斤|个|次|[×xX*])/i.test(x)).join('；');
  const other = () => lineSets(plain, name).map((x) => ({ d, t: t || '18:30', ...(!t && { timeUnknown: true }), k: 'set', ...x }));
  const first = /\d\s*(?:秒|米|分钟)/.test(text) ? other() : [];
  if (first.length) return first;
  const sets = strength(d, t, text, name);
  return sets.length ? sets : other();
}
const DOING = /\d\s*(?:秒|米|轮|趟|遍)/; // 没写重量和次数，但写了做多久、几轮的，读不出来也要列给用户看

// 像一条力量记录：有重量或自重，又有组数次数
const LIFT = /\d\s*(?:kg|公斤|千克)|自重|辅助\s*\d|引体|举腿/i, COUNT = /[×xX*]\s*\d|\d\s*[组次个/／]/;
const BARE = /^[一-龥A-Za-z（）() ]{2,20}[:：\s]*\d+\s*(?:[×xX*]\s*\d|组)/; // “臂屈伸 3×7”，没写重量
const MORE = /^(?:[+＋]?\d+(?:\.\d+)?\s*(?:kg|公斤|千克)|自重|辅助|各|每[侧边组]|[第前后]\s*\d+)/i;

function simpleLine(d, line, add) {
  const parts = line.split(/[；;、]|[,，](?!\d{3}(?:\D|$))|\s+(?=(?:晨重|体重|实睡|睡眠|摄入|饮食|运动|有氧|力量|[早午晚加]餐|夜宵)\s*[:：\d])/);
  // “绕肩 5kg×15、7.5kg×15×2”：后半截没有名字，还是同一个动作
  for (let i = parts.length - 1; i > 0; i--) if (MORE.test(parts[i].trim()) && LIFT.test(parts[i - 1])) parts.splice(i - 1, 2, parts[i - 1] + '、' + parts[i].trim());
  for (let part of parts) {
    part = part.trim();
    if (!part || SKIP.test(part)) continue;
    const tm = part.match(/^(\d{1,2}[:：]\d\d)\s*/);
    if (tm) part = part.slice(tm[0].length);
    const t = parseTime(tm?.[1]), day = localDay(d, t);
    if (tm && !t) { add(null); continue; }
    const named = part.match(/^(晨起空腹体重|晨起体重|空腹体重|晨重|体重|称重|实睡|睡眠|睡了|全天合计|全天摄入|总摄入|摄入|饮食|热量|早餐|午餐|晚餐|夜宵|加餐|运动|有氧|力量)\s*[:：]?\s*(.*)$/);
    const label = named?.[1], value = named?.[2] || part;
    if (/重$/.test(label)) add({ d: day, k: 'weight', t: t || '07:30', ...(!t && { timeUnknown: true }), kg: kgIn(value) });
    else if (/^(实睡|睡眠|睡了)$/.test(label)) {
      const span = value.match(SPAN);
      add(sleepRecord(d, parseTime(span?.[1]), parseTime(span?.[2]) || t, span ? hoursIn(value.slice(span.index + span[0].length).trim()) : hoursIn(value)));
    } else if (label && /餐|摄入|饮食|热量|夜宵|合计/.test(label)) {
      const m = value.match(/^(.*?)(约?\s*[\d,]+(?:\.\d+)?)\s*(千卡|大卡|kcal|千焦|kJ)?\s*$/i);
      if (!m || /[-–—~至+＋]$/.test(m[1].trim())) { add(null); continue; }
      const name = m[1].trim();
      const total = isTotal(label) || !name && /摄入|热量|饮食/.test(label);
      add(mealRecord(d, label, total ? '当天合计' : name, m[2] + (m[3] || ''), t), total);
    } else if (label === '力量' || /kg|公斤|自重|千克|\d\s*(?:秒|米)/i.test(value) && COUNT.test(value)) {
      const sets = setsIn(day, t, value);
      if (sets.length) sets.forEach((r) => add(r)); else add(null);
    } else if (label || SPORTS.some((s) => part.startsWith(s.name))) {
      const m = value.match(/^([^\d:：]+?)\s*[:：]?\s*(\d+)\s*(?:分钟|分|min)(?:\s*(?:消耗|净消耗)?\s*([\d,]+)\s*(?:千卡|kcal|大卡))?/i);
      add(m ? workout(day, t, m[1].trim(), +m[2], energyIn(m[3])) : null);
    }
  }
}

export function fromNotes(str, today = ymd(new Date())) {
  const recs = [], bad = new Map(), totals = new Map(), foodDays = new Set();
  let d, year, table, session, sport, section = '', meal = '', lineNo = 0, reportTime, text = '', head = null, games = [], fats = [], group = '', groupNote = '';
  const add = (r, total = false) => {
    if (recs.length >= 100000) throw new Error('记录过多，请按月分批导入');
    if (!validRecord(r)) { bad.set(lineNo, text); return; }
    if (total) { totals.set(r.d, r); return; }
    if (r.k === 'food') foodDays.add(r.d);
    recs.push(r);
  };
  const addSets = (text, name) => { let sets = setsIn(d, reportTime, text, name); if (!sets.length && !name && group && !titleOf(text)) sets = setsIn(d, reportTime, text, group, groupNote); sets.forEach((r) => add(r)); return sets.length > 0; };
  const endSession = () => {
    if (session?.min) {
      const r = workout(localDay(session.d, session.t), session.t, session.name, session.min, session.kcal);
      add(r); games.push({ r, gross: session.gross });
    }
    session = null;
  };
  for (const raw of str.replace(/^\ufeff/, '').split(/\r?\n/)) {
    lineNo++;
    if (fats.length) fats.at(-1).d ??= d || '';
    const line = raw.trim().replace(/\*\*|__|`/g, '');
    if (!line || line.startsWith('>') || /^[-|:\s]+$/.test(line)) continue;
    const s = line.replace(/^#{1,6}\s*|^[-•]\s+|^\d+[.、]\s+/, '').trim();
    text = s;
    const bf = !NON_RECORD.test(section) && fatIn(s);
    if (bf) fats.push({ bf, lineNo, text });
    if (line.includes('|') || line.includes('\t')) {
      const row = cells(line);
      if (row[0] === '夜晚' || row.includes('实睡') && row.some((x) => /起床/.test(x))) { table = { kind: 'night' }; continue; }
      const energy = row.findIndex((x) => /^(?:热量|能量|摄入)(?:$|[（(])/.test(x));
      if (energy >= 0 && /餐|食物|项目/.test(row[0])) { table = { kind: 'meal', energy, name: row.indexOf('内容'), prot: row.findIndex((x) => /^蛋白质?(?:$|[（(])/.test(x)), nu: row.map((x, i) => [i, nutrientOf(x), x]).filter(([, k]) => k), note: row.findIndex((x) => /^(?:备注|说明|营养)/.test(x)) }; continue; }
      if (row.includes('动作')) { table = { kind: 'lift', name: row.indexOf('动作'), actual: row.findIndex((x) => /^(?:实际|完成|今日)/.test(x)) }; continue; }
      if (table?.kind === 'night' || DATE.test(row[0]) && /→|->/.test(row[0])) { add(night(row, year, today)); continue; }
      if (!d || !table || NON_RECORD.test(section)) continue;
      if (table.kind === 'lift' && table.actual >= 0) {
        if (!addSets(row[table.actual] || '', row[table.name])) add(null);
      } else if (table.kind === 'meal') {
        const label = row[0], tag = label.split(/[（(]/)[0].trim(), content = row[table.name] || '';
        if (/体重|晨重/.test(tag)) { add({ d, k: 'weight', t: '07:30', timeUnknown: true, kg: kgIn(content) }); continue; }
        const total = isTotal(tag) && tag !== '全天';
        if (/消耗|状态|目标|计划|还差|还剩|小计|^截至|^累计|参考|建议/.test(tag) || !total && /合计|总计/.test(tag)) continue;
        const name = total ? '当天合计' : content || tag;
        const time = /补报|时间未报|时段未报|截图/.test(label) ? null : parseTime(label);
        add(mealRecord(d, meal && table.name < 0 ? meal : label, name, row[table.energy] || '', time, proteinIn(row[table.prot] || ''), mealNutrition(table, row, content)), total);
      }
      continue;
    }
    const title = s.match(/^(?:饮食|训练|健康|睡眠).*?(\d{4})\s*年\s*\d{1,2}\s*月/);
    if (title) { year = title[1]; continue; }
    const dt = s.match(DATE);
    if (dt) {
      endSession();
      d = parseDate(year && !/^\d{4}/.test(dt[1]) ? year + '-' + dt[1] : dt[1], today);
      section = ''; table = null; meal = ''; group = ''; reportTime = null; sport = null; head = null; games = [];
      if (!d) { bad.set(lineNo, text); continue; }
      year = d.slice(0, 4);
      const rest = s.slice(dt[0].length).replace(/^\s*[（(]周.[）)]/, '').replace(/^[\s,，:：·]+/, '');
      if (NON_RECORD.test(rest)) { section = rest; continue; }
      if (rest && !SKIP.test(rest) && !/未报|休息/.test(rest)) {
        sport = SPORTS.find((x) => rest.includes(x.name) && (x.name !== '跑步' || !rest.includes('HIIT')))?.name;
        const inline = /(?:\d+\s*(?:分钟|分|min)\b|\d+\s*分钟|^\d{1,2}[:：]|^(?:体重|睡眠|摄入|饮食|运动|有氧|力量|[早午晚加]餐))/i.test(rest);
        if (sport && !inline) session = { d, name: sport };
        if (!line.startsWith('#') || inline) simpleLine(d, rest, add);
      }
      continue;
    }
    if (/^#/.test(line) || /^(?:实际完成|动作数据|对照|未报|手表数据|睡眠|饮食)$/.test(s)) {
      table = null; section = s; head = null; group = '';
      if (sport && /^第[一二三四\d]+场/.test(s)) { endSession(); session = { d, name: sport }; }
      if (NON_RECORD.test(s)) { endSession(); continue; }
      if (session) sessionLine(session, s);
      if (/^(?:睡眠|饮食)$/.test(s)) { endSession(); d = null; sport = null; }
      continue;
    }
    // 一天两场只写了合计的净消耗，按每场的毛消耗分开
    const net = d && /^合计/.test(section) && games.length > 1 && games.every((g) => g.r?.kcal == null && g.gross) && s.match(/净(?:消耗)?\s*约?\s*([\d,]{3,})/);
    if (net) {
      const sum = games.reduce((a, g) => a + g.gross, 0), kcal = energyIn(net[1]);
      if (kcal <= sum && kcal >= sum / 2) for (const g of games) g.r.kcal = Math.round(kcal * g.gross / sum);
    }
    if (!d || NON_RECORD.test(section)) continue;
    if (session) { sessionLine(session, s); continue; }
    if (/^手表数据/.test(section)) { reportTime = parseTime(s.match(SPAN)?.[1]) || reportTime; continue; }
    // “三、上坡冲刺”下面一条只写“20 秒冲／40 秒走，5 轮”，名字在小标题里
    const part = line.match(/^[（(]?[一二三四五六七八九十]+[）)、.．]\s*([^\d:：]+)/);
    if (part) { const t = part[1].replace(/[（(].*$/, '').trim(); group = findMove(t) ? t : ''; groupNote = line; } // 小标题里也可能写着坡度、速度
    if (/^(?:实际完成|动作数据)/.test(section) && /^[-•]|^\d+[.、]/.test(line)) {
      if (!addSets(s) && (/kg|公斤|次|组|引体|举腿|自重|重量未报/i.test(s) || DOING.test(s))) add(null);
      continue;
    }
    if (/^(早|午|晚)餐(?:[（(].+[）)])?[:：]?$/.test(s)) { meal = s; continue; }
    // 动作名单独加粗占一行，下面第一条带数字的才是做了多少，其余是说明
    if (/^\*\*[^*]+\*\*$/.test(raw.trim())) { head = { text: s, done: NON_RECORD.test(s) || SKIP.test(s) }; continue; }
    const item = /^[-•]|^\d+[.、]/.test(line), said = s.replace(/[（(][^（）()]*[）)]/g, '');
    if (head && item) {
      if (head.done || SKIP.test(said) || !/^(?:实际|第?\s*\d|自重|[+＋])/.test(s)) continue;
      head.done = addSets(`${head.text} ${s.replace(/^实际\s*[:：]?\s*/, '')}`);
      if (!head.done && LIFT.test(s) && COUNT.test(s)) add(null);
      continue;
    }
    if (/^(?:晨重|体重|称重|晨起|空腹体重|早餐|午餐|晚餐|加餐|夜宵|摄入|饮食|睡眠|实睡|运动|力量|有氧|全天合计|总摄入|\d{1,2}[:：])/.test(s)
      || !section && /^(?:[\u4e00-\u9fa5]{2,12})[：:\s]+\d+\s*(?:kg|公斤|分钟|秒|米)/i.test(s)) { simpleLine(d, s, add); continue; }
    // 其余像力量记录的，要么记上，要么列出来，不能悄悄丢掉
    if (item && (LIFT.test(s) && COUNT.test(s) || BARE.test(s)) && !SKIP.test(said) && !NON_RECORD.test(s) && !/饮食|睡眠|餐/.test(section)) {
      const n = recs.length + bad.size;
      simpleLine(d, s, add);
      if (recs.length + bad.size === n && !addSets(s)) add(null);
    }
  }
  endSession();
  // 有餐次就不叠加全天合计，避免把小计、修改前后的合计再算一遍。
  for (const [date, rec] of totals) if (!foodDays.has(date)) recs.push(rec);
  if (!recs.length) throw new Error('没读到有效记录。请带上日期和带数值的餐次、睡眠或训练记录');
  const topic = /^#?\s*训练记录/m.test(str) ? '训练月记' : /^#?\s*饮食与?睡眠/m.test(str) ? '饮食睡眠月记' : '';
  for (const x of fats) { const r = recs.find((y) => y.k === 'weight' && y.d === (x.d ?? d)); if (r) r.fat ??= x.bf; else if (x.d ?? d) bad.set(x.lineNo, x.text); }
  return { recs, bad: [...bad.keys()], lines: [...bad.values()], topic };
}
