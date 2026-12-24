import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';
import * as V from '../js/pages.js';
import * as N from '../js/nutrition.js';
import { say } from '../js/roast.js';
import { toStr } from '../js/ui.js';
import { fromNotes } from '../js/import-notes.js';
import { fromTable } from '../js/importers.js';
import { readCloud } from '../js/cloud.js';
import { parseReply } from '../js/ai.js';
import { demoState } from '../js/demo.js';

const today = '2026-02-20', known = { lifts: [], sports: [], foods: [], kg: 70 };
const day = (rows, head = '| 餐次 | 内容 | 热量 | 蛋白 | 脂肪 | 碳水 | 备注 |', d = '2026-02-10') => `# 饮食与睡眠 2026 年 2 月\n### ${d}（周二）\n${head}\n${head.replace(/[^|]+/g, '---')}\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n`;
const notes = (...a) => fromNotes(day(...a), today).recs.filter((r) => r.k === 'food');
const account = (recs = [], more = {}) => {
  const s = S.emptyState(); s.profile = { name: '测试', sex: 'm', birthYear: 1996, cm: 175, startKg: 70, targetKg: null, goal: 'recomp', activity: 1.2, startDate: '2026-02-01', ...more };
  s.recs = recs.map((r, i) => S.cleanRec({ id: 'r' + i, d: '2026-02-10', ...r })); return s;
};
const ctx = (s, date = today) => {
  const m = E.buildMarket(s, today), pos = E.position(s, m);
  return { s, m, pos, today, date, day: m.by.get(date), mask: false, demo: false, hour: 23, ui: { open: null, fold: {}, diet: { n: 14, from: '' }, buy: { name: '', size: 1, kcal: 0, t: '12:00', q: '', src: '', prot: '', nu: {} } },
    say: (k, v = {}, seed = '') => say(k, { heat: 2, bmi: 22, seed, ...v }), vars: () => ({}), kind: (d) => 'ok', lift: () => ({ name: '' }), sleepKind: () => 'good', buyLine: () => '',
    hasProt: s.recs.some((r) => r.prot != null), hasNu: s.recs.some((r) => r.nu), hasCaf: s.recs.some((r) => r.nu?.caf != null) };
};

test('月记表格里的脂肪碳水、备注里的“营养：”都读得出来，菜名不受影响', () => {
  const [a, b, c] = notes([
    ['早餐（08:10 吃完）', '牛奶燕麦 1 碗', '约 320 kcal', '约 14 g', '约 9–10 g', '45 g', '营养：纤维 6 g、钠约 820 mg、钾约 600 mg、维生素 C 约 30 mg、维生素D 2.5 μg、维生素B12 约 1.1 μg、咖啡因 0 mg'],
    ['午餐（12:20 吃完）', '黄焖鸡米饭 1 份', '700 kcal', '38.5 g', '25 g＋未知', '未知', '营养（估算）：钙约 0.12 g；铁约 3 mg；维A 60–80 μg。饭后走了 20 分钟'],
    ['晚餐（19:00 吃完）', '清蒸鱼 1 条；营养：维D 约 240 IU、锌 1.7 mg', '420 kcal', '45 g', '19 g', '26 + 3 g', ''],
  ]);
  assert.deepEqual(a.nu, { carb: 45, lip: 9.5, fib: 6, na: 820, caf: 0, k: 600, vc: 30, vd: 2.5, b12: 1.1 });
  assert.deepEqual(b.nu, { ca: 120, fe: 3, va: 70 });
  assert.deepEqual(c.nu, { carb: 29, lip: 19, zn: 1.7, vd: 6 });
  assert.match(c.name, /^清蒸鱼/); assert.doesNotMatch(c.name, /维|营养|锌/);
});

test('列名带单位的也认；单位对不上、范围太宽的不猜', () => {
  const [r] = notes([['早餐', '燕麦', '300 kcal', '10 g', '6', '1.2', '250']], '| 餐次 | 内容 | 热量 | 蛋白 | 纤维（g） | 钠（g） | 钾 (mg) |');
  assert.deepEqual(r.nu, { fib: 6, na: 1200, k: 250 });
  assert.equal(N.amountIn('5–20 g', 'lip'), null); assert.equal(N.amountIn('未知', 'lip'), null); assert.equal(N.amountIn('', 'lip'), null);
  assert.equal(N.nutritionIn('营养：钠 1000 IU'), null); assert.equal(N.nutritionIn('营养：咖啡因 200 mg 上限'), null);
});

