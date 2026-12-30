// 月记模板：几个 AI 记同一份月记，照同一个格式写，程序按格子读。
// 数据在上，说明在下。写偏的行不猜，列出来，连同改法一起给用户复制回去。
import { ymd } from './engine.js';
import { SPORTS, findMove } from './foods.js';
import { paceOf } from './import-chat.js';
import { nutrientOf, dropNutrition } from './nutrition.js';
import { parseDate, parseTime, numeric, hoursIn, kgIn, energyIn, workout, localDay, validRecord } from './import-table.js';
import { DATE, SPAN, cells, fromNotes, mealRecord, mealEnergy, mealNutrition, proteinIn, night, isTotal } from './import-notes.js';

export const MARK = '格式：肉身证券模板 1';
const MEALS = ['早餐', '上午加餐', '午餐', '下午加餐', '练前', '练后', '晚餐', '晚间加餐', '睡前', '全天'];
const HEADS = {
  lift: ['动作', '重量', '组×次', '备注'],
  ball: ['时间', '类型', '位置', '时长', '距离', '高强度', '冲刺', '最高速度', '心率', '净消耗'],
  sport: ['时间', '项目', '时长', '距离', '心率', '消耗', '备注'],
  meal: ['餐次', '时间', '内容', '热量', '蛋白', '脂肪', '碳水', '备注'],
  night: ['夜晚', '入睡–起床', '实睡', '深睡', '核心', 'REM', '清醒', '醒来', '效率', '评分', '备注'],
};
// 少了这几列就读不了；其余的列缺了、换了位置，照样按列名读，只提醒
const NEED = { lift: ['动作', '重量', '组×次'], ball: ['类型', '位置', '时长'], sport: ['项目', '时长'], meal: ['餐次', '内容', '热量'], night: ['夜晚', '实睡'] };
const DETAIL = {
  跑动: ['总用时', '第 1 节', '第 2 节', '走动', '慢跑', '中速跑', '高速跑', '冲刺跑', '最快加速', '转身／变向', '覆盖面积', '5 分钟距离', '天气'],
  心率: ['心率法消耗', '心率强度', '无氧极限', '乳酸堆积', '有氧动力', '有氧耐力', '激活恢复', '1 区', '2 区', '3 区', '4 区', '5 区', '1 分钟恢复'],
};
const FIRST = { gym: ['类型', '时间', '时长', '动态', '平均心率', '最高心率'], food: ['日型', '体重', '体脂', '活动', '步数'] };
// 第一行的项目名有几种叫法，“动态千卡”就是“动态”。各项该用“｜”隔开，用了分号、逗号、空格的，后面紧跟着项目名和冒号才切，免得切开数字里的逗号
const plainKey = (k) => k.replace(/^(?:手表)?(?:全天)?/, '').replace(/(?:千卡|热量|消耗|kcal)$/i, '');
const LOOSE = Object.fromEntries(Object.entries(FIRST).map(([z, l]) => [z, new RegExp(`[ ；;，,。、]{1,3}(?=(?:手表)?(?:全天)?(?:${l.join('|')})(?:千卡|热量|消耗|kcal)? ?[:：])`, 'gi')]));
const WATCHED = /(?:手表|全天)[^。；;\d]{0,12}活动[^。；;\d]{0,6}(\d[\d,]*)\s*(?:千卡|大卡|kcal)/i;
const row = (l) => `| ${l.join(' | ')} |`;

