// 营养素：有哪些、单位是什么、从一段文字里怎么读、每天该吃多少。不碰页面和存储。
// 记录里蛋白质一直是 prot，其余放在 nu 里：{ carb, lip, caf… }。没写就没有这一项，不等于 0。

// [键, 名字, 单位, 一笔最多记多少, 文字里怎么叫]
const LIST = [
  ['carb', '碳水', 'g', 1500, '碳水化合物|碳水|carbohydrates?|carbs?'],
  ['lip', '脂肪', 'g', 600, '总脂肪|脂肪|fats?'],
  ['fib', '纤维', 'g', 200, '膳食纤维|纤维素?|dietary ?fiber|fiber'],
  ['sug', '糖', 'g', 1000, '添加糖|糖分?|sugars?'],
  ['na', '钠', 'mg', 30000, '钠|sodium|Na'],
  ['caf', '咖啡因', 'mg', 3000, '咖啡因|caffeine'],
  ['ca', '钙', 'mg', 10000, '钙|calcium|Ca'],
  ['fe', '铁', 'mg', 500, '铁|iron|Fe'],
  ['zn', '锌', 'mg', 500, '锌|zinc|Zn'],
  ['mg', '镁', 'mg', 5000, '镁|magnesium|Mg'],
  ['k', '钾', 'mg', 20000, '钾|potassium'],
  ['va', '维生素 A', 'μg', 30000, '(?:维生素|维他命|维|vitamin|V) ?A'],
  ['vc', '维生素 C', 'mg', 20000, '(?:维生素|维他命|维|vitamin|V) ?C'],
  ['vd', '维生素 D', 'μg', 2000, '(?:维生素|维他命|维|vitamin|V) ?D3?'],
  ['b12', '维生素 B12', 'μg', 10000, '(?:(?:维生素|维他命|维|vitamin|V) ?)?B ?12'],
];
export const NUTRIENTS = LIST.map(([key, name, unit, max, words]) => ({ key, name, unit, max, words }));
export const nutrient = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n]));
export const MACROS = ['carb', 'lip'];
export const MICROS = ['fib', 'na', 'ca', 'fe', 'zn', 'mg', 'k', 'va', 'vc', 'vd', 'b12'];
export const UNIT = { g: '克', mg: '毫克', μg: '微克' };

const tidy = (v) => (v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
// 外来数据先过这里。顺序固定，方便比较两条记录是不是一样
export function cleanNu(nu) {
  if (!nu || typeof nu !== 'object') return null;
  const o = {};
  for (const { key, max } of NUTRIENTS) { const v = nu[key], n = v == null || typeof v === 'string' && !v.trim() ? NaN : Number(v); if (n >= 0 && n <= max) o[key] = tidy(n); }
  return Object.keys(o).length ? o : null;
}
// 蛋白质和其他营养合起来：base 写了的用 base 的，没写的拿 more 的补
export const withNu = (base, more) => { const { prot, nu, ...rest } = base, p = prot ?? more?.prot, all = cleanNu({ ...more?.nu, ...nu }); return { ...rest, ...(p != null && { prot: p }), ...(all && { nu: all }) }; };
// now 比 old 多写了哪些；写了但数字不一样的不算“多写”，算改了（返回 null）
export function moreNu(old, now) {
  const a = { prot: old.prot, ...old.nu }, b = { prot: now.prot, ...now.nu }, keys = Object.keys(b).filter((k) => b[k] != null);
  return keys.some((k) => a[k] != null && a[k] !== b[k]) ? null : keys.filter((k) => a[k] == null);
}
export const nuText = (key, v) => `${v} ${UNIT[nutrient[key].unit]}`;

// ---------- 从文字里读 ----------
const NUM = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)', TO = `(?:\\s*(?:g|mg|克|毫克)?\\s*[-–—~～至]\\s*${NUM})?`, MEASURE = '(mg|毫克|[μµu]g|mcg|微克|IU|国际单位|g|克)';
const val = (s) => Number(s.replace(/,/g, ''));
const SIZE = { g: 1e6, mg: 1e3, μg: 1 };
const unitName = (s) => (!s ? '' : /^(?:mg|毫克)$/i.test(s) ? 'mg' : /^(?:[μµu]g|mcg|微克)$/i.test(s) ? 'μg' : /^(?:IU|国际单位)$/i.test(s) ? 'IU' : 'g');
function convert(key, v, unit) {
  const to = nutrient[key].unit;
  if (unit === 'IU') return key === 'vd' ? v / 40 : key === 'va' ? v * 0.3 : null;
  return !unit || unit === to ? v : v * SIZE[unit] / SIZE[to];
}
// 范围取中间值；上限超过下限 1.6 倍的不猜，和热量同一个规矩
const middle = (lo, hi) => (hi == null ? lo : hi < lo || hi > lo * 1.6 ? null : (lo + hi) / 2);
const CELL = new RegExp(`^(?:约|大约|≈|~|估算|暂估|共)*\\s*${NUM}${TO}\\s*${MEASURE}?\\s*(?:以上|左右|起|量级|\\*)*$`, 'i');
// 表格里的一格：“约 31.5 g”“约 60–66 g”“26 + 3”。单位写在列名上也认
export function amountIn(raw, key, head = '') {
  const s = String(raw ?? '').replace(/[（(].*?[）)]/g, '').trim(), unit = unitName(head.match(new RegExp(`[（(\\s]${MEASURE}[）)\\s]*$`, 'i'))?.[1]);
  let sum = 0;
  for (const part of s ? s.split(/[+＋]/) : ['']) {
    const m = part.trim().replace(/^[一-龥]{1,8}?(?=约?\s*\d)/, '').match(CELL), v = m && middle(val(m[1]), m[2] && val(m[2])), n = v == null ? null : convert(key, v, unitName(m[3]) || unit);
    if (n == null) return null;
    sum += n;
  }
  return sum <= nutrient[key].max ? tidy(sum) : null;
}
// 列名是哪一种营养：“脂肪”“碳水 (g)”“钠（mg）”
const HEADS = NUTRIENTS.map(({ key, words }) => [key, new RegExp(`^(?:摄入)?(?:${words})(?:摄入)?$`, 'i')]);
export const nutrientOf = (label) => { const s = String(label).replace(/[（(【[].*?[）)】\]]/g, '').replace(/\s*(?:mg|[μµu]g|g|毫克|微克|克)$/i, '').replace(/_/g, ' ').trim(); return HEADS.find(([, re]) => re.test(s))?.[0] || ''; };

