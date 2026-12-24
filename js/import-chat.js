// 读随手写的、语音转的、别的 AI 整理的文字，拆成饮食、睡眠、训练、体重。只靠规则，不联网。
// 原则：认得出就记，估出来的标明，认不出的原句退回给人看，不悄悄丢，也不硬编。
import { addDays, mondayOf, weekday, ymd } from './engine.js';
import { SPORTS, findLift, findMove, matchFood, guessKcal, isFood, moveNames, findFood } from './foods.js';
import { liftStyle } from './store.js';
import { parseDate, sleepRecord, workout, localDay, validRecord, fatIn } from './import-table.js';

const pad = (n) => String(n).padStart(2, '0');
const N = '(\\d+(?:\\.\\d+)?)';

// ---------- 先把写法统一 ----------
const DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function cnNumber(s) {
  let total = 0, part = 0, unit = 0;
  for (const c of s) {
    const u = { 十: 10, 百: 100, 千: 1000, 万: 10000 }[c];
    if (!u) { part = part * (unit ? 1 : 10) + DIGIT[c]; if (unit) { total += part * (unit === 10 ? 1 : 0); if (unit !== 10) continue; part = 0; } continue; }
    if (u === 10000) { total = (total + part) * u; part = 0; } else { total += (part || 1) * u; part = 0; }
    unit = u;
  }
  // “一百二”是 120，“一千八”是 1800
  return total + (part && unit >= 100 && !/[零〇]/.test(s) ? part * unit / 10 : part);
}
const UNITS = '个|组|次|遍|趟|轮|分钟|分|秒|小时|点|斤|两|公斤|千克|kg|克|g|ml|毫升|碗|杯|份|片|根|块|瓶|罐|盒|串|勺|条|只|颗|粒|盘|笼|袋|包|米|公里|千米|kcal|卡|号|月|日|节|场|步|张|枚|听|成|下';
const DAYTIME = '凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|夜里|半夜|今早|今晨|今晚|昨晚|昨夜';