// 发给 AI 的模板。例子里的数字都是编的，按这份写出来的，下面必须一条不差读得回来，测试里有检查
export const TEMPLATE_TEXT = `# 月记模板（肉身证券模板 1）

每个月两份文件：训练一份，饮食睡眠一份。照下面的格式写，手机上的程序按格子读，写偏了就读不到。

## 共同的规则

1. 改文件之前先把整份读出来，写回去的也要是完整的一份，以前的日子一天都不能少。只能整份替换、又拿不到原文的，别动文件，把当天这一段发给用户。
2. 补哪天、改哪天，先找到那天的日期标题，只动那一段。“下午加餐”“日型：未报”这样的字每天都有，按字去找会改到别的日子。
3. 每份文件开头两行照抄，只改年月。“${MARK}”那一行别删，程序靠它认。
4. 每天一段，标题只写日期和周几。同一天只有一段，后来补的写进原来那段。
5. 一天里只有三样东西，顺序不变：第一行、表格、说明。不加别的小节。第一行每项之间用“｜”隔开，不用分号、逗号。
6. 表头一个字都不改，列不增不减不换位置。一格只放一样东西，一格只写一个数。
7. 估的数前面加“约”。估成范围的，表里写中间那一个，范围写进说明。没报的写“未报”，查不到的写“未知”，不补编。
8. 怎么估的、数字从哪来、跟上次比、下次怎么练、身体状态、计划，全写进当天最下面的“说明”，一条一句。表里的备注不超过 40 个字。
9. 计划不算数。没吃的、没练的不写进表。

## 训练

- 第一行按“类型、时间、时长、动态、平均心率、最高心率”的顺序写，手表没有的几项可以不写。休息日写“类型：休息”，不用表。
- 力量、冲刺、支撑都用动作表，一个动作一行。重量或次数不同的组，拆成几行。
- 重量：杠铃写总重，哑铃写一只的重量，器械挂片写一边的重量，杆加片写加起来的总重。没负重的写“自重”，跑的写“—”，器械辅助写“辅助 15 kg”，加重的引体写“5 kg”。
- 组×次：3×8；左右分开做的写“3×每侧 8”；计时写“3×60 秒”；算距离写“4×40 米”。
- 冲刺的速度、坡度、间歇写在备注：10 km/h、坡度 6%、间歇 40 秒。
- 足球一场一行，时长写手表或 App 记的运动时长。截图里还有的数，写进“跑动”“心率”两张表，截图里没有的行不写，两场就多一列“第 2 场”。别另做“项目、数值”的表，那样整场都读不到。
- 整节都在跑步机、单车上做的，用“项目”那张表，消耗写手表的动态。
- 用户主动说的感受才记，写进说明。

\`\`\`
# 训练记录 · 2026 年 12 月
> ${MARK}

## 2026-12-17（周四）
类型：休息

## 2026-12-18（周五）
类型：上肢推｜时间：19:00–20:10｜时长：1:10:00｜动态：300 kcal｜平均心率：120｜最高心率：160

${row(HEADS.lift)}
|---|---|---|---|
| 实力推 | 40 kg | 3×5 | |
| 实力推 | 40 kg | 2×4 | 末组吃力 |
| 双杠臂屈伸 | 辅助 15 kg | 2×10 | |
| 地雷管前后分腿蹲 | 20 kg | 3×每侧 8 | 杆 15＋片 5 |
| 平板支撑 | 自重 | 3×60 秒 | |
| 上坡冲刺 | — | 5×20 秒 | 10 km/h、坡度 6%、间歇 40 秒 |

### 说明
- 实力推比上次多一组。
- 下次：实力推 40 kg，5 组都做 5 次。

## 2026-12-19（周六）
类型：足球

${row(HEADS.ball)}
|---|---|---|---|---|---|---|---|---|---|
| 20:00–21:20 | 11 人制联赛 | 边后卫 | 1:18:00 | 6,000 m | 900 m（15%） | 40 次 | 7.2 m/s | 150/185 | 约 900 kcal |

| 跑动 | 第 1 场 |
|---|---|
| 第 1 节 | 3,100 m／40 分 |
| 第 2 节 | 2,900 m／38 分 |
| 天气 | 多云 20°C |

| 心率 | 第 1 场 |
|---|---|
| 心率法消耗 | 1,030 kcal |
| 有氧动力 | 40% |
| 1 分钟恢复 | 20 bpm |

### 说明
- 净消耗按心率法消耗扣掉静息算。

## 2026-12-20（周日）
类型：跑步机 HIIT

${row(HEADS.sport)}
|---|---|---|---|---|---|---|
| 19:30–20:00 | 跑步机 HIIT | 0:30:00 | 3.2 km | 148/176 | 250 kcal | 10 组：30 秒冲 14 km/h，60 秒走 |
\`\`\`

## 饮食睡眠

- 第一行五项都要有，没报的写“未报”。体重写早上空腹称的。
- 活动写手表全天的总数，训练和足球都含在里面；晚上才报的，回来改第一行，别只写进说明。踢球时没戴手表的，写成“500 kcal（不含足球）”。
- 一顿一行。餐次只用这几个：${MEALS.join('、')}。比赛前后也写练前、练后；没说是哪一顿的写全天。
- 时间写几点吃的；只知道几点报的，写“12:49 报”；都不知道写“未报”。
- 内容只写食物和分量，用顿号隔开，不写热量、不写怎么估的。
- 热量单位千卡，蛋白、脂肪、碳水单位克，只写这一顿的总数，不用写单位。
- 微量营养写进备注，用一句“营养：”开头、句号结尾的话。${'纤维、糖用 g，维生素A、维生素D、维生素B12 用 μg，其余用 mg'}；不知道的写“未知”；有咖啡因的写毫克数。
- 中途的累计、还剩多少都不写。一天结束时写一行“全天合计”。
- 睡眠表放在文件最后，一晚一行，夜晚写“12-20→21”。没有数据的格子写“—”，那晚没记录就在实睡写“未报”。

\`\`\`
# 饮食与睡眠记录 · 2026 年 12 月
> ${MARK}

## 饮食

### 2026-12-20（周日）
日型：非断食日｜体重：70.5 kg｜体脂：未报｜活动：520 kcal｜步数：9,800

${row(HEADS.meal)}
|---|---|---|---:|---:|---:|---:|---|
| 早餐 | 08:20 | 全蛋 2 个、拿铁 1 杯 | 约 380 | 24 | 20 | 18 | 营养：钠约 300 mg、钙约 350 mg、咖啡因 150 mg。 |
| 午餐 | 12:49 报 | 牛肉面 1 碗 | 约 650 | 28 | 18 | 90 | 营养：纤维约 4 g、钠约 1,800 mg、钾未知。 |
| 全天合计 | | | 约 1,030 | 52 | 38 | 108 | |

### 说明
- 拿铁：官方数 200 千卡。
- 牛肉面：按大碗估，600–700 千卡。

## 睡眠

${row(HEADS.night)}
|---|---|---|---|---|---|---|---|---|---|---|
| 12-20→21 | 23:50–07:10 | 7h05 | 1h10 | 4h10 | 1h45 | 10 分 | 3 次 | 97% | 90 | |
\`\`\`
`;