test('正文里的咖啡因：喝了多少算，说上限、说依据的不算', () => {
  assert.equal(N.caffeineIn('大杯拿铁（咖啡因约 230mg，超过 200mg 上限了）'), 230);
  assert.equal(N.caffeineIn('咖啡因在 200mg 上限内，下午不喝咖啡了'), null);
  assert.equal(N.caffeineIn('超大杯美式咖啡因约 110mg（按官网中杯咖啡因 80mg 换算）'), 110);
  assert.equal(N.caffeineIn('咖啡因无官方数据，暂估约 130mg'), 130);
  assert.equal(N.caffeineIn('早上咖啡因 90mg，下午又一杯咖啡因 60mg'), 150);
  assert.equal(N.caffeineIn('咖啡因未知'), null);
  const [r] = notes([['晚餐', '家常饭菜', '600 kcal', '30 g', '20 g', '70 g', '全天咖啡因约 130mg']]);
  assert.equal(r.nu.caf, undefined);
});

test('清洗：没写的不当成 0，乱写的丢掉，写 0 的留着；刷新后还在', () => {
  assert.deepEqual(N.cleanNu({ carb: '', lip: null, fib: -1, na: 'abc', caf: 0, ca: 99999, k: '600', x: 5 }), { caf: 0, k: 600 });
  assert.equal(N.cleanNu({}), null); assert.equal(N.cleanNu('x'), null);
  const s = account([{ k: 'food', t: '12:00', name: '面', kcal: 600, prot: 20, nu: { carb: 80.26, lip: 15 } }], { caf: 120 });
  const back = S.cleanState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.recs[0].nu, { carb: 80.3, lip: 15 }); assert.equal(back.profile.caf, 120);
  assert.equal(S.cleanRec({ id: 'a', d: today, k: 'food', t: '12:00', name: '面', kcal: 600 }).nu, undefined);
});

test('表格和 JSON 里的营养列读得出来，“脂肪”不会当成体脂率', () => {
  const r = fromTable([['日期', '食物', '热量', '蛋白质', '脂肪', '碳水化合物', '钠(mg)', '咖啡因'], ['2026-02-10', '牛肉面', '620', '30', '18', '82', '1,800', '']], { today, known }).recs[0];
  assert.deepEqual([r.name, r.kcal, r.prot, r.nu, r.fat], ['牛肉面', 620, 30, { carb: 82, lip: 18, na: 1800 }, undefined]);
});

test('以前没写营养的，再导一次、再更新一次只补营养，不算改了，能撤回', () => {
  const rows = (full) => [['早餐（08:10 吃完）', '牛奶燕麦 1 碗', '约 320 kcal', '约 14 g', full ? '9 g' : '', full ? '45 g' : '', '']];
  const src = (full) => readCloud([{ name: '饮食睡眠/2026-02.md', text: day(rows(full)) }], { today, known }), s = S.bookCloud(account(), src(false), { to: today }).next;
  const { plan, next, batch } = S.bookCloud(s, src(true), { to: today });
  assert.deepEqual([plan.filled.length, plan.added.length, plan.changed.length, plan.removed.length], [1, 0, 0, 0]);
  assert.deepEqual(next.recs[0].nu, { carb: 45, lip: 9 }); assert.equal(next.recs[0].id, s.recs[0].id);
  assert.equal(S.planCloud(next, src(true), { to: today }).filled.length, 0);
  assert.equal(S.unbatch(next, batch).recs[0].nu, undefined);
  assert.deepEqual(S.bookCloud(next, src(false), { to: today }).next.recs[0].nu, { carb: 45, lip: 9 }, '云端后来没写，这里有的留着');
  // 数字真的变了才算改
  const other = readCloud([{ name: '饮食睡眠/2026-02.md', text: day([['早餐（08:10 吃完）', '牛奶燕麦 1 碗', '约 320 kcal', '约 14 g', '12 g', '45 g', '']]) }], { today, known });
  const p = S.planCloud(next, other, { to: today }); assert.deepEqual([p.filled.length, p.changed.length], [0, 1]);
});