// “营养：纤维 6 g、钠约 820 mg、咖啡因 150 mg”。只认写了“营养：”的那一句，到句号或格子末尾为止
const SAID = /(?:微量)?营养(?:素|成分)?(?:[（(][^（）()]*[）)])?\s*[:：]\s*([^。|\n]*)/g;
const ITEM = NUTRIENTS.map(({ key, words }) => [key, new RegExp(`(?:^|[^A-Za-z一-龥])(?:${words})\\s*[:：]?\\s*(?:约|大约|≈|~|共|估)*\\s*${NUM}${TO}\\s*${MEASURE}(?!\\s*(?:上限|以内|以下|目标))`, 'i')]);
export function nutritionIn(text) {
  const o = {};
  for (const [, body] of String(text ?? '').matchAll(SAID)) for (const [key, re] of ITEM) {
    const m = body.match(re), v = m && middle(val(m[1]), m[2] && val(m[2])), n = v == null ? null : convert(key, v, unitName(m[3]));
    if (n != null) o[key] = n;
  }
  return cleanNu(o);
}
export const dropNutrition = (text) => text.replace(SAID, '');
// 没写成“营养：”的，只认咖啡因：一杯写一处，几杯相加。“超 200mg 上限”是目标，不是喝了多少
const CUPS = new RegExp(`咖啡因\\s*(?:仍?无(?:官[方网])?数据?\\s*[，、,]\\s*)?[:：]?\\s*(?:约|大约|≈|~|暂估|估算|已知|已报|共|含)*\\s*${NUM}${TO}\\s*(?:mg|毫克)(?!\\s*(?:上限|以内|以下|之内|内|目标))`, 'gi');
// “（按官网中杯 80mg 换算）”“参考同库美式 …”是推算的依据，不是又一杯
const BASIS = /[（(](?:按|参考|参照|由|同)[^（）()]*[）)]|参[考照][^；;。]*/g;
export function caffeineIn(text) {
  const all = [...String(text ?? '').replace(BASIS, '').matchAll(CUPS)].map((m) => middle(val(m[1]), m[2] && val(m[2])));
  if (!all.length || all.includes(null)) return null;
  const sum = all.reduce((a, v) => a + v, 0);
  return sum <= nutrient.caf.max ? tidy(sum) : null;
}

// ---------- 每天该吃多少 ----------
const ageOf = (p, d) => Number(d.slice(0, 4)) - p.birthYear;
// 成年人每天的推荐量，用的是《中国居民膳食营养素参考摄入量》2013 版。标准原文没能打开，没逐项对过。没成年的各年龄段都不同，不比。
// 钠是别超过，其余是吃够
export function dailyNeed(p, d) {
  const age = ageOf(p, d), f = p.sex === 'f';
  return age < 18 ? null : { fib: 25, na: 2000, ca: 800, fe: f && age < 50 ? 20 : 12, zn: f ? 7.5 : 12.5, mg: 330, k: 2000, va: f ? 700 : 800, vc: 100, vd: age >= 65 ? 15 : 10, b12: 2.4 };
}
export const FAT_BAND = [0.2, 0.35], CARB_BAND = [0.35, 0.6]; // 占当天热量的比例，这个范围里拿满分
export const KCAL = { carb: 4, prot: 4, lip: 9 };
export const inBand = (x, [lo, hi]) => (x < lo ? x / lo : x > hi ? hi / x : 1);
// 咖啡因上限：成年人 400 毫克；没成年的按每公斤 3 毫克（都是欧洲食品安全局的数）。自己定了就听自己的
export const cafLimit = (p, kg, d) => p.caf || (ageOf(p, d) < 18 ? Math.min(400, Math.round(3 * kg / 5) * 5) : 400);
export const CAF_GAP = 8; // 离上床不到这么多小时还喝，就提醒