// ---------- 认出是不是模板 ----------
const flat = (s) => s.replace(/[（(][^（）()]*[）)]/g, '').replace(/\s/g, '').replace(/[xX*✕]/g, '×').replace(/[-—~～至到→]/g, '–').toUpperCase();
const HEAD_KEYS = Object.fromEntries(Object.entries(HEADS).map(([k, l]) => [k, l.map(flat)]));
const SAME = { '蛋白质': '蛋白', '碳水化合物': '碳水', '组数×次数': '组×次' };
// 这一行是哪张表的表头。at 是列名在第几格，near 表示列名对不上但还读得了
function headOf(line) {
  const l = cells(line).map((x) => SAME[flat(x)] || flat(x));
  // 有的 AI 把“组×次”拆成“组数”“次数”两列。意思没有歧义，合起来读
  const pair = [l.indexOf('组数'), l.indexOf('次数')], apart = !l.includes('组×次') && pair.every((i) => i >= 0);
  if (apart) l[pair[0]] = '组×次';
  if (DETAIL[l[0]] && l.length > 1 && l.slice(1).every((x) => /^第\d场$/.test(x))) return { kind: 'detail', label: l[0], cols: l.length };
  for (const [kind, need] of Object.entries(NEED)) {
    if (!need.every((x) => l.includes(flat(x)))) continue;
    const want = HEAD_KEYS[kind], at = Object.fromEntries(HEADS[kind].map((x, i) => [x, l.indexOf(want[i])]));
    return { kind, at, cols: l.length, ...(apart && { times: pair[1] }), near: l.join('|') !== want.join('|'), nu: l.map((x, i) => [i, nutrientOf(x), x]).filter(([, k]) => k) };
  }
  return null;
}
const MARKED = /^[ \t]*(?:>[ \t]*)?格式[ \t]*[:：][ \t]*肉身证券模板/m;
// 新月份可能漏抄那一行标记，表头一字不差也算。只是列名碰巧像的不算，没用模板的人不该被提醒
export const isTemplate = (str) => MARKED.test(str) || str.split(/\r?\n/).some((l) => { const h = /^\s*\|\s*(?:动作|餐次)\s*\|/.test(l) && headOf(l); return h && !h.near; });