const eat = (kcal, carb, lip, prot = null) => ({ k: 'food', t: '12:00', name: '饭', kcal, ...(prot != null && { prot }), ...(carb != null && { nu: { carb, lip } }) });
const at = (recs, more) => E.buildMarket(account(recs, more), today).by.get('2026-02-10');
test('碳水脂肪各占饮食分一成：比例合适拿满，偏了按比例少拿，不会多给', () => {
  const quota = at([eat(1000)]).budget, kcal = Math.round(quota), g = (c, f) => [kcal * c / 4, kcal * f / 9];
  const base = at([eat(kcal)]).parts.food, good = at([eat(kcal, ...g(0.45, 0.3))]), fatty = at([eat(kcal, ...g(0.35, 0.6))]), sweet = at([eat(kcal, ...g(0.8, 0.1))]);
  assert.ok(good.macOn); assert.ok(Math.abs(good.parts.food - base) < 1e-9);
  assert.ok(fatty.parts.food < base && sweet.parts.food < fatty.parts.food);
  const full = E.GOALS.recomp.weights.food, worst = at([eat(kcal, kcal / 4, 0)]).parts.food, k = at([eat(kcal)]).prev / 1000;
  assert.ok(base - worst > 0 && base - worst <= full * k * 0.2 + 1e-9);
});
test('没写全九成热量的不看比例；吃得太少照样熔断，比例再好也不多给', () => {
  const half = at([eat(1000, 100, 60), eat(400)]); assert.equal(half.macOn, false);
  assert.ok(Math.abs(half.parts.food - at([eat(1000), eat(400)]).parts.food) < 1e-9);
  const low = at([eat(800, 90, 27)]), plain = at([eat(800)]);
  assert.ok(low.fused || low.ask); assert.ok(Math.abs(low.pct - plain.pct) < 1e-9);
});

test('咖啡因：上限能改，没成年的按体重；离平时上床不到八小时算晚；没写钟点的不判断', () => {
  const nights = Array.from({ length: 5 }, (_, i) => ({ d: `2026-02-0${i + 4}`, k: 'sleep', bed: '23:00', up: '07:00', h: 8 })), cup = (t, caf, more) => ({ k: 'food', t, name: '拿铁', kcal: 190, nu: { caf }, ...more });
  const see = (recs, more) => { const s = account([...nights, ...recs], more), m = E.buildMarket(s, today); return E.caffeine(s, m.by.get('2026-02-10')); };
  assert.deepEqual(see([cup('08:00', 150), cup('16:00', 300)]), { total: 450, limit: 400, over: 50, last: '16:00', known: true, late: true });
  assert.equal(see([cup('14:30', 100)]).late, false); assert.equal(see([cup('08:00', 150)], { caf: 120 }).over, 30);
  const x = see([cup('18:00', 100, { timeUnknown: true })]); assert.deepEqual([x.last, x.late], [null, false]);
  assert.equal(N.cafLimit({ birthYear: 2011 }, 50, today), 150);
  assert.match(E.profileProblem({ ...account().profile, caf: 5 }, today), /咖啡因/);
});
test('下午喝没喝和睡眠的对照：两边都够 5 晚才比，没写的那天不算', () => {
  const make = (n) => Array.from({ length: n * 2 }, (_, i) => { const d = E.addDays('2026-02-19', -i), late = i % 2; return [{ d, k: 'food', t: late ? '15:00' : '08:00', name: '拿铁', kcal: 190, nu: { caf: 150 } }, { d: E.addDays(d, 1), k: 'sleep', bed: '23:00', up: late ? '05:00' : '07:00', h: late ? 6 : 8 }]; }).flat();
  const run = (recs) => { const s = account(recs, { startDate: '2026-01-25' }); return E.cafSleep(s, E.buildMarket(s, today)); };
  assert.equal(run(make(4)).ok, false);
  const x = run(make(6)); assert.equal(x.ok, true); assert.equal(Math.round(x.late.h), 6); assert.equal(Math.round(x.none.h), 8);
  assert.equal(run([{ d: '2026-02-18', k: 'food', t: '12:00', name: '面', kcal: 600 }, { d: '2026-02-19', k: 'sleep', bed: '23:00', up: '07:00', h: 8 }]).none.n, 0);
});

test('微量营养看近 7 天平均，写了不到 4 天不下结论，没成年的不给推荐量', () => {
  const recs = (n) => Array.from({ length: n }, (_, i) => ({ d: E.addDays('2026-02-19', -i), k: 'food', t: '12:00', name: '饭', kcal: 1800, nu: { ca: 400 } })), run = (n, more) => { const s = account(recs(n), more); return E.microWeek(s, E.buildMarket(s, today)).find((x) => x.key === 'ca'); };
  assert.deepEqual([run(3).ok, run(4).ok, run(4).pct, run(9).n], [false, true, 50, 7]);
  assert.equal(run(4, { birthYear: 2011 }).pct, null);
  assert.equal(N.dailyNeed({ sex: 'f', birthYear: 1996 }, today).fe, 20); assert.equal(N.dailyNeed({ sex: 'f', birthYear: 1970 }, today).fe, 12);
});