function tidy(raw) {
  let s = raw.replace(/，/g, '\uE000').normalize('NFKC').replace(/\uE000/g, '，').replace(/\*\*|__|`|~~/g, '').replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D]/gu, ' ')
    .replace(/[~～〜—–→➜⇒]|->|=>/g, '-').replace(/([\d点半])\s*(?:到|至)\s*(?=[\d零一二两三四五六七八九十早上午中下晚凌次])/g, '$1-').replace(/≈|约莫|大约|大概|差不多|左右/g, '约')
    .replace(/公斤|千克|KG|Kg|kG/g, 'kg').replace(/千焦|kJ|KJ|kj/g, '千焦').replace(/卡路里|大卡|千卡|kcals?|calories|cals?(?![a-z])/gi, 'kcal').replace(/([\d零一二两三四五六七八九十百半])\s*克/g, '$1g').replace(/毫升|ML/g, 'ml')
    .replace(/千米|km\b|KM\b/gi, '公里');
  // 括号里的逗号不是分句
  s = s.replace(/[（(]([^（）()]*)[）)]/g, (_, x) => ` ${x.replace(/[，,；;。]/g, '、')} `);
  s = s.replace(new RegExp(`([^上午晨晚夜到，,。\\s-])一点(?!\\d|半|钟|[零一二三四五]十?)(?!\\s*(?:睡|起|-))`, 'g'), '$1些');
  s = s.replace(new RegExp(`([零〇一二两三四五六七八九十百千万]{1,12})(?=\\s*(?:个半|${UNITS}|餐后))`, 'g'), (m, x, at, all) => (/^[点号]/.test(all.slice(at + m.length)) && /[差有]$/.test(all.slice(0, at)) || x === '千' || x === '百' || x === '万' || x === '一' && /^下/.test(all.slice(at + 1)) ? m : String(cnNumber(x))));
  s = s.replace(/kcal/g, '千卡').replace(/(\d+)\s*个半(?=小时|钟头)/g, '$1.5').replace(/(\d+)\s*个(?=小时|钟头)/g, '$1').replace(/钟头/g, '小时').replace(/半个?小时/g, '30分钟').replace(/半(?=[碗份个杯盒根块斤瓶勺])/g, '0.5').replace(/([\d.]+)小时半/g, (_, h) => `${+h + 0.5}小时`);
  s = s.replace(/(\d{1,2})\s*(?:点钟?|时(?!长|间|段|候))\s*(半|1刻|一刻|3刻|三刻|\d{1,2}(?!\d|\s*(?:kg|千卡|组|次|个|公里|g))|[零〇一二三四五十六七八九]{1,3}(?=分|[^一-龥]|[睡起到醒吃]|$))?\s*分?(?!钟)/g,
    (_, h, m) => `${h}:${!m ? '00' : m === '半' ? '30' : /^[1一]刻/.test(m) ? '15' : /^[3三]刻/.test(m) ? '45' : pad(/^\d/.test(m) ? +m : cnNumber(m))}`);
  s = s.replace(/(\d{1,2})(?::(\d\d))?\s*(am|pm)\b/gi, (_, h, m, x) => `${pad(+h % 12 + (/p/i.test(x) ? 12 : 0))}:${m || '00'}`);
  s = s.replace(new RegExp(`(${DAYTIME})(?:的|大?约)?\\s*(\\d{1,2}):(\\d\\d)`, 'g'), (_, w, h, m) => {
    h = +h;
    if (/下午|傍晚/.test(w) && h < 12) h += 12;
    else if (/晚|夜/.test(w)) h = h === 12 ? 0 : h >= 5 && h < 12 ? h + 12 : h;
    else if (w === '中午' && h < 6) h += 12;
    else if (w === '凌晨' && h === 12) h = 0;
    return `${w} ${pad(h)}:${m}`;
  });
  s = s.replace(/(^|[^\d,])(\d{1,2}),(\d{3})(?=\s*(?:千卡|千焦|步|ml|米)|[^\d,]|$)/g, '$1$2$3');
  s = s.replace(/(\d)\s*卡(?=$|[^一-龥]|[的吧左，。、])/g, '$1千卡').replace(/(\d+(?:\.\d+)?)\s*千焦/g, (_, v) => `${Math.round(v / 4.184)}千卡`);
  s = s.replace(/[ \t\u3000]{2,}/g, ' ').replace(/(\d|组|次|个|kg|秒|米|重)\s*[xX*✕✖╳⨉]\s*(?=\d)/g, '$1×').replace(/×\s+/g, '×').replace(/\s+×/g, '×');
  return s.replace(/\s\/\s*(?=[一-龥])(?![手边侧腿只组次天周])/g, '，').replace(/(^|[\s:：，])[A-H]\d[.、:：\s]+/g, '$1，').replace(/[ \t\u3000]+/g, ' ').trim();
}

// 训练里容易读错的几种写法，先换成好认的。月记和随手写的都先过这一遍
const KG = '(\\d+(?:\\.\\d+)?)\\s*(?:kg|公斤|千克)', TIMES = '\\s*(\\d+)\\s*(?:次|个|下)';
const BAR = new RegExp(`${KG}\\s*的?(?:空杆|直杆|曲杆|杠铃杆|地雷管杆?|杆)\\s*[+＋]\\s*(每边|两边各)?\\s*约?${KG}\\s*的?(?:杠铃|配重)?片(?:\\s*[×xX*]\\s*(\\d)\\s*[片张块])?`, 'gi');
const PLATES = new RegExp(`(?:(?:片重|挂片|加片|配重片?)\\s*(?:每边|两边各)\\s*约?\\s*${KG}|(?:每边|两边各)\\s*约?\\s*${KG}\\s*的?片)\\s*[、，,]?\\s*(?:一共|总共|合计|总重|共)\\s*约?\\s*${KG}`, 'gi');
const SPLIT = new RegExp(`(\\d+)(\\s*(?:次|个|下))([^\\d。；;]{0,30}?)各${TIMES}`, 'g'), BOTH = new RegExp(`((?:每侧|每边|单侧|左右各|两侧各)${TIMES})\\s*[，,、（(]?\\s*(?:每组)?\\s*(?:一共|总共|合计|共)${TIMES}[）)]?(?!\\s*[×xX*])`, 'g');
const ASIDES = /[（(]\s*(?:(?:原)?计划\s*(?:是|为)?\s*\d[^（）()]*|按计划(?:完成)?(?:\s*\d+(?:\.\d+)?\s*(?:km\s*[/／]\s*h|公里\s*[/／]\s*(?:h|小时)|%))?|(?:替换|替代|代替)[^（）()]*)[）)]/g;
// 速度、坡度、组间歇多久。只给计时和距离的组用。“第 1–4 轮 10 km/h，第 5 轮 11 km/h”按第几组分开记
const KMH = '(\\d{1,2}(?:\\.\\d{1,2})?)\\s*(?:km\\s*[/／]\\s*h|公里\\s*[/／]\\s*(?:h|小?时)|公里每小时|kph)', DUR = '(\\d{1,4}(?:\\.\\d)?)\\s*(分钟?|秒|min|s)(?![a-z])(?:\\s*(\\d{1,2})\\s*秒)?';
const TURN_KMH = new RegExp(`(?:第\\s*(\\d{1,2})(?:\\s*[-–—~～至到]\\s*(\\d{1,2}))?|(前|后|最后)\\s*(\\d{0,2}))\\s*[组轮趟]\\s*(?:都|均|各|用|是|跑|加到|提到)?\\s*${KMH}`, 'gi');
const WALK = '(?:慢走|快走|走|慢跑|休息|歇|恢复)', DASH = '(?:冲刺?|快?跑|全力)';
const DASH_WALK = new RegExp(`(\\d+\\s*秒)\\s*${DASH}\\s*[/／、，,+＋]\\s*\\d+\\s*(?:秒|分钟)\\s*${WALK}`, 'g');
export function paceOf(raw) {
  const s = raw.replace(/[（(][^（）()]*计划(?!外)[^（）()]*[）)]/g, (m) => (/实际/.test(m) ? m : ' ')).normalize('NFKC').replace(/\s+/g, ' '), one = (l) => { const x = [...new Set(l)]; return x.length === 1 ? x[0] : null; }; // 写了好几个不同的数，又没说是哪一组的，不猜
  const turns = [...s.matchAll(TURN_KMH)].map((m) => ({ a: +m[1] || 0, b: +m[2] || +m[1] || 0, side: m[3], n: +m[4] || 1, v: +m[5] }));
  const kmh = one([...s.replace(TURN_KMH, ' ').matchAll(new RegExp(`(\\d\\s*[-–—~至到]\\s*)?${KMH}|时速\\s*[:：]?\\s*约?\\s*(\\d{1,2}(?:\\.\\d{1,2})?)(?!\\d|\\s*[-–—~至到])`, 'gi'))].map((m) => (m[1] ? NaN : +(m[2] ?? m[3])))) || null;
  const inc = one([...s.matchAll(/坡度\s*[:：]?\s*约?\s*(\d{1,2}(?:\.\d)?)(?![\d.]|\s*(?:[-–—~至到]|秒|米|组|次|轮|趟|分))|坡\s*(\d{1,2}(?:\.\d)?)\s*%|(\d{1,2}(?:\.\d)?)\s*%\s*的?坡/g)].map((m) => +(m[1] ?? m[2] ?? m[3])));
  const rest = one([...s.matchAll(new RegExp(`\\d\\s*秒\\s*${DASH}\\s*[/、，,+]\\s*${DUR}\\s*${WALK}|(?:组间|间歇|休息|歇)(?:休息|时间)?\\s*[:：]?\\s*约?\\s*${DUR}|${DUR}\\s*(?:间歇|组间)`, 'gi'))].map((m) => { const i = m[1] ? 1 : m[4] ? 4 : 7; return Math.round(m[i] * (/^[分m]/i.test(m[i + 1]) ? 60 : 1) + (+m[i + 2] || 0)); }));
  const any = turns.length || kmh || inc != null || rest;
  return !any ? null : (i, n) => {
    const x = turns.find((y) => (y.side === '前' ? i < y.n : y.side ? i >= n - y.n : i + 1 >= y.a && i + 1 <= y.b)), v = x ? x.v : kmh;
    return { ...(v && { kmh: v }), ...(inc != null && { inc }), ...(rest && { rest }) };
  };
}
const LAST_KG = /(\d+\s*组?\s*[×xX*]\s*(?:每侧\s*)?\d+(?:\s*(?:次|个|下))?)\s*[，,、]\s*(?:都?是|都?用|重量|负重)?\s*约?(\d+(?:\.\d+)?\s*(?:kg|公斤|千克))(?=\s*(?:$|[，,。；;（(]))/i;
// “底部停 2 秒”“下放 3 秒”“组间停 60 秒”说的是怎么做，不是又做了一组。前提是同一行里别处已经写了做多少
const SECS = '(?:\\d{1,3}(?:\\.\\d)?|[一二两三四五六七八九十]{1,2})';
const HOLD = new RegExp(`([一-龥]{0,12}?)(停顿|停留|停住|停|顿住|顿|保持|撑住|定住|夹紧|收紧|挤压|收缩|下放|慢放|下落|离心) ?(?:约|大约)? ?(${SECS})(?: ?[-–—~～至到] ?${SECS})? ?(?:秒钟?|s(?![a-z]))(?: ?(?:再|后)(?:推|拉|起|站|蹲|放|跳|还原|发力)(?:起来?|回去?|上去?|下去?)?(?![一-龥]))?`, 'gi');
const HOLD_AT = /(?:每(?:次|个|下|组|趟|轮|侧|边)|最后|[一1] ?(?:次|个|下|组)|都|各|再|要|组间|中间|中途|之间|[底顶]部|[底顶]端|顶峰|最[高低]点|落地|站稳|到[底顶]|触[胸底]|胸[口前]|后|时|处)+$/;
const AMOUNT = /\d\s*(?:次|个|下|秒|米|分钟)|\d\/\d|[×xX*]\s*(?:每侧\s*)?\d/;
function dropHolds(s) {
  const out = s.replace(HOLD, (m, pre, verb, sec, at) => {
    const keep = /\d ?$/.test(s.slice(0, at)) && pre.match(/^(?:次|个|下|组|趟|轮|秒|米|分钟)/)?.[0] || '', word = pre.slice(keep.length), name = word.replace(HOLD_AT, '');
    if (findMove(word + verb)) return m; // “足弓收紧 30 秒”是动作的名字
    if (name.length < 2) return name === '悬' ? m : keep + ' '; // “悬停 20 秒”是动作
    const move = findMove(name), long = sec > 10 || /十/.test(sec);
    if (name !== word) return move ? `${keep}${name} ` : `${keep} `; // “深蹲底部停 2 秒”留下“深蹲”
    if (move?.by === 'sec') return `${keep}${name} ${m.slice(pre.length + verb.length)}`; // “平板支撑停 40 秒”是另一个动作
    return !long ? `${keep}${move ? name : ''} ` : move || MOVE_WORD.test(name) ? m : `${keep} `;
  });
  if (out === s) return s;
  // 只写了停多久的，那就是做的量：“每侧停 20 秒”“3 组，每组保持 60 秒”
  if (!AMOUNT.test(out)) return /\d ?[组轮趟]/.test(s) ? s.replace(/(每[组轮趟侧边]|\d ?[组轮趟] ?[，,、]?) ?(?:各|都)? ?(?:保持|停顿|停留) ?(?=\d)/g, '$1 ') : s;
  return out.replace(/[（(][\s，,]*[）)]/g, '').replace(/([，,；;、:：])\s*[，,；;、]+/g, '$1').replace(/ {2,}/g, ' ').replace(/ ?[，,；;、]? ?$/, '');
}
// “冲刺 6 次，每次 8 秒”是 6 组 8 秒。按时间、距离练的动作，几次就是几组；按次数练的，每次几秒是在说快慢
const TIMED = /冲刺$|冲刺跑$|折返跑$|行走$|爬行$|支撑$|悬垂$|静蹲$|战绳$/;
const EACH_TIME = /(?:(\d{1,2}) ?[组轮] ?(?:[×xX*]|[，,、]? ?每[组轮]) ?)?(\d{1,2}) ?[次趟] ?[，,、]? ?(每[次趟])? ?(?:各|约|大约|坚持|保持|冲刺?|跑|走|撑|做)? ?(\d{1,3}(?:\.\d)?) ?(秒钟?|米|分钟)/g;
const TIMES_AFTER = /(\d{1,3}) ?(米|秒) ?([×xX*])? ?(\d{1,2}) ?[次趟](?! ?[，,、]? ?每)/g;
function eachTime(s, title) {
  // 往前找最近的一个动作名；这一句里没写，就用小标题的
  const kind = (at) => {
    for (const name of (s.slice(Math.max(0, at - 80), at).split(/[；;。\n]/).at(-1).match(/[一-龥A-Za-z]{2,}/g) || []).reverse().concat(title || [])) {
      const move = findMove(name);
      if (move || TIMED.test(name)) return ['sec', 'm'].includes(move?.by) || !move ? 'timed' : 'reps';
      if (MOVE_WORD.test(name)) return '';
    }
    return '';
  };
  // 没写“每次”的，十次以内才算：“战绳 30 秒 40 次”是半分钟甩了 40 下
  return s.replace(EACH_TIME, (m, sets, n, each, v, u, at) => {
    const how = each || n <= 10 ? kind(at) : '', all = (sets || 1) * n;
    if (each && how === 'reps' && /秒/.test(u) && v <= 10) return m.slice(0, m.search(/ ?[，,、]? ?每[次趟]/));
    return how === 'timed' && all <= 40 ? `${all} 组×${v} ${u}` : m;
  }).replace(TIMES_AFTER, (m, v, u, by, n, at) => (n <= (by || u === '米' ? 40 : 10) && kind(at) === 'timed' ? `${n} 组×${v} ${u}` : m));
}
export function plainSets(s, title = '') {
  s = dropHolds(eachTime(s.replace(/[ \u3000]{2,}/g, ' '), title)); // 一长串空格会让下面的规则变得很慢
  // 括号里是原来打算做多少、换掉了哪个，外面写的才是做了的。只写“（计划）”的整句都是计划，不动
  const bare = s.replace(ASIDES, (m) => (/实际/.test(m) ? m : ' '));
  if (/\d\s*[组轮趟]|[×xX*]\s*\d/.test(bare) && !/千卡|大卡|kcal/i.test(s)) s = bare;
  s = s
    .replace(BAR, (_, bar, both, plate, n) => `${Math.round((+bar + plate * (n || (both ? 2 : 1))) * 1000) / 1000}kg`) // “20kg 杆＋5kg 片”是 25kg，不是自重加 5
    .replace(PLATES, (m, a, b, sum) => (+sum === (a || b) * 2 ? `${sum}kg` : m)) // “片重每边约 15kg、共约 30kg”用总数
    .replace(/每(?:只|条)?(?:脚|腿)/g, '每侧')
    .replace(SPLIT, (m, n, u, mid, k) => (k * 2 === +n && /左右|两[侧边脚腿]/.test(mid) ? n + u + mid.replace(/[，,、\s]*(?:左右|两[侧边脚腿])?$/, '') : m)) // “8 次，两脚换着来，各 4 次”说的是这 8 次怎么分
    .replace(BOTH, (m, one, k, n) => (+n === k * 2 ? one : m)) // “每侧 4 次，每组共 8 次”
    .replace(/左右(?:两?[侧边脚腿手])?\s*各(?=\s*\d+\s*(?:次|个|下|秒|米|组|[×xX*]))/g, '每侧') // 不换的话，“左右”会当成“约”
    .replace(/(\d+)(\s*(?:次|个|下))\s*[，,、]\s*每组共\s*(\d+)\s*(?:次|个|下)/g, (m, n, u, all) => (n === all ? n + u : m))
    .replace(DASH_WALK, '$1'); // “20 秒冲／40 秒走”，走的那段是休息
  const flat = s.replace(TURN_KMH, ' '); // 每一轮的速度由 paceOf 读，留着会被当成组数
  if (flat !== s && /(?:^|[^第前后\d\s\-–—~～至到])\s*\d+\s*[组轮趟]/.test(flat)) s = flat;
  // “深蹲 3 组×10 次，100kg”：整句只有一个重量、写在最后的，挪到前面，不然会记成徒手
  return (s.match(/\d\s*(?:kg|公斤|千克)/gi) || []).length === 1 ? s.replace(LAST_KG, (_, sets, kg) => `${kg} ${sets}`) : s;
}

// “分腿蹲（向后撤步，杆在身体正面）：”括号里是怎么做，“提踵：腿举器械，4 组”冒号后面是在哪做的，都不是动作名
function plainHead(s) {
  const i = s.search(/[:：]/), head = i > 60 ? '' : s.slice(0, Math.max(i, 0));
  if (!MOVE_WORD.test(head)) return s;
  return head.replace(/ ?[（(](?:[^（）()]{7,}|双[脚腿手])[）)] ?$/, '') + s[i] + s.slice(i + 1).replace(/^ ?[^\d，,:：]{0,12}器械 ?[，,]/, ' ');
}

// 这些数字没有地方记，留着只会被当成别的
const NOISE = [
  /[（(]?(?:快拉慢放|快起慢落)[）)]?/g,
  /[¥￥$]\s*\d+(?:\.\d+)?|\d{1,9}(?:\.\d{1,4})?\s*(?:元|块钱|人民币|rmb)|\d{2,9}(?:\.\d{1,4})?\s*块(?![一-龥]*[糖肉排糕])/gi,
  /(?:蛋白质?|碳水(?:化合物)?|脂肪|膳食纤维|纤维|钠|糖分?)\s*[:：]?\s*约?\s*\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\s*m?g/g,
  /\d+(?:\.\d+)?\s*g\s*(?:的)?(?:蛋白质?(?!粉)|碳水(?:化合物)?|脂肪|膳食纤维|纤维)/g,
  /(?:平均|最大|最高)?心率\s*[:：]?\s*\d+(?:\s*-\s*\d+)?(?:\s*bpm)?/gi, /(?:平均)?配速\s*[:：]?\s*\d+\s*['′:分]\s*\d*\s*["″秒]?(?:\s*\/\s*公里)?/g,
  /@?\s*(?:RPE|RIR)\s*[:：]?\s*\d+(?:\.\d+)?(?:\s*-\s*\d+)?/gi, /(?:组间)?(?:休息|间歇)\s*[:：]?\s*\d+(?:\s*-\s*\d+)?\s*(?:秒|分钟|分|s|min)/gi,
  /(?:每次)?(?:保持|停顿|停留|顶峰收缩|离心)\s*\d+\s*(?:秒|s)/g, /体脂率?\s*[:：]?\s*\d+(?:\.\d+)?\s*%?/g, /BMI\s*[:：]?\s*\d+(?:\.\d+)?/gi,
  /(?:走了?|步数|今日步数)\s*[:：]?\s*约?\s*\d+\s*步/g, /\d{3,}\s*步/g, /(?:相?比|对比|较)\s*(?:昨天|前天|昨日|前日|上次|上周|上月|之前)[^，,]*/g, /(?:\d+(?:\.\d+)?\s*-\s*)?\d+(?:\.\d+)?\s*公里\s*(?:\/\s*(?:h|小时)|每小时)|(?:时速|速度)\s*[:：]?\s*约?\s*\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?(?:\s*公里)?/gi, /坡度?\s*[:：]?\s*约?\s*\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\s*%|坡度\s*\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?|\d+(?:\.\d+)?\s*%\s*的?坡度?/g,
];
const PLAN = /计划(?!完成)|打算|准备(?:吃|练|睡|明)|目标|建议|推荐|争取|还差|还剩|剩余|剩下|还能吃|还可以吃|明天|明日|明早|明晚|后天|下次|下周|预计|如果|要是|最好|别忘|记得|应该(?:吃|练|睡)|(?:^|[^不没])想(?:吃|练|睡)|(?:^|[^想需])要(?:吃|练|睡)|参考|上限|下限/;
const INFO = /基础代谢|静息|BMR|TDEE|总消耗|全天消耗|活动消耗|缺口|盈余|赤字|额度|预算|腰围|臀围|胸围|围度|深睡|浅睡|快速眼动|REM|清醒|睡眠(?:评分|得分|质量)|得分|评分|餐后血糖|血糖|血压/i;
const REFUSE = /(?:没有?|不|未|别|忘了?|忘记)(?:吃|喝|练|睡|称|做|去|记|报)|(?:早餐|早饭|午餐|午饭|晚餐|晚饭|训练|运动|体重|睡眠)\s*[:：]?\s*(?:没有?|未|无|跳过|略|断食|休息|-+$|\/$)|休息日|断食/;

// ---------- 睡眠、体重、有氧 ----------
const TIME = /(\d{1,2}):(\d\d)(?!:?\d)/g;
const clockOf = (h, m) => (+h < 24 && +m < 60 ? `${pad(+h)}:${m}` : +h === 24 ? `00:${m}` : null);
function hoursOf(s) {
  const t = s.replace(TIME, ' ');
  let m = t.match(new RegExp(`${N}\\s*(?:小时|hours?|hrs?|h)\\s*(?:(\\d{1,2})\\s*(?:分钟?|min\\b|m\\b|$))?`, 'i'));
  if (m) return +m[1] + (+m[2] || 0) / 60;
  m = t.match(new RegExp(`${N}\\s*(?:分钟|分|min(?:ute)?s?|')(?:\\s*(\\d{1,2})\\s*(?:秒|"))?`, 'i'));
  return m ? (+m[1] + (+m[2] || 0) / 60) / 60 : null;
}
const PLAYS = [[/踢.{0,8}球|足球/, '足球'], [/打.{0,8}篮球|篮球/, '篮球'], [/羽毛球/, '羽毛球'], [/乒乓/, '乒乓球'], [/网球/, '网球'], [/骑车|骑行|单车|自行车/, '骑车'], [/爬坡/, '爬坡走'], [/爬楼|楼梯/, '爬楼'], [/爬山|登山(?!跑)|徒步/, '徒步'], [/快走|健走/, '快走'], [/散步|遛弯|走路|溜达|遛狗/, '散步'], [/游泳|游了/, '游泳'], [/拳击|搏击|泰拳/, '拳击'], [/瑜伽|瑜珈/, '瑜伽'], [/跳舞|舞蹈|尊巴/, '跳舞'], [/太极|八段锦/, '太极'], [/力量训练|撸铁|举铁|健身房?|抗阻/, '力量训练'], [/\bcycling\b|\bbik(?:e|ing)\b/i, '骑车'], [/\bswim/i, '游泳'], [/\byoga\b/i, '瑜伽'], [/\bwalk/i, '快走'], [/\brun(?:ning)?\b|慢跑|晨跑|夜跑|跑步|跑了|快跑|有氧跑|跑$|^跑/i, '跑步']];
const DAILY = /工作|上班|通勤|开会|会议|看|读|学|写|加班|休息|开车|坐车|地铁|刷|游戏|等|排队|泡|洗|冥想|呼吸|聊|做饭|家务|站|坐|躺|断食|用时|时长|间隔|耗时|共|约/;
const PACE = { 跑步: 6.5, 快走: 11, 散步: 13, 徒步: 15, 骑车: 3.5, 游泳: 25, 爬坡走: 12 }; // 只写了距离时，一公里大概几分钟

// ---------- 训练：先切成记号，再拼成一组一组 ----------
const TOKEN = new RegExp([
  '(辅助|助力|加重|负重|配重|\\+)?\\s*约?\\s*(\\d+(?:\\.\\d+)?(?:\\/\\d+(?:\\.\\d+)?)*)\\s*kg(?:\\s*\\/?\\s*(?:每?手|每?边|单?侧|只|个))?', // 1 2 重量
  '(自重|徒手|空手)(?=[×\\s\\d]|$)', // 3
  '(第\\s*\\d+\\s*组\\s*[:：]?)', // 4
  '(共|总共|一共|合计)?\\s*(各|每个重量)?\\s*(\\d+)\\s*(?:组|趟|轮|sets?)(?![一-龥]*合)', // 5 6 7 组数
  '(\\d+)\\s*(?:分钟|分)\\s*(?:(\\d{1,2})\\s*秒)?', // 8 9
  '(\\d+(?:\\/\\d+)*)\\s*(次|个(?!人|月|小时|钟|字|问题|需求|视频|朋友|同事|会)|下(?!午|班|雨|课)|遍|步|reps?|秒|s(?![a-z])|米|m(?![a-z])|公里)', // 10 11 每组的量，可以是 12/10/8
  '(\\d+(?:\\/\\d+)+)', // 12
  '(\\d+(?:\\.\\d+)?)', // 13 没单位的数
].join('|'), 'gi');
const EDGE_L = /^(?:我|今天|今日|早上|上午|中午|下午|晚上|傍晚|练后|做了?|练了?|完成了?|进行了?|然后|接着|之后|再|又|最后|先|用|了|的|和|还有|加上|以及|外加|主项|辅项|热身(?=.{2})|[:：，,、·.;；×\-\s]|\d{1,2}[.、)])+/;
const EDGE_R = /(?:做了?|练了?|完成了?|进行了?|了|共|总共|合计|一共|每组|每趟|每轮|每次|各|用|约|分别|正式组?|热身组?|每侧|每边|单侧|单边|左右各?|每手|每腿|前|后|重量|负重|的|然后|和|[:：，,、·.;；×@\-\s])+$/;
const SIDE = /每侧|每边|单侧|左右|每腿|单腿各|每条腿|每只?手各?|\/侧|\/边|\/腿/;
export const MOVE_WORD = /蹲|推|拉|举|撑|划船|引体|飞鸟|夹胸|卷腹|支撑|摆荡|行走|提箱|爬行|熊爬|跳|转体|臀桥|悬垂|死悬|提踵|下压|耸肩|冲刺|战绳|药球|壶铃|沙袋|死虫|鸟狗|登阶|登山|拉伸|泡沫轴|激活|绕环|波比|挺身|弹力带|平衡|抗旋|核心|绳梯|站立|仰卧|俯卧|侧卧|屈伸|旋转|外旋|内旋|绕肩|哑铃|杠铃|绳索/;
const NOT_MOVE = /[每单双左右前后第最然再接着共组次侧边手加减重轻热身力竭休息还有换到]/; // 夹在两组中间、不是动作名的话
const BAND = /^(?:帕洛夫推|伐木)$/; // 没写重量时，多半是弹力带，只计次数
const FREE = /^(?:深蹲|箭步蹲|保加利亚蹲|侧弓步|提踵|登阶|臀推|单腿硬拉|相扑硬拉)$/; // 没写重量时，当成徒手做

// “帕洛夫推（弹力带）”“农夫行走 单手”：后面跟的说明不算另一个动作
const EXTRA = /^(.{2,}?)(?:弹力带|弹力绳|单手|双手|单臂|轻重量|慢速|小重量|大重量|每手|加速|标准|正常)$/;
function plainName(name, known) {
  const m = name.match(EXTRA);
  return m && (findLift(known.lifts, m[1]) || findMove(m[1])) ? m[1] : name;
}
const styleOf = (name, known) => (name ? findLift(known.lifts, name) || findMove(name) : null);
function parseSets(clause, known) {
  // “3×每侧 12”：每侧夹在乘号后面，也是 3 组 12 次
  const s = clause.replace(/每组|每趟|每轮/g, ' ').replace(/× ?(?:每侧|每边|单侧|每条?腿|每只?手) ?各? ?(?=\d)(?!\d+(?:\.\d+)? ?kg)/gi, '×'), toks = [];
  let at = 0;
  const gap = (x) => { const t = x.replace(EDGE_L, '').replace(EDGE_R, ''); const w = t.slice(t.search(/[:：][^:：]*$/) + 1).replace(EDGE_L, '').split(/\s+/);
    for (let i = 1; i < w.length; i++) if (styleOf(w.slice(i).join(''), known)) return w.slice(i).join(''); // “练背 引体”取后面的动作名
    return w.join(''); };
  for (const m of s.matchAll(TOKEN)) {
    const before = s.slice(at, m.index), g = gap(before), x = { gap: g, raw: before, chain: /×\s*$/.test(before) || s[m.index - 1] === '×' };
    if (m[2]) Object.assign(x, { u: 'kg', v: m[2].split('/').map((n) => (/辅助|助力/.test(m[1] || '') || /(?:辅助|助力)\S{0,3}$/.test(before) ? -n : +n)), bw: /辅助|助力|\+|加重/.test(m[1] || '') || /自重\s*$|(?:辅助|助力)\S{0,3}$/.test(before) });
    else if (m[3]) Object.assign(x, { u: 'kg', v: [0], bw: true });
    else if (m[4]) x.u = 'break';
    else if (m[7]) Object.assign(x, { u: 'set', v: [+m[7]], total: !!m[5], each: !!m[6] });
    else if (m[8]) Object.assign(x, { u: 'sec', v: [m[8] * 60 + (+m[9] || 0)] });
    else if (m[10]) Object.assign(x, { u: /秒|^s$/i.test(m[11]) ? 'sec' : /公里/.test(m[11]) ? 'm' : /米|^m$/i.test(m[11]) ? 'm' : 'rep', v: m[10].split('/').map((n) => n * (m[11] === '公里' ? 1000 : 1)) });
    else if (m[12]) Object.assign(x, { u: null, v: m[12].split('/').map(Number) });
    else Object.assign(x, { u: null, v: [+m[13]] });
    toks.push(x); at = m.index + m[0].length;
  }
  if (!toks.length) return { name: gap(s), toks, groups: [] };
  const tail = gap(s.slice(at));
  // “3 组 12 次的深蹲”：名字在数字后面
  const after = !toks[0].gap;
  const groups = [];
  for (const x of toks) {
    const cur = groups.at(-1), other = x.u === 'kg' && /^\s*[、，,；;]/.test(x.raw) && /^[一-龥]{2,8}$/.test(x.gap) && !NOT_MOVE.test(x.gap); // 没见过的名字后面跟着重量，是另一个动作
    const real = x.gap && (other || MOVE_WORD.test(x.gap) || findMove(x.gap) || findLift(known.lifts, x.gap));
    if (!cur) groups.push({ name: x.gap, toks: [x] });
    else if (x.gap && cur.name && findMove(cur.name + x.gap)) { cur.name += x.gap; cur.toks.push(x); }
    else if (after && (real || cur.shut)) {
      if (real) cur.name ||= x.gap;
      if (x.u === 'kg') { cur.toks.push(x); cur.shut = true; } else groups.push({ name: '', toks: [x] });
    } else if (real && x.gap !== cur.name) groups.push({ name: x.gap, toks: [x] });
    else cur.toks.push(x);
  }
  if (tail && groups.at(-1) && !groups.at(-1).name) groups.at(-1).name = tail;
  return { name: groups[0].name, toks, groups: groups.map((g) => ({ ...g, name: plainName(g.name, known), side: SIDE.test(clause), sets: setsOf(g.toks, styleOf(plainName(g.name, known), known)) })) };
}

// 乘号连着的几个数，按有没有单位分清谁是组数
function setsOf(toks, style = null) {
  const list = [], weighed = !style?.bw && !style?.by, noKg = !toks.some((x) => x.u === 'kg');
  for (let i = 0; i < toks.length; i++) {
    const run = [toks[i]];
    while (toks[i + 1]?.chain) run.push(toks[++i]);
    if (run.length > 1 && run[1].u === 'kg' && !run[0].u && run[0].v[0] <= 2) run.shift(); // “2×24kg”是一手一个
    const kg = run.find((x) => x.u === 'kg'), rest = run.filter((x) => x.u !== 'kg');
    if (noKg && weighed && rest.length === 2 && !rest[0].u && (!rest[1].u || rest[1].u === 'rep') && rest[0].v[0] >= 20) { rest[0].u = 'kg'; list.push(rest.shift()); } // “深蹲 100×5”
    if (!kg && rest.length === 3 && rest.every((x) => !x.u) && rest[0].v[0] > 20) { rest[0].u = 'kg'; list.push(rest.shift()); }
    if (run.length > 1 && rest.length === 2) {
      const [a, b] = rest;
      if (a.u === 'set') b.u ||= 'x'; else if (b.u === 'set') a.u ||= 'x'; else if (b.u) a.u = 'set'; else if (a.u) b.u = 'set';
      else {
        // 60kg×8×3 习惯写“次数×组数”；4×8 习惯写“组数×次数”；12×4 这样前大后小的当 12 次 4 组
        const flip = kg && run[1].chain && run.length === 3 && run[0] === kg ? !(a.v[0] <= 6 && b.v[0] > 6) : weighed ? a.v[0] >= 8 && b.v[0] <= 5 : a.v[0] >= 8 && a.v[0] > b.v[0];
        (flip ? b : a).u = 'set'; (flip ? a : b).u = 'x';
      }
    } else if (run.length > 1) for (const x of rest) x.u ||= 'x';
    list.push(...run.filter((x) => !list.includes(x)));
  }
  const segs = [{}], all = [];
  for (const x of list) {
    let cur = segs.at(-1);
    const slot = x.u === 'kg' ? 'kg' : x.u === 'set' ? 'n' : x.u === 'break' ? null : 'q';
    if (!slot) { if (cur.q) segs.push({}); continue; }
    if (slot === 'n' && x.each) { all.push(x.v[0]); continue; }
    if (slot === 'n' && x.total && (cur.n || segs.length > 1)) continue;
    if (cur[slot]) { segs.push(cur = {}); }
    cur[slot] = x;
  }
  const out = []; let load = null;
  for (const seg of segs) {
    if (seg.kg) load = seg.kg;
    if (!seg.q) continue;
    const n = seg.n?.v[0] ?? all[0] ?? 1, u = seg.q.u === 'x' || !seg.q.u ? 'rep' : seg.q.u, bare = !seg.q.u;
    const loads = load ? load.v : [null], many = Math.max(loads.length, seg.q.v.length);
    if (n < 1 || n > 40) continue;
    if (loads.length > 1 && seg.q.v.length > 1 && loads.length !== seg.q.v.length) continue;
    for (let i = 0; i < many; i++) for (let j = 0; j < (many > 1 && n === many ? 1 : n); j++) out.push({ u, bare, v: seg.q.v[Math.min(i, seg.q.v.length - 1)], kg: loads[Math.min(i, loads.length - 1)], bw: !!load?.bw });
  }
  return out;
}

// 认出是哪个动作、该怎么记。自己已有的动作按它的记法，没见过的看写了什么：有重量按重量，有秒数按计时
function shape(g, known) {
  const own = findLift(known.lifts, g.name), lib = own || findMove(g.name), by = lib?.by, name = lib?.name || g.name, sets = [];
  let why = '';
  const heavy = !lib && /哑铃|杠铃|卧推|硬拉|下拉|弯举|飞鸟|下压|腿举|推举|推胸|推肩|器械|绳索|夹胸|平举|史密斯/.test(name);
  // “深蹲 60kg 3×8，顶峰 2 秒”：已经按次数记了，后面短短几秒是怎么做
  const counted = by !== 'sec' && by !== 'm' && g.sets.some((x) => x.u === 'rep' && (lib || x.kg > 0));
  for (const x of g.sets) {
    if (counted && x.u === 'sec' && x.v <= 10) continue;
    if (by !== 'sec' && by !== 'm' && x.u === 'sec' && x.v <= 5 && x.kg > 0) { why = '没写次数'; continue; } // “深蹲 60kg 3 组，底部停 2 秒”
    const u = x.u === 'rep' && x.bare && (by === 'sec' || by === 'm') ? by : x.u;
    if (heavy && u === 'rep' && x.kg == null) { why = '没写重量'; continue; }
    let style = own ? liftStyle(own) : lib?.side || g.side ? { side: true } : {}, to = name;
    if (!own) {
      if (u !== 'rep') style.by = u;
      else if (by === 'reps' && !(x.kg > 0) || x.kg == null && lib && BAND.test(name)) style.by = 'reps'; // 平常徒手做的动作写了重量，就按重量记
      else if (x.bw || lib?.bw) style.bw = true;
      else if (x.kg == null && !lib) style.by = 'reps';
    }
    // 靠重量算价的动作没写重量：腿上的多半是徒手做，别的不猜
    if (u === 'rep' && x.kg == null && lib && !lib.bw && !by && !style.by) {
      if (!FREE.test(name)) { why = '没写重量'; continue; }
      to = '徒手' + name; style = { ...(style.side && { side: true }), by: 'reps' };
    }
    sets.push({ liftName: to, kg: x.kg ?? 0, reps: u === 'rep' ? x.v : 1, ...(u === 'sec' ? { sec: x.v } : u === 'm' ? { m: x.v } : {}), ...style });
  }
  return { sets, why };
}
// 给月记用：一行一个动作，读得准才返回
export function lineSets(text, name = '') {
  const s = tidy(text), known = { lifts: [] };
  if (/待定|未报|未记|记不清|不确定|计划|未完成|没做|目标|下次|\d\s*-\s*\d|或\s*\d/.test(s)) return [];
  const { groups } = parseSets(NOISE.reduce((x, re) => x.replace(re, ' '), s).replace(/每组|每趟/g, ' '), known), g = groups[0];
  if (groups.length !== 1 || !g.sets.length) return [];
  const to = name || g.name;
  if (!to || to.length > 16 || !(findMove(to) || MOVE_WORD.test(to)) || /^第|组$|^共/.test(to)) return [];
  return shape({ ...g, name: to }, known).sets;
}

// ---------- 饮食 ----------
const MEAL = [[/早餐|早饭|早点|早上|早晨|清晨|今早|今晨|breakfast/i, '早餐'], [/下午茶|下午|加餐|零食|点心|snack/i, '加餐'], [/午餐|午饭|中饭|中餐|中午|lunch/i, '午餐'], [/夜宵|宵夜|半夜|夜里|凌晨|睡前/, '夜宵'], [/晚餐|晚饭|晚上|傍晚|今晚|昨晚|昨夜|dinner/i, '晚餐'], [/上午/, '上午加餐'], [/练后|训练后|运动后|赛后/, '练后加餐']];
const MEAL_WORDS = /早餐|早饭|早点|下午茶|加餐|零食|点心|午餐|午饭|中饭|中餐|夜宵|宵夜|晚餐|晚饭|breakfast|lunch|dinner|snacks?/gi;
const MEAL_AT = { 早餐: '08:00', 上午加餐: '10:00', 午餐: '12:30', 加餐: '16:00', 晚餐: '19:00', 练后加餐: '20:30', 夜宵: '22:00' };
const EAT = /吃|喝|干了|炫了|整了|来了|点了|啃了|嗦了|零嘴|外卖/;
const ZERO = /^(?:白开水|温水|热水|凉水|矿泉水|水|绿茶|红茶|无糖茶|乌龙茶|茶|苏打水|气泡水|零度可乐|无糖可乐|无糖饮料)$/;
const CHATTER = /效果|结果|方面|全面|面对|包括|加油|表面|[上下里后前外]面|很棒|不错|控制|继续|记录|注意|感觉|状态|吃得|吃的|胃口|饱|饿|撑|规律|干净|清淡$|热量|营养|身体|保持/;
const QTY = '个|只|颗|粒|枚|串|片|块|根|条|张|碗|杯|份|瓶|罐|盒|盘|笼|袋|包|勺|听|g|ml|斤|两';
const kcalAll = /约?\s*(\d+(?:\.\d+)?(?:\s*\+\s*\d+(?:\.\d+)?)*)(?:\s*-\s*(\d+))?\s*千卡/g;
function kcalOf(m) {
  const lo = m[1].split('+').reduce((a, x) => a + +x, 0), hi = m[2] ? +m[2] : lo;
  return hi < lo || hi > lo * 1.6 ? null : Math.round((lo + hi) / 2);
}
function foodItem(raw) {
  let s = raw.replace(/小吃/g, '小\uE001').replace(/^[:：\s·\-=]+|[:：\s·\-=]+$/g, ''), kcal, wide = false;
  const all = [...s.matchAll(kcalAll)];
  if (all.length) { kcal = kcalOf(all[0]); wide = kcal == null; s = s.replace(kcalAll, ' '); }
  s = s.replace(/约|吃了?|喝了?|干了|炫了|整了|来了|点了|啃了|嗦了|一共|总共|合计|共(?!饺)|热量|摄入|估算|估计|\bis\b/g, ' ').trim();
  const item = { qty: 1, unit: '', grams: null, size: 1 };
  const q = s.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${QTY})(?![a-z])`, 'i'));
  if (q) {
    const n = +q[1], u = q[2].toLowerCase();
    if (/^(?:g|ml|斤|两)$/.test(u)) item.grams = n * { g: 1, ml: 1, 斤: 500, 两: 50 }[u]; else Object.assign(item, { qty: n, unit: u });
    s = s.replace(q[0], ' ');
    const more = s.match(/(\d+(?:\.\d+)?)\s*(g|ml)(?![a-z])/i); // “1 碗米饭 200g”按克算
    if (more) { item.grams = +more[1]; s = s.replace(more[0], ' '); }
  } else {
    // 句尾没单位的数：五十以上当热量，小的当个数
    const tail = s.match(/^(.*?[^\d.\s])\s*[:：]?\s*(\d{1,4})$/) || s.match(/^()(\d{2,4})$/);
    if (tail && kcal == null) { if (+tail[2] >= 50) kcal = +tail[2]; else item.qty = +tail[2]; s = tail[1]; }
  }
  if (/小份|小碗|小杯|少量|几口|一点|小半/.test(s)) item.size = 0; else if (/大份|大碗|大杯|特大|超大|很多/.test(s)) item.size = 2;
  const name = s.replace(/小份|小碗|小杯|少量|几口|小半|大份|大碗|大杯|特大|超大|很多|一些|若干|适量|些|正常|照常|随便/g, ' ').replace(/^(?:我|还有|另外)+/, '').replace(/^[\s的了是有我:：，,、。.+\-×=]+|[\s的了:：，,、。.+\-×=]+$/g, '').replace(/\s+/g, ' ').replace(/\uE001/g, '吃');
  // “喝了瓶可乐”：省掉“一”的量词不是菜名
  const plain = name.replace(/^(?:瓶|碗|杯|份|盘|罐|听|个|块|包(?![菜子心])|袋|根|片|串|顿)(?=.{2})/, '');
  return { ...item, name: plain !== name && !findFood(name) && isFood(plain) ? plain : name, kcal, wide };
}
function splitItems(s) {
  const out = [];
  // “跑完喝了豆浆吃了包子”：吃、喝前面的不是菜名
  const [before, ...rest] = s.split(/(?:吃|喝|干|炫|整|点|啃|嗦)(?:了|的是|掉)/);
  if (rest.length && !isFood(foodItem(before).name)) s = rest.join('、'); else if (rest.length) s = [before, ...rest].join('、');
  for (const part of s.split(/\s*(?:[、&;；]|[+＋](?!\s*\d+(?:\.\d+)?\s*千卡)|以及|还有|外加|加上|搭配|配上|再加|加(?![餐多糖冰热奶州])|和(?![牛风]))\s*/)) {
    // “2个鸡蛋1杯牛奶”没有标点也要拆开
    const re = new RegExp(`\\d+(?:\\.\\d+)?\\s*(?:${QTY})(?![a-z])`, 'gi'), hits = [...part.matchAll(re)];
    if (hits.length < 2 || hits.every((h) => /g|ml/i.test(h[0])) && hits.length < 2) { out.push(part); continue; }
    const front = !part.slice(0, hits[0].index).replace(/[吃喝了约\s:：]/g, '');
    let from = 0;
    for (const [i, h] of hits.entries()) {
      const cut = front ? h.index : h.index + h[0].length;
      const next = part.slice(cut), glued = /^\s*(?:约?\s*\d+(?:\.\d+)?\s*(?:g|ml|千卡)|$)/i.test(next);
      if (front ? i && !/^\s*$/.test(part.slice(from, cut).replace(re, '')) : !glued && i < hits.length - 1) { out.push(part.slice(from, cut)); from = cut; }
    }
    out.push(part.slice(from));
  }
  return out.flatMap((x) => { const w = x.trim().split(/\s+/); return w.length > 1 && w.every((y) => !/\d/.test(y) && isFood(y)) ? w : [x.trim()]; }).filter(Boolean);
}

// ---------- 主流程 ----------
const BASE = { lifts: [], sports: [], foods: [], kg: null };
export function fromChat(str, { today = ymd(new Date()), day = today, now = null, known: k, month = null } = {}) {
  const known = { ...BASE, ...k }, recs = [], miss = [], asks = [], fats = [], sleeps = new Map(), totals = new Map();
  const sports = [...known.sports, ...SPORTS].sort((a, b) => b.name.length - a.name.length);
  let d = day, dated = false, meal = null, move = null, section = '', mute = false, head = null, line = '', rounds = 1, nextT = null, last = null, night0 = null, ref = day, headed = false, ym = month || day.slice(0, 7);
  const lost = (text, why) => { const t = text.trim(); if (t && !miss.some((x) => x.text === t)) miss.push({ text: t.slice(0, 80), why, d }); };
  const add = (r, extra) => { if (recs.length >= 20000) throw new Error('内容太多了，分几次贴'); if (!validRecord(r)) return false; recs.push({ ...r, ...extra }); return true; };

  // ----- 一顿饭收尾：只有总数就记一笔，逐样有数就逐样记 -----
  const closeMeal = () => {
    const x = meal; meal = null;
    if (!x || !x.items.length && x.total == null) return;
    const t = x.t || MEAL_AT[x.label] || (x.d === today && now) || '19:00', at = { d: localDay(x.d, x.t), k: 'food', t, ...(!x.t && { timeUnknown: true }) }, extra = !x.t && !x.label ? { loose: true } : {};
    const label = (it) => it.name + (it.qty !== 1 && it.kcal == null ? `×${it.qty}` : '');
    if (x.total != null) { add({ ...at, name: x.items.map((it) => it.name).join('、') || x.label || '一餐', kcal: x.total }, extra); return; }
    for (const it of x.items) {
      if (it.kcal != null) { add({ ...at, name: it.name || x.label || '一餐', kcal: it.kcal }, extra); continue; }
      const est = it.wide ? null : guessKcal(it, known.foods);
      if (est != null) { if (est > 0) add({ ...at, name: label(it), kcal: est }, { ...extra, est: true }); } else asks.push({ ...at, name: label(it).slice(0, 30), ...extra });
    }
  };
  // 只说了“早上”“下午”，给个大概的先后，时刻仍算没写
  const about = (s) => (/早|晨/.test(s) ? '07:30' : /上午/.test(s) ? '10:00' : /中午/.test(s) ? '12:30' : /下午/.test(s) ? '16:00' : null);
  const flushMove = () => { if (move && !move.used && move.said) lost(move.said, '没写次数、时间或距离'); move = null; };

  const addSets = (g, t, text, near) => {
    if (rounds > 1 && g.sets.length === 1) g.sets.push(...Array.from({ length: rounds - 1 }, () => ({ ...g.sets[0] })));
    const { sets, why } = shape(g, known);
    let bad = why;
    for (const x of sets) if (!add({ d: localDay(d, t), k: 'set', t: t || near || '18:30', ...(!t && { timeUnknown: true }), ...x })) bad = '数字不对';
    if (bad) lost(text, bad);
    return g.sets.length > 0;
  };

  const doCardio = (s, t, raw) => {
    const own = sports.find((x) => s.includes(x.name)), play = PLAYS.find(([re]) => re.test(s));
    const span = s.match(/(\d{1,2}):(\d\d)\s*-\s*(\d{1,2}):(\d\d)/);
    let min = hoursOf(s), start = t;
    min = min == null ? null : min * 60;
    if (span) { start = clockOf(span[1], span[2]); const w = ((+span[3] * 60 + +span[4] - span[1] * 60 - span[2]) % 1440 + 1440) % 1440; min ??= w; }
    const long = s.match(/(\d{1,2}):(\d\d):(\d\d)/), km = s.match(new RegExp(`${N}\\s*公里`));
    if (long) min = +long[1] * 60 + +long[2] + +long[3] / 60;
    else if (min == null && km) { const x = s.match(/(?:用时|时长|公里)\D{0,4}(\d{1,3}):(\d\d)/); if (x) { min = +x[1] + +x[2] / 60; start = null; } }
    const rounds = [...s.matchAll(/第\s*\d+\s*[场节轮]\D{0,6}?(\d+(?:\.\d+)?)\s*(分钟|小时)/g)].map((m) => m[1] * (m[2] === '小时' ? 60 : 1));
    let name = own && !(play && play[1] !== own.name && own.name.length < 3) ? own.name : play?.[1];
    if (!name && (section === 'train' || /运动|有氧|训练|练了|打了|上了|课/.test(s)) && min) {
      name = s.replace(TIME, ' ').replace(new RegExp(`约?\\s*${N}\\s*(?:小时|分钟|分|公里|千卡|min|h)`, 'gi'), ' ').replace(/运动|有氧|消耗|燃烧|用时|时长|上了|打了|练了|做了|课$|[:：，,、\s]|\d+节/g, '').replace(EDGE_L, '').replace(EDGE_R, '');
      if (!/^[一-龥A-Za-z]{2,10}$/.test(name)) name = /训练|练了/.test(s) ? '力量训练' : '其他运动';
    }
    // “滑板 40 分钟”：没听说过的项目，写法干净就照记，由用户在预览里定
    if (!name && min) { const x = s.replace(new RegExp(DAYTIME, 'g'), '').replace(/[:：\s]/g, '').replace(/^(?:又|再|去|就|先|还|然后|打了?|玩了?|练了?|做了|上了|踩了?)+/, '').match(/^([一-龥A-Za-z]{2,6})\d+(?:\.\d+)?(?:小时|分钟|分)$/); if (x && !DAILY.test(x[1])) name = x[1]; }
    if (!name) return false;
    let est = false;
    if (min == null && km && PACE[name]) { min = km[1] * PACE[name]; est = true; }
    if (min == null) return false;
    const e = [...s.matchAll(kcalAll)][0], met = own?.name === name ? own.met : name === '力量训练' ? 5 : SPORTS.find((x) => x.name === name)?.met;
    if (rounds.length > 1) { // 一天两场分开记，时间前后错开，免得被当成同一场
      let at = 19 * 60;
      for (const m of rounds) { add({ ...workout(d, null, name, m, undefined, met), t: `${pad(Math.floor(at / 60) % 24)}:${pad(at % 60)}` }); at = Math.min(at + Math.ceil(m), 23 * 60 + 58) + 1; }
      return true;
    }
    const ok = add({ ...workout(localDay(d, start), start, name, Math.max(1, min), e ? kcalOf(e) ?? undefined : undefined, met), ...(!start && about(s) && { t: about(s) }), ...(km ? { km: +km[1] } : {}) }, est ? { est: true } : {});
    if (ok) last = { r: recs.at(-1), line }; else lost(raw, '时长不对');
    return true;
  };

  // 兜底：带数字的一句，既没变成记录又没说原因，就原样退回来给人看
  const mark = () => JSON.stringify([recs.length, miss.length, asks.length, totals.size, [...sleeps.values()], meal, move, d]);
  let quiet = false;
  const doClause = (raw) => {
    const was = mark(); quiet = false;
    readClause(raw);
    if (!quiet && /\d/.test(raw) && was === mark()) lost(raw, '没看懂');
  };
  const readClause = (raw0) => {
    const raw = raw0.trim();
    let s = raw;
    if (!s || /^第\s*\d+\s*组\s*[:：]?$/.test(s)) { quiet = true; return; }
    if (PLAN.test(s) && !/按计划/.test(s)) { closeMeal(); lost(s, '像计划或建议，没记'); return; }
    // ----- 日期 -----
    let once = null; // “昨晚”只管这一句
    const abs = s.match(/(\d{4})\s*[-/.年]\s*\d{1,2}\s*[-/.月]\s*\d{1,2}\s*日?|\d{1,2}\s*月\s*\d{1,2}\s*[日号]?|^\d{1,2}[-/]\d{1,2}(?=$|\s|[:：周星])(?!\s*(?:次|个|组|kg|\/))|^\d{1,2}\.\d{1,2}(?=\s*(?:$|[周星:：]|[一-龥]))(?!\s*(?:公里|小时|斤|个|千卡|米|分))/);
    const setDate = (x) => { if (x > today) return; if (x !== d) { closeMeal(); flushMove(); } d = x; dated = true; ym = x.slice(0, 7); };
    // 日期单独占一行，下面写的“今天”“昨晚”就都是相对那天说的
    const anchor = (x, rest) => { if (x <= today && (headed || !rest.replace(/(?:周|星期)[一二三四五六日天]|[（()）\s:：，·\-]/g, ''))) ref = x; };
    // “18 日”只写了哪一天：年月跟着前面的标题或文件名走
    const nth = !abs && s.match(/^(\d{1,2})\s*[日号](?=\s*(?:$|[（(:：周星，]))/);
    if (nth && +nth[1] >= 1 && +nth[1] <= 31) { let x = `${ym}-${pad(+nth[1])}`; if (x > today && !month) x = `${addDays(`${ym}-01`, -1).slice(0, 7)}-${pad(+nth[1])}`; if (parseDate(x, today)) { setDate(x); s = s.replace(nth[0], ' '); anchor(x, s); } }
    if (abs) { const x = parseDate(abs[0].replace(/号/, '日').replace(/\s/g, ''), today); if (x) { setDate(x); s = s.replace(abs[0], ' '); anchor(x, s); } }
    s = s.replace(/^[\s:：]*(?:日期|记录日)\s*[:：]?/, ' ').replace(/^\s*(?:周|星期)[一二三四五六日天]\s*(?=$|[\s:：])/, (m) => (abs || nth ? ' ' : m));
    const wk = !abs && !nth && s.match(/(上|这|本)?(?:周|星期|礼拜)([一二三四五六日天])/);
    if (wk) { const i = '一二三四五六日天'.indexOf(wk[2]), n = i > 6 ? 6 : i; let x = addDays(mondayOf(day), n); if (wk[1] === '上') x = addDays(x, -7); else if (x > day) x = addDays(x, -7); setDate(x); s = s.replace(wk[0], ' '); }
    if (/昨晚|昨夜|昨天夜里|昨天半夜/.test(s)) once = addDays(ref, -1);
    else if (/前晚/.test(s)) once = addDays(ref, -2);
    else {
      const rel = s.match(/大前天|前天|前日|昨天|昨日|今天|今日|今早|今晨|今晚/);
      if (rel) { if (!abs) setDate(addDays(ref, { 大: -3, 前: -2, 昨: -1, 今: 0 }[rel[0][0]])); s = s.replace(/大前天|前天|前日|昨天|昨日|今天|今日/g, ' '); }
    }
    s = s.replace(/\s+/g, ' ').trim().replace(/^([早中午晚])\s*[:：\s]\s*(?=.)/, (_, x) => ({ 早: '早餐 ', 中: '午餐 ', 午: '午餐 ', 晚: '晚餐 ' })[x]);
    if (!s.replace(/[:：\s\-·]|记录|总结|打卡|汇总/g, '')) { quiet = true; return; }

    const base = d, clock = [...s.matchAll(TIME)].map((m) => clockOf(m[1], m[2])).filter(Boolean);

    // ----- 体重 -----
    let m = s.match(new RegExp(`(?:体重|晨重|空腹重?|上秤|称重|称了|秤上|\\bweight\\b)[^\\d]{0,8}(\\d{2,3}(?:\\.\\d+)?)(?!\\d|:|\\s*(?:次|个|组|千卡))\\s*(kg|斤|磅|lbs?)?(?:\\s*-\\s*(\\d{2,3}(?:\\.\\d+)?)\\s*(?:kg|斤)?)?`, 'i')) || !move && s.match(/^(\d{2,3}(?:\.\d+)?)\s*(kg|斤)$/i);
    if (m) {
      const n = +(m[3] || m[1]), half = /斤/.test(m[2] || '') || !m[2] && (known.kg ? Math.abs(n / 2 - known.kg) < Math.abs(n - known.kg) : n >= 130);
      const t = s.match(/(\d{1,2}):(\d\d)/) ? clock[0] : null;
      if (!add({ d: once || localDay(base, t), k: 'weight', t: t || '07:30', ...(!t && { timeUnknown: true }), kg: half ? n / 2 : /磅|lb/i.test(m[2] || '') ? n * 0.45359237 : n })) lost(raw, '体重数字不对');
      const rest = s.replace(m[0], ' ').replace(TIME, ' ').replace(/晨起|早上|空腹|起床后?|今早|[:：\s，]/g, '');
      if (/\d/.test(rest)) doClause(rest);
      return;
    }
    // ----- 睡眠 -----
    const open = night0 && sleeps.get(night0), wakeOnly = (!meal || open?.line === line) && open && !open.up && clock.length === 1 && /起|醒/.test(s);
    const more = section === 'sleep' && (hoursOf(s) != null || clock.length > 1) && /时长|共|总|^约?\s*\d/.test(s);
    if (/睡|入眠|起床|醒来|醒了|早起|sleep/i.test(s) && !(/睡前|睡后/.test(s) && EAT.test(s)) || wakeOnly || more) {
      if (/午睡|午觉|小睡|补觉|打盹|眯了/.test(s)) { lost(raw, '每天只记一段夜里的睡眠，小睡没记'); return; }
      if (INFO.test(s) && !/实睡|睡了|睡眠\s*[:：]?\s*\d/.test(s)) { quiet = true; return; }
      const night = wakeOnly ? night0 : /昨晚|昨夜/.test(s) ? ref : once ? addDays(once, 1) : base, z = sleeps.get(night) || {}, before = JSON.stringify(z);
      const h = hoursOf(s.replace(/(?:深睡|浅睡|REM|清醒)[^，,、]*/gi, ' '));
      if (clock.length > 1) [z.bed, z.up] = clock; else if (clock.length) { if (/起|醒/.test(s) && !/睡(?!醒)|入眠|躺|上床/.test(s.slice(0, s.indexOf(':')).replace(/睡醒|睡到/g, ''))) z.up ??= clock[0]; else if (/睡到/.test(s)) z.up ??= clock[0]; else z.bed ??= clock[0]; }
      if (h != null && h >= 1) z.h ??= h;
      z.text = z.text ? `${z.text}，${raw}` : raw; z.line = line;
      if (before === JSON.stringify({ ...z, text: JSON.parse(before).text, line: JSON.parse(before).line })) { if (/\d/.test(s) && !(z.bed && z.up || z.h)) lost(raw, '没读出睡了多久'); return; }
      sleeps.set(night, z); night0 = night;
      return;
    }
    if (REFUSE.test(s) && !/\d\s*(?:千卡|组|分钟|kg)/.test(s)) { if (/早|午|中|晚/.test(s)) closeMeal(); quiet = true; return; }
    if (INFO.test(s)) { if (!/千卡|kg|小时/.test(s.replace(INFO, '')) || !EAT.test(s)) { quiet = true; return; } }

    if (clock.length === 1 && !s.replace(TIME, '').replace(new RegExp(DAYTIME, 'g'), '').replace(/[:：\s]/g, '')) { nextT = clock[0]; return; }
    const dayWas = d; if (once) d = once;
    const done = () => { d = dayWas; };
    const t = clock[0] || nextT; nextT = null;
    const mealWord = s.match(MEAL_WORDS), eats = EAT.test(s), hasKcal = /千卡/.test(s);

    // ----- 全天合计 -----
    const all = [...s.matchAll(kcalAll)];
    if (all.length && !mealWord && (/^\W*(?:daily |grand )?total\b/i.test(s) || /^(?:总计|合计|总热量|总摄入|摄入|热量|饮食|全天|当日|当天|日总)/.test(s.replace(/^[^一-龥]+/, '')) || /(?:今天|今日|全天|一天|一整天).{0,8}(?:共|总)/.test(raw) || /今天|今日|昨天|昨日|前天|全天|一天/.test(raw) && all.length === 1 && kcalOf(all[0]) >= 1000 && !s.replace(kcalAll, '').replace(/我|吃了?|喝了?|一共|总共|约|[\s:：]/g, '')) && !/消耗|运动/.test(s)) {
      const v = kcalOf(all.at(-1));
      if (v != null && !totals.has(d)) totals.set(d, { d, k: 'food', t: '19:00', timeUnknown: true, name: '当天合计', kcal: v });
      closeMeal(); done(); return;
    }

    if (hasKcal && /消耗|燃烧|烧了|burn/i.test(s) && !eats && !mealWord && hoursOf(s) == null) {
      const v = kcalOf(all[0]);
      if (last?.line === line && last.r.kcal == null && v != null) last.r.kcal = v; else lost(raw, '不知道是哪项运动的消耗');
      quiet = true; done(); return;
    }
    // ----- 按时间记的运动 -----
    const setty = /\d\s*(?:组|趟|轮)|×/.test(s) || /\d\s*kg/.test(s);
    const sporty = sports.some((x) => s.includes(x.name)) || PLAYS.some(([re]) => re.test(s)) || /运动|有氧|练了?|课|打了|玩了/.test(s) || /^[一-龥A-Za-z]{2,6}\s*[:：]?\s*\d[\d.]*\s*(?:小时|分钟|分)$/.test(s) && !findMove(s.replace(/[\d:：\s].*$/, ''))?.old && !findLift(known.lifts, s.replace(/[\d:：\s].*$/, ''));
    if (!setty && sporty && !(mealWord && hasKcal) && doCardio(s, t, raw)) { closeMeal(); flushMove(); done(); return; }

    // ----- 按组记的动作 -----
    const strong = s.replace(/^(?:力量|训练|动作|运动|力量训练)\s*[:：]\s*/, '');
    const parsed = parseSets(strong.replace(TIME, ' '), known);
    const lead = parsed.name, isMove = lead && (findLift(known.lifts, lead) || findMove(lead) || MOVE_WORD.test(lead));
    const foody = mealWord || eats || hasKcal || lead && !isMove && isFood(lead);
    if (!foody || isMove && setty) {
      if (parsed.toks.length && (isMove || move) && /\d\s*-\s*\d+\s*(?:次|个|下|秒|组)/.test(s)) { if (isMove) { flushMove(); move = { name: lead, used: true }; } lost(raw, '次数写的是范围，像计划'); done(); return; }
      if (!parsed.toks.length) {
        if (isMove && lead.length <= 14) { closeMeal(); flushMove(); move = { name: lead, said: raw, used: false }; done(); return; }
      } else if (lead ? isMove || setty || section === 'train' && !isFood(lead) : move) {
        closeMeal();
        let ok = false;
        for (const g of parsed.groups) {
          const name = g.name || move?.name;
          if (!name || !/[一-龥A-Za-z]{2}/.test(name)) continue;
          // “卧推 60kg×8，70kg×6”：后半句没写名字，接着算同一个动作；只写了次数的沿用前面的重量
          if (!g.name && move?.kg != null && !move.open) for (const x of g.sets) x.kg ??= move.kg;
          if (g.name && g.name !== move?.name) { flushMove(); move = { name, said: raw, used: false, side: g.side }; }
          // “深蹲 100kg，5 组，每组 5 次”：分几句才说全，先攒着
          if (move.open) g.sets = setsOf([...move.open, ...g.toks], styleOf(name, known)); else if (!g.name) g.sets = setsOf(g.toks, styleOf(name, known));
          const count = g.toks.length === 1 && g.toks[0].u === 'set' ? g.toks[0].v[0] : 0;
          if (!g.sets.length && count && move.last) { g.sets = Array.from({ length: count - 1 }, () => ({ ...move.last })); move.last = null; if (count === 1) { ok = true; continue; } }
          if (!g.sets.length) { move.open = [...(move.open || []), ...g.toks]; ok = true; continue; }
          const kind = (findLift(known.lifts, name) || findMove(name))?.by;
          for (const x of g.sets) if (x.bare && kind) x.u = kind === 'reps' ? 'rep' : kind;
          move.open = null; move.last = g.sets.length === 1 ? { ...g.sets[0] } : null;
          if (addSets({ ...g, name, side: g.side || move.side }, t, raw, about(s))) { ok = true; move.used = true; const last = g.sets.at(-1); if (last.kg != null) move.kg = last.kg; }
        }
        if (ok) { done(); return; }
      }
    }

    // ----- 饮食 -----
    const label = MEAL.find(([re]) => re.test(s))?.[1] || null;
    let body = s.replace(TIME, ' ').replace(MEAL_WORDS, ' ').replace(/早上|早晨|清晨|今早|今晨|上午|中午|下午|傍晚|晚上|今晚|昨晚|昨夜|半夜|夜里|凌晨|睡前|练后|训练后|运动后|赛后/g, ' ').replace(/^\s*[:：]/, ' ');
    if (label && (mealWord || eats || hasKcal || splitItems(body).some((x) => isFood(foodItem(x).name)))) {
      if (!meal || meal.label !== label || meal.d !== d || t && meal.t && t !== meal.t || line !== meal.line && mealWord) { closeMeal(); flushMove(); meal = { d, label, t, items: [], total: null, line }; } else meal.t ??= t;
    }
    const sum = /共|合计|总计|加起来|小计|总热量/.test(body);
    const items = splitItems(body).map(foodItem).filter((x) => x.name || x.kcal != null);
    if (!items.length) { if (mealWord && !/\d/.test(s)) { /* “早餐：”单独一行，东西在后面 */ } else if (/\d/.test(s)) lost(raw, '没看懂'); done(); return; }
    const sure = mealWord || eats || hasKcal || section === 'food';
    const good = items.filter((x) => x.kcal != null || ZERO.test(x.name) || isFood(x.name) && (sure || meal || x.unit || x.grams || matchFood(x.name)?.name === x.name) && !CHATTER.test(x.name) || (sure || meal) && (x.unit || x.grams) || sure && x.name.length <= 14 && !CHATTER.test(x.name));
    if (!good.length) { if (/\d/.test(s) || isMove) lost(raw, isMove ? '没写次数、时间或距离' : '没看懂'); done(); return; }
    for (const x of items) if (!good.includes(x) && x.name) lost(x.name, '没看懂');
    if (!meal || meal.d !== d) { closeMeal(); flushMove(); meal = { d, label: null, t, items: [], total: null, line }; }
    const priced = good.filter((x) => x.kcal != null), end = good.at(-1);
    const list = good.filter((x) => !ZERO.test(x.name) || x.kcal > 0);
    // 一串东西只在最后写了一个数，这个数是整顿的
    const bareTotal = priced.length === 1 && end === priced[0] && (!end.name || sum || good.length > 1);
    const rough = !bareTotal && priced.length === 1 && good.length === 1 && meal.items.length && meal.items.every((x) => x.kcal == null) && meal.line === line
      && (end.kcal >= 300 && meal.items.some((x) => guessKcal(x, known.foods) == null) || end.kcal > 1.3 * (guessKcal({ ...end, size: 2 }, known.foods) ?? Infinity));
    if ((bareTotal || rough) && meal.total == null) {
      const had = meal.items.filter((x) => x.kcal != null);
      if (!end.name && !sum && meal.items.length === 1 && good.length === 1 && !had.length) meal.items[0].kcal = end.kcal; // “牛肉面，620 千卡”
      else if (had.length && !sum && !end.name) { meal.items.push({ ...end, name: meal.label || '一餐' }); } else { meal.total = end.kcal; meal.items.push(...list.map((x) => (x === end ? { ...x, kcal: null } : x)).filter((x) => x.name)); }
    } else meal.items.push(...list);
    done();
  };

  // ----- 表格的一行：把列名里的单位补给数字，当成一句话读 -----
  const doRow = (row) => {
    if (!row.some((c) => /\d/.test(c)) || !row.slice(1).some((c) => /\d/.test(c)) && row.every((c) => c.length < 12 && /项目|餐|食物|内容|热量|动作|重量|组|次|时|类型|数值|备注|名称|日期|运动/.test(c))) { if (row.length > 1 && !row.some((c) => /\d/.test(c))) { head = row; return ''; } }
    const unit = (h) => (/热量|千卡|摄入/.test(h) ? '千卡' : /重量|负重|kg/.test(h) ? 'kg' : /组数|^组$/.test(h) ? '组' : /次数|^次$/.test(h) ? '次' : /秒/.test(h) ? '秒' : /时长|分钟/.test(h) ? '分钟' : /距离/.test(h) ? '米' : '');
    return row.map((c, i) => {
      const h = head?.[i] || '';
      if (/^-*$/.test(c) || /备注|说明|评价|目标|计划|建议|差|蛋白|碳水|脂肪|状态|心率/.test(h)) return '';
      return /^约?\s*\d+(?:\.\d+)?(?:\s*[-/]\s*\d+)?$/.test(c) ? c + unit(h) : c;
    }).filter(Boolean).join(' ');
  };

  const anchors = new RegExp(`([^，,。；;\\n])\\s*(?=(?:早餐|早饭|午餐|午饭|中饭|晚餐|晚饭|夜宵|宵夜|加餐|下午茶|体重|晨重|睡眠|昨晚睡|今早\\d|今晚|昨晚)(?:[:：\\s\\d吃喝约了是]|[一-龥]))`, 'g');
  const names = [...new Set([...known.lifts.map((l) => l.name), ...moveNames(), ...sports.map((x) => x.name)])].filter((x) => x.length > 1).sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const moves = new RegExp(`((?:\\d|次|个|组|kg|分钟|秒|米|千卡|公里)[）)]?)\\s*(?:然后|接着|之后|和|再)?\\s*(?=(?:${names})(?:\\s*[:：]?\\s*(?:\\d|第|每|左右|自重|辅助|\\+)|做了|了\\d))`, 'gi');
  // 日记里的闲话：心情、天气、工作这些段落不找记录，除非里面写了热量或组数
  const ASIDE = /^(?:今日|今天)?(?:感受|感想|心情|情绪|反思|复盘|状态|日程|工作|学习|天气|心得|随笔|笔记|杂记|备注|感恩|阅读|灵感|花销|开销|支出|账单|消费)(?:记录|小记)?$/, REAL = /千卡|kg|\d\s*组|×/;
  let loopHead = false, aside = false, from = 0, pace = null;
  // 一行里只有一个动作时，这行写的速度、坡度才分得清是谁的
  const pin = () => { const l = pace ? recs.slice(from).filter((r) => r.sec || r.m) : []; if (new Set(l.map((r) => r.liftName)).size === 1) l.forEach((r, i) => Object.assign(r, pace(i, l.length))); from = recs.length; pace = null; };
  for (const src of str.replace(/^\ufeff/, '').split(/\r?\n/)) {
    pin(); pace = paceOf(src);
    let s = tidy(plainHead(plainSets(src)));
    if (!s || /^[-|:=\s*]+$/.test(s) || /^```/.test(src.trim())) { if (!s) head = null; continue; }
    line = s;
    const isHead = headed = /^#{1,6}\s/.test(src.trim()) || /^\s*(?:\*\*|【|\[)[^*】\]]+(?:\*\*|】|\])\s*[:：]?\s*$/.test(src) || /[:：]$/.test(s) && !/\d/.test(s);
    s = s.replace(/^#{1,6}\s*|^>\s*/, '').replace(/^(?:[-•·*+]\s+|\d{1,2}[.、)]\s*(?!\d)|\[[ x]\]\s*)+/i, '').replace(/[【】\[\]]/g, ' ').trim();
    if (src.includes('|') || src.includes('\t')) { s = doRow(tidy(plainSets(src)).replace(/^\||\|$/g, '').split(src.includes('|') ? '|' : '\t').map((c) => c.trim())); if (!s) continue; if (/^(?:小计|截至|累计|还差|还剩|目标|计划|消耗|状态)/.test(s)) continue; }
    if (isHead) aside = ASIDE.test(s.replace(/[:：\s]/g, ''));
    const tag = !isHead && s.match(/^([一-龥]{2,6})\s*[:：]/)?.[1];
    if ((aside || tag && ASIDE.test(tag)) && !REAL.test(s)) { if (/^\d{4}[-/.年]\d|^\d{1,2}月\d/.test(s)) aside = false; else continue; }
    if (tag && ASIDE.test(tag)) section = '';
    if (isHead) {
      const plain = s.replace(/[:：\s]/g, '');
      mute = /计划|明日|明天|下次|目标|建议|提醒|待办|分析|点评|课表/.test(plain) && !/完成/.test(plain);
      const was = section;
      section = /饮食|吃|摄入|食谱|营养/.test(plain) ? 'food' : /训练|运动|力量|有氧|健身|功能/.test(plain) ? 'train' : /睡/.test(plain) ? 'sleep' : MEAL_WORDS.test(plain) ? was || 'food' : '';
      MEAL_WORDS.lastIndex = 0;
      if (mute) { closeMeal(); flushMove(); continue; }
      if (/^(?:今日|今天)?(?:饮食|训练|运动|力量训?练?|有氧|睡眠|体重|健康|功能性训练|热身|正式组|记录|总结|数据)+(?:记录|情况|部分|数据)?$/.test(plain)) { closeMeal(); flushMove(); continue; }
    } else if (/^(?:饮食|摄入)\s*[:：]/.test(s)) section = 'food'; else if (/^(?:训练|力量|运动|有氧)\s*[:：]/.test(s)) section = 'train';
    if (mute) { if (/\d{4}[-/年]\d|\d月\d/.test(s)) mute = false; else { lost(s, '像计划或建议，没记'); continue; } }
    const ymOnly = s.match(/^\D*(\d{4})\s*[-年/.]\s*(\d{1,2})\s*月?\s*(?:[^\d\s:：].*)?$/);
    const mOnly = isHead && s.match(/^(\d{1,2})\s*月(?:份)?\D*$/);
    if (mOnly && +mOnly[1] >= 1 && +mOnly[1] <= 12) { const y = month || ym, x = `${y.slice(0, 4)}-${pad(+mOnly[1])}`; ym = x > today.slice(0, 7) ? `${+y.slice(0, 4) - 1}-${pad(+mOnly[1])}` : x; continue; }
    if (isHead && ymOnly && +ymOnly[2] >= 1 && +ymOnly[2] <= 12 && !/\d/.test(s.slice(s.indexOf(ymOnly[2], 4) + ymOnly[2].length))) { ym = `${ymOnly[1]}-${pad(+ymOnly[2])}`; continue; }
    if (/^(?:建议|计划|目标|明日|明天|提醒|下次|待办)/.test(s)) { closeMeal(); flushMove(); lost(s, '像计划或建议，没记'); continue; }
    if (/^吃[的了]?\s*[:：]/.test(s)) section = 'food'; else if (/^练[的了]?\s*[:：]/.test(s)) section = 'train';
    s = s.replace(/^(?:饮食|力量训练|功能性训练|训练内容|动作|[吃练][的了]?)\s*[:：]\s*/, '');
    const bf = fatIn(s), n0 = recs.length;
    for (const re of NOISE) s = s.replace(re, ' ');
    const loop = s.match(/^[^:：\d]{0,10}(\d{1,2})\s*(?:轮|圈|循环)\s*[:：]/);
    if (loop && !findMove(s.slice(0, s.indexOf(loop[1])).trim())) { rounds = +loop[1]; s = s.slice(loop[0].length); if (!s.trim()) continue; } else if (rounds > 1 && !loopHead) rounds = 1;
    loopHead = !!loop && !s.trim();
    s = s.replace(anchors, '$1，').replace(moves, (m, x, at, all) => (/\d{1,2}:\d\d$/.test(all.slice(0, at) + x) ? m : `${x}，`)).replace(/(?:，|^)\s*(?:然后|接着|之后|另外|还有|后来)\s*/g, '，');
    for (const sentence of s.split(/[。；;！!？?]+/)) for (const c of sentence.split(/，|,(?!\d)|,(?=\d+\s*(?:kg|个|碗|杯|组))/)) doClause(c);
    if (bf) fats.push({ d, bf, line, own: recs.slice(n0).find((r) => r.k === 'weight') });
    if (!meal?.label) closeMeal();
  }
  pin(); closeMeal(); flushMove();
  // 体脂率记在当天那次体重上
  for (const x of fats) { const r = x.own || recs.find((y) => y.k === 'weight' && y.d === x.d); if (r) r.fat ??= x.bf; else lost(x.line, '体脂率要和当天的体重一起写'); }

  for (const [date, z] of sleeps) {
    let { bed, up, h } = z;
    // “11 点半睡”没说晚上，按晚上算
    if (bed && +bed.slice(0, 2) >= 8 && +bed.slice(0, 2) < 12 && (!up || up <= '13:00')) bed = `${+bed.slice(0, 2) + 12}${bed.slice(2)}`;
    if (bed && bed.startsWith('12') && (!up || up < '12:00')) bed = `00${bed.slice(2)}`;
    if (bed && !up && h) { const m = Math.round(+bed.slice(0, 2) * 60 + +bed.slice(3) + h * 60) % 1440; up = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
    if (!(bed && up) && !h) { lost(z.text, bed ? '只有入睡时间，不知道几点起' : '只有起床时间，不知道睡了多久'); continue; }
    if (!add(sleepRecord(date, bed, up, h))) lost(z.text, '睡眠时长不对');
  }
  // 每餐的热量全是估的，又写了全天合计：信合计
  for (const [date, r] of totals) {
    const mine = recs.filter((x) => x.k === 'food' && x.d === date);
    if (mine.length && mine.some((x) => !x.est)) {
      const open = asks.filter((x) => x.d === date), rest = r.kcal - mine.reduce((a, x) => a + x.kcal, 0);
      if (open.length === 1 && rest >= 50 && rest <= 2500 && mine.every((x) => !x.est)) { asks.splice(asks.indexOf(open[0]), 1); recs.push({ ...open[0], kcal: rest, est: true }); }
      continue;
    }
    for (const x of mine) recs.splice(recs.indexOf(x), 1);
    for (let i = asks.length - 1; i >= 0; i--) if (asks[i].d === date) asks.splice(i, 1);
    recs.push(r);
  }
  return { recs, bad: [], miss, asks, dated };
}
// 发给其他 AI 的格式说明。例子里的每一行都要能被上面的规则读懂，测试会检查
export const FORMAT = `2026-12-20
体重 70.5kg，体脂 18%
睡眠 23:40-07:10
早餐 08:20 包子和豆浆 420千卡
晚餐 19:00 牛肉面 620千卡
训练 深蹲 100kg 5次 5组
训练 农夫行走 24kg 40米 4组
训练 平板支撑 60秒 3组
训练 上坡冲刺 20秒 5组 10km/h 坡度6% 间歇40秒
训练 死虫 每侧10次 3组
运动 跑步 30分钟 5公里 320千卡`;
export const ASK_AI = `把我跟你说过的饮食、睡眠、体重和训练，整理成下面这种格式发给我。每天先写一行日期，下面一行一条。只写我说过的，不要补、不要点评；热量我没说就按你的估计写。动作和运动用我自己的叫法。只回记录本身。

${FORMAT}`;
export { tidy };