// ---------- 一格一格读 ----------
const BLANK = /^(?:未报|未知|未记|记不清|待补|没报|无|无记录|[-—–]*)$/;
const N = '(\\d+(?:\\.\\d+)?)';
const LOAD = new RegExp(`^(?:约\\s*)?(辅助\\s*)?(?:每手|单手|每边|单边|单侧)?\\s*(?:约\\s*)?[+＋]?\\s*${N}\\s*(?:kg|公斤|千克)(?:\\s*[/／]\\s*[手边侧])?$`, 'i');
const DONE = new RegExp(`^(\\d{1,2})\\s*[×xX*]\\s*(每侧|每边|单侧)?\\s*${N}\\s*(次|个|下|秒|分钟|分|米|m)?$`, 'i');
const loadIn = (s) => { if (/^(?:自重|[-—–]*)$/.test(s)) return 0; const m = s.match(LOAD); return m ? m[2] * (m[1] ? -1 : 1) || 0 : null; };
function doneIn(s) {
  const m = s.match(DONE);
  if (m) { const u = m[4] || '', v = +m[3]; return +m[1] >= 1 && +m[1] <= 40 ? [{ sets: +m[1], side: !!m[2], ...(/秒/.test(u) ? { sec: v } : /分/.test(u) ? { sec: v * 60 } : /米|m/i.test(u) ? { m: v } : { reps: v }) }] : null; }
  return /^\d{1,3}(?:\s*[/／]\s*\d{1,3}){1,19}$/.test(s) ? s.split(/[/／]/).map((x) => ({ sets: 1, reps: +x, split: true })) : null;
}
// 组数、次数分成两格的，拼回一格。“3 组”和“10/10/8”这种，每组的次数已经写全了；对不上几组的不猜
const timesIn = (sets, reps) => {
  const n = sets.replace(/\s*组$/, ''), each = reps.split(/[/／]/).length;
  return BLANK.test(n) || BLANK.test(reps) ? '未报' : each > 1 ? (each === +n ? reps : `${n}×?`) : `${n}×${reps}`;
};
// “1:18:00”是时分秒，“30:00”是 30 分钟，“1:18”是 1 小时 18 分
const longIn = (s) => { const m = s.match(/^(\d{2,3})[:：](\d\d)$/); return m ? +m[1] + m[2] / 60 : (hoursIn(s) || 0) * 60; };
const metres = (s) => { const n = numeric(s); return n == null ? null : /km|公里/i.test(s) ? n * 1000 : n; };
const beats = (s) => s.match(/^约?\s*(\d{2,3})(?:\s*[/／]\s*(\d{2,3}))?$/);
const PLAIN = /^(?:约|≈)?\s*(?:\d{1,3}(?:[,，]\d{3})+|\d+)(?:\.\d+)?\s*(?:千卡|大卡|kcal|g|克)?$/i;
const week = (d) => '日一二三四五六'[new Date(d + 'T00:00Z').getUTCDay()];
const LIFTY = /(?:\d\s*(?:kg|公斤)|自重|辅助).*[×xX*]\s*\d|\d\s*组|[×xX*]\s*\d+\s*(?:次|个|秒|米)/i;
const TINY = /(?:微量|纤维|钠|钾|钙|镁|铁|锌|维生素\s*[A-D]\d*|咖啡因)[^，。；]{0,8}?\d/i;