test('没记过营养的人，页面上看不到新栏目', () => {
  const s = account([{ d: today, k: 'food', t: '12:00', name: '面', kcal: 600 }, { d: today, k: 'sleep', bed: '23:00', up: '07:00', h: 8 }]), C = ctx(s);
  assert.doesNotMatch(toStr(V.trade(C)), /更多营养|咖啡因|碳水|macbar/); assert.doesNotMatch(toStr(V.position(C)), /微量营养/); assert.doesNotMatch(toStr(V.night(C)), /咖啡因/);
});
test('狠档普通餐食的小字用实记蛋白质，零克照写，没写不猜，吃得少时先提醒吃饭', () => {
  const food = { d: today, k: 'food', t: '12:00', name: '牛肉面', kcal: 600 };
  const row = (extra, kind = 'open') => {
    const C = ctx(account([{ ...food, ...extra }]));
    C.kind = () => kind;
    return toStr(V.trade(C)).match(/牛肉面<small>([^<]+)<\/small>/)?.[1];
  };
  assert.equal(row({ prot: 32.5 }), '蛋白质 32.5 克');
  assert.equal(row({ prot: 0 }), '蛋白质 0 克');
  assert.doesNotMatch(row({}), /蛋白质/);
  assert.match(row({ prot: 32.5 }, 'hungry'), /吃|饭/);
});

test('记过的：交易、持仓、夜盘、饮食记录、买入都写得出来，没有坏字', () => {
  const s = demoState(today), C = { ...ctx(s), demo: true };
  const page = toStr(V.trade(C)); assert.match(page, /碳水/); assert.match(page, /更多营养/); assert.match(page, /咖啡因 \d+ \/ 400 毫克/);
  assert.match(toStr(V.position(C)), /微量营养/); assert.match(toStr(V.night(C)), /不等于就是咖啡因造成的/);
  const diet = toStr(V.diet(C)); assert.equal(diet.match(/class="dday"/g).length, 14); assert.match(diet, /再往前看两周/);
  C.ui.diet = { n: 14, from: '2026-01-15' }; assert.match(toStr(V.diet(C)), /class="dday"[^>]*data-d="2026-01-15"/);
  for (const f of [V.trade, V.position, V.night, V.diet, V.buy]) assert.doesNotMatch(toStr(f(C)), /undefined|NaN|null|\[object/);
  assert.doesNotMatch(toStr(V.diet(ctx(account()))), /undefined|NaN/); assert.doesNotMatch(diet, /没写全/);
  assert.match(toStr(V.diet(ctx(account([eat(600, 80, 15, 20), eat(900)])))), /1 笔没写全/); assert.doesNotMatch(toStr(V.diet(ctx(account([eat(600)])))), /没写全/);
});

test('月历：天数和星期对得上，将来的日子点不了，翻月不会翻到将来', () => {
  const C = ctx(demoState(today)), page = toStr(V.calendar(C, '2026-02', today));
  assert.equal(page.match(/value="2026-02-\d\d"/g).length, 29, '28 天，加上“回到今天”');
  assert.equal(page.match(/<span><\/span>/g).length, 6, '2 月 1 日是周日');
  assert.match(page, /value="2026-02-21"[^>]* disabled/); assert.doesNotMatch(page, /value="2026-02-20"[^>]* disabled/); assert.match(page, /value="2026-02-20"[^>]*aria-current="date"/);
  assert.match(page, /value="m:2026-01"/); assert.match(page, /value="m:2025-02"/); assert.match(page, /aria-label="下个月" disabled/);
  assert.match(toStr(V.calendar(C, '2025-08', today)), /value="m:2026-02" aria-label="后一年"/);
});

test('拍照带出三大营养和咖啡因；换算不回热量的不要', () => {
  assert.deepEqual(parseReply('{"name":"牛肉面","kcal":620,"carb":82,"prot":30,"fat":18,"caffeine":0}'), { name: '牛肉面', kcal: 620, prot: 30, nu: { carb: 82, lip: 18 } });
  assert.deepEqual(parseReply('{"name":"拿铁","kcal":190,"carb":15,"prot":9,"fat":10,"caffeine":150}').nu, { carb: 15, lip: 10, caf: 150 });
  assert.deepEqual(parseReply('{"name":"沙拉","kcal":300,"carb":200,"prot":80,"fat":90,"caffeine":null}'), { name: '沙拉', kcal: 300 });
  assert.deepEqual(parseReply('{"name":"沙拉","kcal":300,"carb":null,"prot":20,"fat":9}'), { name: '沙拉', kcal: 300 });
});