export function fromTemplate(str, today = ymd(new Date())) {
  const lines = str.replace(/^\ufeff/, '').split(/\r?\n/), recs = [], bad = new Map(), issues = [], notes = new Map(), seen = new Set();
  const topic = /^#?[ \t]*训练记录/m.test(str) || !/^#?[ \t]*饮食/m.test(str) && lines.some((l) => headOf(l)?.kind === 'lift') ? '训练月记' : '饮食睡眠月记', gym = topic === '训练月记';
  let year = str.match(/^#?[^\n]{0,20}?(\d{4})\s*年\s*\d{1,2}\s*月/m)?.[1] || '';
  // lost 表示这一行的数没记上。同一行只列一次，头一个问题最要紧
  const flag = (n, why, lost = false) => { const old = issues.find((x) => x.n === n); if (lost) bad.set(n, lines[n - 1].trim()); if (old) { old.lost ||= lost; if (!old.why.includes(why)) old.why += `；${why}`; } else issues.push({ n, text: lines[n - 1].trim(), why, lost }); };
  const add = (n, r) => {
    if (recs.length >= 100000) throw new Error('记录过多，请按月分批导入');
    if (!validRecord(r)) { flag(n, '数字不对，超出了能记的范围', true); return false; }
    recs.push(r); return true;
  };
  const note = (d, part) => { const k = d + part; if (!notes.has(k)) notes.set(k, { d, part, data: [], said: [] }); return notes.get(k); };

  if (!MARKED.test(str)) flag(Math.max(1, lines.findIndex((l) => l.trim()) + 1), `文件开头缺一行“> ${MARK}”`);

  // ---------- 先按日期切开 ----------
  const blocks = []; let zone = gym ? 'gym' : '', cur = null;
  const open = (b) => { cur = { lines: [], ...b }; blocks.push(cur); };
  for (const [i, raw] of lines.entries()) {
    const n = i + 1, s = raw.trim(), title = s.replace(/^#{1,6}\s*/, '').replace(/\*\*/g, '').trim(), sharp = title !== s && s[0] === '#';
    if (sharp && /^饮食$/.test(title)) { zone = 'food'; cur = null; continue; }
    if (sharp && /^睡眠$/.test(title)) { zone = 'night'; open({ zone }); continue; }
    const m = title.match(DATE);
    if (m && (sharp || /^(?:\d{4}-)?\d{1,2}[-月]\d{1,2}日?\s*(?:[（(]周.[）)])?$/.test(title))) {
      const d = parseDate(year && !/^\d{4}/.test(m[1]) ? `${year}-${m[1]}` : m[1], today);
      if (zone === 'night' || !zone) zone = gym ? 'gym' : 'food';
      open({ zone, d, n });
      if (!d) { flag(n, '日期认不出来，要像 2026-12-20（周日）'); continue; }
      year = d.slice(0, 4);
      const w = title.match(/[（(]周(.)[）)]/)?.[1];
      if (!sharp || !/^\d{4}-\d\d-\d\d（周[一二三四五六日]）$/.test(title)) flag(n, `标题只写日期和周几，写成“${gym ? '##' : '###'} ${d}（周${week(d)}）”，其他的放到第一行或说明`);
      else if (w !== week(d)) flag(n, `这天是周${week(d)}，标题写成了周${w}`);
      if (seen.has(d + zone)) flag(n, '这一天写了两段，合成一段'); seen.add(d + zone);
      continue;
    }
    if (cur) cur.lines.push({ n, s });
  }
  for (const b of blocks) day(b);

  function day({ zone: z, d, n: top, lines: list }) {
    const part = z === 'gym' ? '训练' : z === 'night' ? '睡眠' : '饮食', first = FIRST[z] || [], rest = [], out = d ? note(d, part) : { data: [], said: [] };
    let said = false, table = null, t = null, head = 0, act = false, want = z === 'gym' ? 'lift' : z === 'night' ? 'night' : 'meal';
    for (const { n, s: line } of list) {
      const s = line.replace(/\*\*|`/g, '').trim();
      if (!s || s[0] === '>' || /^[-|:\s]+$/.test(s)) continue;
      if (/^(?:#{1,6}\s*)?说明\s*[:：]?$/.test(s)) { said = true; continue; }
      const h = s[0] === '|' && headOf(s);
      if (said && h) { said = false; flag(n, '说明要放在这天的最下面，表格挪到说明前面'); }
      if (said && s[0] === '#') { flag(n, '说明下面不分小节，这个小标题去掉'); continue; }
      if (said) { out.said.push(s.replace(/^[-•]\s*|^\d+[.、]\s+/, '')); continue; }
      rest.push({ n, s, h });
    }
    // 第一行要先读：每组的时间靠它
    const lead = rest.findIndex((x) => x.s[0] !== '|' && x.s[0] !== '#' && first.includes(x.s.replace(/^[-•]\s*/, '').split(/[:：]/)[0].trim()) && /[:：]/.test(x.s));
    if (lead >= 0 && d) { head = rest[lead].n; firstLine(rest.splice(lead, 1)[0]); }
    // 整天都没用模板的表：新来的 AI 还在照老办法写。先按老办法读，不让这天的数丢掉，再提醒
    if (d && z !== 'night' && rest.length && !rest.some((x) => x.h)) {
      const pre = z === 'gym' ? [`# 训练记录 · ${year} 年`] : [`# 饮食与睡眠记录 · ${year} 年`, '## 饮食'], keep = new Map(rest.map((x) => [x.n, lines[x.n - 1]])), end = rest.at(-1).n;
      let old = null; try { old = fromNotes([...pre, `### ${d}`, ...Array.from({ length: end - top }, (_, i) => keep.get(top + 1 + i) ?? '')].join('\n'), today); } catch { /* 老办法也读不出来，照模板一行行挑 */ }
      if (old?.recs.length) {
        for (const r of old.recs) add(top, r);
        for (const [i, k] of old.bad.entries()) bad.set(top + k - pre.length - 1, old.lines[i]);
        flag(top, `这天没用模板的表，先按老写法读了 ${old.recs.length} 条。照模板重写一遍`); return;
      }
    }
    const detail = {}, sums = { kcal: 0, n: 0, gap: false }; let total = null;
    for (const { n, s, h } of rest) {
      if (h) { table = h; if (h.near) flag(n, `表头要写成 ${row(HEADS[h.kind])}`); if ((h.kind === 'night') !== (z === 'night') || (h.kind === 'meal') !== (z === 'food')) flag(n, `这张表不该放在${part}里`); continue; }
      if (s[0] === '#') { table = null; flag(n, '模板里没有这一节。数字放第一行或表里，其他的话放说明'); continue; }
      if (s[0] !== '|') { if (LIFTY.test(s) || /\d\s*(?:千卡|大卡|kcal)/i.test(s)) flag(n, '没写在表里，数没读到', true); else flag(n, '第一行和表格以外的话，挪到说明'); out.said.push(s.replace(/^[-•]\s*/, '')); continue; }
      const c = cells(s);
      if (!table || !d && z !== 'night') { flag(n, table ? '上面的日期认不出来，这行没记' : `没有表头。${row(HEADS[want])}`, true); continue; }
      if (c.length !== table.cols) flag(n, `这一行有 ${c.length} 格，表头是 ${table.cols} 格`, c.length < table.cols - 1);
      if (c.length < table.cols - 1) continue;
      const at = (k) => (table.at[k] >= 0 ? c[table.at[k]] || '' : '');
      ({ lift, ball, sport, meal, night: sleep, detail: more })[table.kind](n, c, at);
    }
    if (d && !head && z !== 'night' && (rest.length || out.said.length || z === 'food')) flag(top, `缺第一行：${z === 'gym' ? '类型：…' : first.map((x) => `${x}：…`).join('｜')}`);
    // 手表数晚上才报，AI 常常只补进说明。说明不入账，这天的消耗就只能估，所以要点名提醒
    const late = z === 'food' && head && !act && out.said.map((x) => x.match(WATCHED)?.[1]).find(Boolean);
    if (late) flag(head, `说明里写了手表活动 ${late}，第一行没写。把活动和步数填到第一行，不然这天的消耗只能估`, true);
    for (const [label, cols] of Object.entries(detail)) for (const [i, l] of cols.entries()) if (l.length) out.data.push(`${label}${cols.length > 1 ? `（第 ${i + 1} 场）` : ''}：${l.join(' · ')}`);
    // 合计和各餐加起来对一遍。有一餐没报数就没法对
    if (total && sums.n && !sums.gap && Math.abs(total.v - sums.kcal) > 30) flag(total.n, `合计写的是 ${Math.round(total.v)}，各餐加起来是 ${Math.round(sums.kcal)}`);
    if (total && !sums.n && !sums.gap) add(total.n, total.r);

    function firstLine({ n, s }) {
      const got = {}, show = [], text = s.replace(/^[-•]\s*/, '').replace(/\s+/g, ' '), even = text.replace(LOOSE[z], '｜');
      if (even.split(/[｜|]/).length > text.split(/[｜|]/).length) flag(n, '第一行每项之间用“｜”隔开，不用分号、逗号');
      for (const bit of even.split(/[｜|]/)) {
        const [, key, v0] = bit.match(/^ ?([^:：]+?) ?[:：] ?(.*)$/) || [null, bit.trim(), ''], k = first.includes(key) ? key : plainKey(key), v = v0.replace(/[。；;，, ]+$/, '');
        if (!k) continue;
        if (k !== key && first.includes(k)) flag(n, `“${key.slice(0, 12)}”写成“${k}”`);
        if (!first.includes(k)) { flag(n, `第一行没有“${k.slice(0, 12)}”这一项，只有${first.join('、')}`); if (v) show.push(`${k} ${v}`); continue; }
        got[k] = v;
        if (!BLANK.test(v) && !/^体[重脂]$/.test(k)) show.push(`${k} ${v}`);
      }
      if (show.length) out.data.unshift(show.join(' · '));
      t = parseTime(got.时间?.match(SPAN)?.[1] || got.时间); act = got.活动 && !BLANK.test(got.活动);
      if (z === 'gym' && got.类型) want = /足球/.test(got.类型) ? 'ball' : /HIIT|跑步机|单车/i.test(got.类型) ? 'sport' : 'lift';
      if (z !== 'food') return;
      const gone = first.filter((k) => !(k in got)); if (gone.length) flag(n, `第一行少了${gone.join('、')}，没报就写“未报”`);
      const has = (k) => got[k] && !BLANK.test(got[k]), kg = has('体重') ? kgIn(got.体重) : null, fat = has('体脂') ? numeric(got.体脂) : null;
      if (has('体重') && kg == null) flag(n, '体重只写一个数，像 70.5 kg', true);
      if (has('体脂') && fat == null) flag(n, '体脂只写一个数，像 18%', true);
      if (kg != null) add(n, { d, k: 'weight', t: '07:30', timeUnknown: true, kg, ...(fat != null && { fat }) }); else if (fat != null) bad.set(n, '只写了体脂，没写体重，记不了');
    }
    function lift(n, c, at) {
      const name = at('动作'), load = at('重量'), did = table.times == null ? at('组×次') : timesIn(at('组×次'), c[table.times] || ''), says = at('备注');
      if (!name) return flag(n, '没写动作名', true);
      if ([...name].length > 16) flag(n, '动作名最多 16 个字，做法写到备注');
      if (/^(?:未报|未知|记不清)$/.test(load) || BLANK.test(did)) { bad.set(n, lines[n - 1].trim()); return null; }
      const kg = loadIn(load), sets = doneIn(did);
      if (kg == null) return flag(n, '重量只写一个数加 kg，或者自重、辅助 15 kg、未报。重量不同的组拆成几行', true);
      if (!sets) return flag(n, '组×次写成 3×8、3×每侧 8、3×60 秒 或 4×40 米。次数不同的组拆成几行', true);
      if (sets[0].split) flag(n, '次数不同的组拆成几行，像 3×7 一行、2×6 一行');
      const bw = load === '自重', move = findMove(name), pace = paceOf(says), every = sets.flatMap(({ sets: k, side, split, ...x }) => Array.from({ length: k }, () => ({ x, side })));
      for (const [i, { x, side }] of every.entries()) {
        const how = x.sec ? { by: 'sec' } : x.m ? { by: 'm' } : kg < 0 || bw && !move ? { bw: true } : kg === 0 && !bw ? { by: 'reps' } : {};
        if (!add(n, { d, t: t || '18:30', ...(!t && { timeUnknown: true }), k: 'set', liftName: name, kg, reps: x.reps ?? 1, ...(x.sec && { sec: x.sec }), ...(x.m && { m: x.m }), ...how, ...(side && { side: true }), ...((x.sec || x.m) && pace?.(i, every.length)) })) break;
      }
      if (says.length > 60) flag(n, '备注太长，挪到说明');
      const left = says.split(/[、，,；;]/).filter((x) => !(pace && /km\s*\/\s*h|坡度|间歇|时速/i.test(x))).join('、').trim();
      if (left && !BLANK.test(left)) out.data.push(`${name}：${left}`);
      return null;
    }
    function session(n, name, at, burn) {
      const span = at('时间'), long = at('时长'), far = at('距离'), eat = at(burn), start = parseTime(span.match(SPAN)?.[1] || span);
      if (BLANK.test(long)) { bad.set(n, lines[n - 1].trim()); return null; }
      const min = longIn(long), kcal = BLANK.test(eat) ? null : energyIn(eat), m = BLANK.test(far) ? null : metres(far);
      if (!min) return flag(n, '时长写成 1:18:00 或 78 分', true);
      if (!BLANK.test(eat) && kcal == null) flag(n, `${burn}只写一个数，范围放说明`);
      if (!BLANK.test(far) && m == null) flag(n, '距离写成 6,000 m 或 6 km');
      if (!BLANK.test(at('心率')) && !beats(at('心率'))) flag(n, '心率写成 平均/最高，像 150/185');
      add(n, { ...workout(localDay(d, start), start, name, min, kcal), ...(m >= 100 && { km: m / 1000 }) });
      return [BLANK.test(span) ? '' : ` ${span}`, (k, tag = k) => !BLANK.test(at(k)) && `${tag} ${at(k)}`.trim()];
    }
    function ball(n, c, at) {
      const r = session(n, '足球', at, '净消耗'); if (!r) return;
      const [when, say] = r; out.data.push(`足球${when}：${[say('类型', ''), say('位置', ''), say('高强度'), say('冲刺'), say('最高速度'), say('心率')].filter(Boolean).join('，')}`);
    }
    function sport(n, c, at) {
      const said1 = at('项目'), name = SPORTS.find((x) => said1.includes(x.name) && (x.name !== '跑步' || !said1.includes('HIIT')))?.name || said1;
      if (!name) { flag(n, '没写项目', true); return; }
      const r = session(n, name, at, '消耗'); if (!r) return;
      const [when, say] = r, l = [say('心率'), say('备注', '')].filter(Boolean);
      if (l.length) out.data.push(`${said1}${when}：${l.join('，')}`);
    }
    function more(n, c) {
      const { label } = table, k = DETAIL[label].find((x) => flat(x) === flat(c[0]) || flat(x).replace('／', '/') === flat(c[0]));
      if (!k) flag(n, `“${label}”表里没有“${c[0].slice(0, 12)}”这一行，挪到说明`);
      for (const [i, v] of c.slice(1).entries()) { (detail[label] ||= [])[i] ||= []; if (!BLANK.test(v)) detail[label][i].push(`${k || c[0]} ${v}`); }
    }
    function meal(n, c, at) {
      const label = at('餐次'), tag = label.split(/[（(]/)[0].trim(), when = at('时间'), what = at('内容'), raw = at('热量'), says = at('备注');
      if (isTotal(tag) && tag !== '全天') {
        const v = BLANK.test(raw) ? null : mealEnergy(raw);
        if (total) flag(n, '全天合计只写一行');
        if (v != null) total = { n, v, r: mealRecord(d, label, '当天合计', raw, null, proteinIn(at('蛋白')), mealNutrition({ nu: table.nu, note: table.at.备注 }, c, '')) };
        return;
      }
      if (/体重|晨重/.test(tag)) { flag(n, '体重写到当天第一行'); const kg = kgIn(what); if (kg != null) add(n, { d, k: 'weight', t: '07:30', timeUnknown: true, kg }); return; }
      if (/合计|累计|小计|还剩|还差|^到|^截至/.test(tag)) { flag(n, '中途的累计不写，只在一天结束时写一行全天合计'); return; }
      if (/消耗|活动|步数/.test(tag)) { flag(n, '消耗和步数写到当天第一行'); return; }
      if (/状态|目标|计划|备注|建议/.test(tag)) { flag(n, '这不是吃的，挪到说明'); return; }
      if (/^(?:原)?计划|未吃$|没吃$/.test(what)) { flag(n, '没吃的不写进表，挪到说明'); return; }
      if (!MEALS.includes(label)) flag(n, `餐次只用：${MEALS.join('、')}`);
      if (BLANK.test(raw)) { sums.gap = true; bad.set(n, lines[n - 1].trim()); return; }
      if (!what || BLANK.test(what)) flag(n, '没写吃了什么');
      if (!BLANK.test(when) && !/^(?:约\s*)?\d{1,2}[:：]\d\d(?:\s*[–-]\s*\d{1,2}[:：]\d\d)?(?:\s*报)?$/.test(when)) flag(n, '时间写成 08:20、12:49 报 或 未报');
      const r = mealRecord(d, BLANK.test(when) ? label : `${label}（${when}）`, what, raw, BLANK.test(when) ? parseTime(label) : parseTime(when), proteinIn(at('蛋白')), mealNutrition({ nu: table.nu, note: table.at.备注 }, c, what));
      if (!r) { flag(n, '热量只写一个数，像 约 380。范围放说明', true); sums.gap = true; return; }
      if (!add(n, r)) return;
      sums.kcal += r.kcal; sums.n++;
      if (!PLAIN.test(raw)) flag(n, '热量只写一个数，像 约 380。范围放说明');
      for (const k of ['蛋白', '脂肪', '碳水']) if (!BLANK.test(at(k)) && !PLAIN.test(at(k))) flag(n, `${k}只写一个数，不知道就写未知`);
      if (/\d\s*(?:千卡|大卡|kcal)|蛋白质\s*约?\s*\d/i.test(what)) flag(n, '内容只写食物和分量，热量和怎么估的挪到说明');
      const left = dropNutrition(says).replace(/^[\s。；;，,]+|[\s；;，,]+$/g, '');
      if (TINY.test(left)) flag(n, '微量营养和咖啡因写成一句“营养：钠约 300 mg、咖啡因 150 mg。”');
      if (left.length > 60) flag(n, '备注太长，挪到说明');
      if (left && !BLANK.test(left)) out.data.push(`${label}：${left}`);
    }
    function sleep(n, c, at) {
      if (BLANK.test(at('实睡'))) { bad.set(n, lines[n - 1].trim()); return; }
      const r = night([at('夜晚'), at('入睡–起床'), at('实睡')], year, today);
      if (!r) { flag(n, '夜晚写成 12-20→21，实睡写成 7h05', true); return; }
      if (!add(n, r)) return;
      const o = note(r.d, '睡眠'), l = ['深睡', '核心', 'REM', '清醒', '醒来', '效率', '评分'].filter((k) => !BLANK.test(at(k))).map((k) => `${k} ${at(k)}`);
      if (l.length) o.data.push(l.join(' · '));
      if (!BLANK.test(at('备注'))) o.said.push(at('备注'));
      if (at('备注').length > 60) flag(n, '备注太长，只留一句');
    }
  }
  issues.sort((a, b) => a.n - b.n);
  const miss = [...bad.entries()].sort((a, b) => a[0] - b[0]);
  return { recs, bad: miss.map((x) => x[0]), lines: miss.map((x) => x[1]), topic, issues, notes: [...notes.values()].filter((x) => x.data.length || x.said.length) };
}

// 复制给 AI 的一段话：哪份文件、第几行、错在哪，最后带上模板，没见过模板的 AI 也能照着改
export function fixText(sources) {
  const list = sources.filter((s) => s.issues?.length);
  return `我的月记有几行没按模板写，手机上的程序读不好。请照下面改原来的文件：只改写法，日期和数字不要变，挪走的话放进当天的说明，不要删。改之前先把整份文件读出来，写回去的也要是完整的一份，别的日子一天都不能少；做不到就别动文件，把改好的那几行发给我。改完从头检查一遍。\n${list.map((s) => `\n文件：${s.name}\n${s.issues.map((x) => `第 ${x.n} 行：${x.text.slice(0, 160)}\n  问题：${x.why}`).join('\n')}\n`).join('')}\n下面是模板。\n\n${TEMPLATE_TEXT}`;
}
