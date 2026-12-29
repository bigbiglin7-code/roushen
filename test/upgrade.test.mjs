// 2026-12-23 这一轮：动作归并、短餐名、旧记录升级、打分、缺口和 5+2。数据全是编的
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';
import { findLift, moveKey, looseKey, catOf } from '../js/foods.js';
import { dishName, fromNotes } from '../js/import-notes.js';
import { fromChat } from '../js/import-chat.js';
import { readPaste } from '../js/importers.js';
import { shortName, kindOf } from '../js/roast.js';
import { gapChart, intraday } from '../js/charts.js';
import { toStr } from '../js/ui.js';
import { importer } from '../js/pages.js';

const P = { name: '测试', sex: 'm', birthYear: 1996, cm: 175, startKg: 70, targetKg: null, goal: 'recomp', activity: 1.2, startDate: '2026-11-02' };
const mk = (recs, { days = {}, lifts, ...p } = {}) => { const s = S.emptyState(); s.profile = { ...P, ...p }; s.days = days; if (lifts) s.lifts = lifts; s.recs = recs.map((r, i) => ({ id: 'r' + i, t: '12:00', ...r })); return s; };
const ate = (d, kcal) => ({ d, k: 'food', name: '饭', kcal });

test('动作名纯写法不同的归一个，过头、单腿这些还是分开', () => {
  for (const [a, b] of [['帕罗夫推', '帕洛夫推'], ['Pallof 推', '帕洛夫推'], ['三点式支撑划船', '三点支撑划船'], ['平板哑铃卧推', '哑铃平板卧推'], ['平板卧推', '卧推'], ['杠铃实力推', '实力推'], ['单脚绳索硬拉', '绳索单腿硬拉']]) assert.equal(moveKey(a), moveKey(b), `${a} / ${b}`);
  for (const [a, b] of [['过头帕洛夫推', '帕洛夫推'], ['上斜哑铃卧推', '哑铃卧推'], ['哑铃卧推', '卧推'], ['单腿硬拉', '硬拉'], ['反握划船', '划船']]) assert.notEqual(moveKey(a), moveKey(b), `${a} / ${b}`);
  assert.equal(looseKey('反握绳索水平侧拉'), looseKey('反握绳索侧拉'), '拿不准的只用来问');
  assert.equal(findLift([{ id: 'x', name: '哑铃平板卧推' }], '平板哑铃卧推').id, 'x');
});

test('旧账本整理：写法不同的并起来，只计次数的帕洛夫推改按重量，能原样退回', () => {
  const set = (d, lift, kg, reps) => ({ d, k: 'set', lift, kg, reps });
  const s = mk([set('2026-12-01', 'a', 15, 12), set('2026-12-03', 'b', 17.5, 12), set('2026-12-05', 'c', 20, 10), set('2026-12-05', 'e', 20, 10), set('2026-12-08', 'd', 20, 10)], { lifts: [{ id: 'a', name: '帕洛夫推', by: 'reps', side: true }, { id: 'b', name: '帕罗夫推' }, { id: 'c', name: '反握绳索水平侧拉' }, { id: 'e', name: '反握绳索侧拉' }, { id: 'd', name: '过头帕洛夫推' }] });
  const before = JSON.stringify([s.lifts, s.recs]), back = S.snapLifts(s), done = S.tidyLifts(s);
  assert.equal(s.lifts.length, 4); assert.ok(done.length);
  const pallof = s.lifts.find((l) => moveKey(l.name) === moveKey('帕洛夫推'));
  assert.equal(pallof.by, undefined);
  const h = E.liftHistory(s, E.buildMarket(s, '2026-12-10'), pallof.id);
  assert.equal(h.pts.length, 2); assert.ok(h.last.v > h.before.v, '加了重量，走势要涨');
  const ask = S.likeLifts(s).map((g) => g.map((x) => x.lift.name).sort().join('/'));
  assert.ok(ask.includes('反握绳索侧拉/反握绳索水平侧拉'));
  s.lifts.push({ id: 'new', name: '后来加的' }); back(s);
  assert.equal(JSON.stringify([s.lifts.slice(0, 5), s.recs]), before); assert.equal(s.lifts.at(-1).id, 'new');
  const [c, e] = ['c', 'e'].map((id) => s.lifts.find((l) => l.id === id)); c.apart = ['e'];
  assert.ok(!S.likeLifts(s).some((g) => g.some((x) => x.lift.id === 'c')), '说过不是的不再问');
  assert.deepEqual(S.cleanState(JSON.parse(JSON.stringify(s))).lifts.find((l) => l.id === 'c').apart, ['e']);
  assert.ok(e);
});

test('以前读坏的动作名打开时改回来，再丢一次同一份月记不重复', () => {
  const set = (d, lift, kg, reps) => ({ d, k: 'set', lift, kg, reps, timeUnknown: true, t: '18:30' });
  const old = [set('2026-12-01', 'a', 7, 13), set('2026-12-01', 'a', 7, 13), set('2026-12-01', 'b', 9, 11), set('2026-12-01', 'c', 17.5, 7)];
  const lifts = [{ id: 'a', name: '侧平举每侧' }, { id: 'b', name: 'TR×深蹲' }, { id: 'c', name: '深蹲每侧' }], open = (l, more = []) => S.cleanState(JSON.parse(JSON.stringify(mk([...old, ...more], { lifts: l }))));
  const file = { name: '月记.md', ...fromNotes('## 2026-12-01 肩\n### 实际完成\n- 侧平举 每侧 7kg 2×13\n- TRX深蹲 9kg 1×11\n- 深蹲 每侧 17.5kg 1×7', '2026-12-10') };
  const s = open(lifts), name = (x, id) => x.lifts.find((l) => l.id === id)?.name;
  assert.deepEqual([name(s, 'a'), name(s, 'b'), name(s, 'c')], ['侧平举', 'TRX深蹲', '深蹲每侧'], '杠铃的每侧是片重，留着');
  assert.equal(findLift(s.lifts, '侧平举每侧').id, 'a', '旧名字还认得');
  assert.deepEqual(S.cleanState(JSON.parse(JSON.stringify(s))).lifts, s.lifts, '再打开一次不再变');
  const plan = S.planImport(s, [file], {}); assert.deepEqual([plan.recs.length, plan.clashes.length], [0, 0]);
  // 手记过正确名字的，并过去；自己改过的名字不动
  const both = open([...lifts, { id: 'z', name: '侧平举' }], [set('2026-12-03', 'z', 6, 12)]);
  assert.deepEqual([both.recs.filter((r) => r.lift === 'z').length, name(both, 'a')], [3, undefined]);
  assert.equal(name(open([{ ...lifts[0], own: true }, ...lifts.slice(1)]), 'a'), '侧平举每侧');
});

test('随手写的帕洛夫推：写了重量按重量，没写按次数', () => {
  const one = (text) => fromChat(text, { today: '2026-12-10', date: '2026-12-10', state: S.emptyState() });
  assert.equal(one('帕洛夫推 12.5kg 3组14次').recs.length, 3);
  const s = S.emptyState(); s.profile = P;
  const { next } = S.bookBatch(s, [{ label: 'x', kind: 'chat', ...one('帕洛夫推 12.5kg 3组14次') }]);
  assert.equal(next.lifts.find((l) => moveKey(l.name) === moveKey('帕洛夫推')).by, undefined);
});

test('月记里的长餐名只留菜名', () => {
  for (const [raw, want] of [
    ['4 个全蛋＋2 个蛋白（白水煮的没放油，340 kcal／蛋白 32g）', '鸡蛋'],
    ['番茄肥牛饭 1 份（店名未报，按外卖常规份量估）', '番茄肥牛饭'],
    ['番茄鸡蛋面：鸡蛋 2 个约 150 kcal；挂面 80g 约 280', '番茄鸡蛋面'],
    ['阿福手作·抹茶红豆贝果 1 个（生重 115g）', '抹茶红豆贝果'],
    ['某某家 12 寸榴莲披萨整张 1300 kcal', '某某家榴莲披萨'],
    ['鸡胸肉沙拉，生菜换成菠菜，酱另放', '鸡胸肉沙拉'],
    ['无骨鸡爪 1 盒', '无骨鸡爪'], ['和牛饭 1 份', '和牛饭'],
  ]) assert.equal(dishName(raw), want, raw);
  assert.equal(shortName('瑞幸生椰拿铁大师咖啡、鸡蛋'), '生椰拿铁'); assert.equal(shortName('当天合计'), null);
  assert.equal(shortName('某某家特制秘方大盘炖鸡'), null, '叫不准就不叫');
});

const NOTE = (food) => `# 饮食与睡眠记录\n## 饮食\n### 2026-12-08（周二）\n| 餐次 | 内容 | 热量 |\n|---|---|---|\n${food}\n`;
test('汇报时间不当用餐时间，晚间加餐排在晚饭后面', () => {
  assert.equal(fromNotes(NOTE('| 早餐/赛前餐 | 香蕉 1 根 | 105 kcal |'), '2026-12-10').recs[0].t, '08:00');
  const { recs } = fromNotes(NOTE('| 午餐（10:16 报） | 番茄肥牛饭 1 份 | 700 kcal |\n| 晚餐 | 清蒸鱼 1 条 | 400 kcal |\n| 晚间加餐 | 香蕉 1 根 | 105 kcal |\n| 下午加餐（15:20 吃） | 酸奶 1 杯 | 120 kcal |'), '2026-12-10');
  const at = Object.fromEntries(recs.filter((r) => r.k === 'food').map((r) => [r.name, r.t]));
  assert.equal(at['番茄肥牛饭'], '12:30'); assert.ok(at['香蕉'] > at['清蒸鱼']); assert.equal(at['酸奶'], '15:20');
});

test('以前用长名字导过的月记再丢一次：不重复、不冲突，换成短名，还能撤回', () => {
  const food = '| 早餐 | 4 个全蛋＋2 个蛋白（白水煮的没放油，340 kcal／蛋白 32g，按中等大小估） | 340 kcal |\n| 午餐（10:16 报） | 番茄肥牛饭 1 份（店名未报，按外卖常规份量估算，之后可能更正） | 700 kcal |';
  const src = [{ label: '月记', kind: 'notes', ...fromNotes(NOTE(food), '2026-12-10') }];
  const old = mk(src[0].recs.map((r) => ({ d: r.d, k: 'food', t: r.was.t, name: [...r.was.name].slice(0, 30).join('').trim(), kcal: r.kcal, ...(r.timeUnknown && { timeUnknown: true }) })));
  const s = S.cleanState(JSON.parse(JSON.stringify(old)));
  assert.ok([...s.recs[0].name].length > 20);
  const { next, plan, batch } = S.bookBatch(s, src);
  assert.deepEqual([plan.recs.length, plan.clashes.length, plan.renew.size, batch.n], [0, 0, 2, 0]);
  assert.deepEqual(next.recs.map((r) => r.name).sort(), ['番茄肥牛饭', '鸡蛋']);
  assert.deepEqual(next.recs.map((r) => r.id).sort(), s.recs.map((r) => r.id).sort());
  const sig = (z) => z.recs.map((r) => JSON.stringify(r)).sort();
  assert.deepEqual(sig(S.unbatch(next, batch)), sig(s));
  const again = S.bookBatch(next, src).plan; assert.deepEqual([again.recs.length, again.clashes.length, again.renew.size], [0, 0, 0]);
  // 热量真改过的，还是照旧列出来让人选
  const changed = [{ label: '月记', kind: 'notes', ...fromNotes(NOTE(food.replace('| 700 kcal |', '| 820 kcal |')), '2026-12-10') }];
  assert.equal(S.bookBatch(s, changed).plan.clashes.length, 1);
});

test('隔很久才称一次也有体重分，按一周折算；掉太快照样不给高分', () => {
  const pts = (d, kg, p) => { const x = E.buildMarket(mk([{ d: '2026-11-10', k: 'weight', kg: 80 }, { d, k: 'weight', kg }], { goal: 'cut', targetKg: 65, startKg: 80, ...p }), d).today; return x.parts.weight / x.prev * 1000; };
  const max = E.maxPoints('cut', 'weight');
  assert.ok(pts('2026-11-24', 79) > 0, '两周掉一公斤'); assert.ok(pts('2026-11-24', 81) < 0);
  assert.equal(+pts('2026-11-24', 76).toFixed(6), +(max * 0.2).toFixed(6), '两周掉四公斤太快');
  // 从没称过，跟开户体重比；开户头几天不比
  const first = (d) => { const x = E.buildMarket(mk([{ d, k: 'weight', kg: 79 }], { goal: 'cut', targetKg: 65, startKg: 80, startDate: '2026-11-10' }), d).today; return x.parts.weight; };
  assert.ok(first('2026-11-24') > 0); assert.equal(first('2026-11-12'), 0);
});

test('加减分按昨收的百分比算，分项加起来等于当天涨跌', () => {
  const recs = []; for (let i = 0; i < 60; i++) { const d = E.addDays('2026-11-02', i); recs.push({ d, k: 'sleep', bed: '23:00', up: '07:00' }, ate(d, 1800), { d, k: 'cardio', name: '跑步', met: 8, min: 40, t: '18:00' }); }
  const { days } = E.buildMarket(mk(recs), '2026-12-31');
  assert.ok(Math.abs(days[5].pct - days[55].pct) < 0.02, '同样的一天，涨幅一样'); assert.ok(days[55].chg > days[5].chg * 1.2);
  for (const x of days) assert.ok(Math.abs(Object.values(x.parts).reduce((a, b) => a + b, 0) - x.chg) < 1e-6);
});

test('标了漏记的那天不算缺口；吃超了变色，按额度吃够的不变色', () => {
  const x = E.buildMarket(mk([ate('2026-12-01', 492)], { days: { '2026-12-01': { under: 'forgot' } } }), '2026-12-02').days.find((y) => y.d === '2026-12-01');
  assert.equal(x.gap, null);
  const cls = (day, band) => toStr(gapChart([day], band)).match(/class="(g-\w+)"/)?.[1];
  const base = { d: '2026-12-01', fused: false, ask: false };
  for (const g of Object.values(E.GOALS)) assert.equal(cls({ ...base, gap: g.band[0] - 200, left: -200 }, g.band), 'g-over', g.name);
  assert.equal(cls({ ...base, gap: 0, left: 0 }, [300, 700]), 'g-ok', '到了目标体重，吃到额度不算超');
  assert.equal(cls({ ...base, gap: 1200, left: 900 }, [0, 300]), 'g-low');
});

test('分时图的训练柱按消耗画：一场球比几组卷腹高', () => {
  const tall = (recs) => { const m = E.buildMarket(mk(recs, { lifts: [{ id: 'abs', name: '卷腹', by: 'reps' }] }), '2026-11-02'); return Number(toStr(intraday({ ...m.today, live: null }, () => '')).match(/278v-([\d.]+)h6V278Z" class="kdb"/)[1]); };
  // 柱子按当天最高的一笔定比例，所以两样放在同一天里比
  const abs = [1, 2, 3, 4, 5].map((i) => ({ d: '2026-11-02', k: 'set', lift: 'abs', kg: 0, reps: 20, t: `18:0${i}` })), ball = { d: '2026-11-02', k: 'cardio', name: '足球', met: 8, min: 90, t: '20:00' };
  const both = toStr(intraday({ ...E.buildMarket(mk([...abs, ball], { lifts: [{ id: 'abs', name: '卷腹', by: 'reps' }] }), '2026-11-02').today, live: null }, () => ''));
  const [a, b] = [...both.matchAll(/278v-([\d.]+)h6V278Z/g)].map((x) => Number(x[1]));
  assert.ok(b > 2 * a, `${b} ${a}`); assert.ok(tall([ball]) > 40);
});

// 2026-11-02 是周一
const week = (list, p = {}, days = {}) => E.buildMarket(mk(list.map(([d, kcal]) => ate(d, kcal)), { fast52: true, days, ...p }), '2026-11-20');
const day = (m, d) => m.by.get(d);
test('5+2：一周两天、不连着、不低于 900，才不熔断', () => {
  const m = week([['2026-11-03', 950], ['2026-11-05', 1000], ['2026-11-07', 1000], ['2026-11-09', 950], ['2026-11-10', 950], ['2026-11-12', 850]]);
  for (const d of ['2026-11-03', '2026-11-05', '2026-11-09']) { const x = day(m, d); assert.ok(x.fast && !x.ask && !x.fused && x.parts.food > 0, d); }
  assert.deepEqual(['2026-11-07', '2026-11-10', '2026-11-12'].map((d) => [day(m, d).fast, day(m, d).ask, day(m, d).noFast]), [[false, true, 'week'], [false, true, 'next'], [false, true, 'min']]);
  assert.equal(kindOf(day(m, '2026-11-03')), 'fast');
  assert.ok(day(m, '2026-11-03').parts.food < E.maxPoints('recomp', 'food') * 0.7, '断食日不多给分');
  // 以前答过“真没吃”的合规日不再熔断；多出来的照样熔断；漏记的不占名额
  const old = week([['2026-11-03', 950], ['2026-11-05', 1000], ['2026-11-07', 1000]], {}, { '2026-11-03': { under: 'starved' }, '2026-11-05': { under: 'forgot' }, '2026-11-07': { under: 'starved' } });
  assert.ok(!day(old, '2026-11-03').fused && day(old, '2026-11-07').fast && !day(old, '2026-11-05').fast);
  const third = week([['2026-11-03', 950], ['2026-11-05', 1000], ['2026-11-07', 1000]], {}, { '2026-11-07': { under: 'starved' } });
  const x = day(third, '2026-11-07'); assert.ok(x.fused); assert.equal((x.path.find((e) => e.label === 'fuse').pts / x.prev).toFixed(3), '-0.020');
});

test('5+2：没开、未成年、偏瘦、增肌都不生效；开了以后另外几天按消耗吃', () => {
  const one = [['2026-11-03', 950]];
  assert.ok(day(week(one), '2026-11-03').fast);
  for (const p of [{ fast52: false }, { birthYear: 2010 }, { startKg: 56 }, { goal: 'bulk' }]) assert.ok(day(week(one, p), '2026-11-03').ask, JSON.stringify(p));
  const q = (p) => { const e = E.energy({ ...P, ...p }, 70, '2026-11-03'); return e.burn - e.quota; };
  assert.deepEqual([q({}), q({ fast52: true }), q({ goal: 'cut', targetKg: 65, fast52: true }), q({ goal: 'bulk' }), q({ goal: 'bulk', fast52: true })], [150, 0, 0, -250, -250]);
  assert.match(E.profileProblem({ ...P, fast52: true, birthYear: 2010 }, '2026-12-01'), /未满 18/);
  assert.match(E.profileProblem({ ...P, fast52: true, startKg: 56 }, '2026-12-01'), /偏瘦/);
  assert.equal(E.profileProblem({ ...P, fast52: true }, '2026-12-01'), '');
  assert.equal(S.cleanState({ profile: { ...P, fast52: true } }).profile.fast52, true);
  assert.equal('fast52' in S.cleanState({ profile: { ...P, fast52: 'yes' } }).profile, false);
});

test('只贴月记里的一天：按月记读，标题不会变成一样菜', () => {
  const table = '| 餐次 | 内容 | 热量 |\n|---|---|---|\n| 早餐 | 4 个全蛋＋2 个蛋白（白水煮的没放油，340 kcal／蛋白 32g） | 340 kcal |\n| 晚间加餐 | 香蕉 1 根 | 105 kcal |';
  for (const head of ['# 饮食与睡眠记录\n### 2026-12-08（周二）', '### 12-08（周二）', '## 12月8日']) {
    const r = readPaste(`${head}\n${table}`, { today: '2026-12-10', known: { lifts: [], foods: [], sports: [] } });
    assert.deepEqual(r.recs.map((x) => [x.d, x.t, x.name, x.kcal]), [['2026-12-08', '08:00', '鸡蛋', 340], ['2026-12-08', '21:00', '香蕉', 105]], head);
    assert.ok(!r.asks?.length);
  }
  // 表外还写了别的，照旧按一段话读，不能漏
  const r = readPaste(`### 12-08\n${table}\n深蹲 100kg 5×5`, { today: '2026-12-10', known: { lifts: [], foods: [], sports: [] } });
  assert.equal(r.recs.filter((x) => x.k === 'set').length, 5);
});

test('“改为”后面才是吃的；一样过了 300 千卡就排最前；晚餐后的加餐排在晚饭后面', () => {
  for (const [raw, want] of [
    ['原计划 2 袋牛肉干改为香草蛋白粉 1 份（照包装 130/21）；酸梅汤 1 杯约 90/0', '香草蛋白粉、酸梅汤'],
    ['面包没吃，改吃 1/2 个苹果 + 2 根香蕉（顺手拿的）', '苹果、香蕉'],
    ['鸡腿饭 1 份，米饭改成花椰菜', '鸡腿饭'],
    ['虾仁饺子 12 个（馅料未报）约 720 kcal；豆奶 1 罐（约 140 kcal）；蛋黄酥 1 个（180 kcal）', '虾仁饺子、豆奶、蛋黄酥'],
    ['牛肉面 1 碗；拿铁 1 杯约 70 kcal', '牛肉面、拿铁'],
  ]) assert.equal(dishName(raw), want, raw);
  assert.deepEqual(['香草蛋白粉', '蛋黄酥', '小酥肉'].map((x) => catOf(x)), ['lean', 'dessert', 'fried']);
  const at = (label) => fromNotes(NOTE(`| ${label} | 酸奶 1 杯 | 120 kcal |`), '2026-12-10').recs[0].t;
  assert.deepEqual(['早餐后加餐', '午餐后加餐', '晚餐后加餐（20:05 报）', '晚餐'].map(at), ['10:00', '16:00', '21:00', '19:00']);
});

test('上一版换过的短餐名、估的时间，再丢一次还认得；热量或菜对不上的照样问', () => {
  const src = (food) => [{ label: '月记', kind: 'notes', ...fromNotes(NOTE(food), '2026-12-10') }];
  const food = '| 晚餐 | 原计划 2 袋牛肉干改为香草蛋白粉 1 份；酸梅汤 1 杯 | 200 kcal |\n| 晚餐后加餐（20:05 报） | 酸奶 1 杯 | 120 kcal |';
  const old = (list) => mk(list.map(([name, kcal, t, sure]) => ({ d: '2026-12-08', k: 'food', t, name, kcal, ...(!sure && { timeUnknown: true }) })));
  const s = old([['酸梅汤', 200, '19:00'], ['酸奶', 120, '19:00']]), { next, plan, batch } = S.bookBatch(s, src(food));
  assert.deepEqual([plan.recs.length, plan.clashes.length, plan.renew.size, batch.n, batch.gone.length], [0, 0, 2, 0, 2]);
  assert.deepEqual(next.recs.map((r) => [r.name, r.t, r.kcal]).sort(), [['酸奶', '21:00', 120], ['香草蛋白粉、酸梅汤', '19:00', 200]].sort());
  assert.deepEqual(S.unbatch(next, batch).recs.map((r) => r.name).sort(), ['酸梅汤', '酸奶'].sort());
  assert.equal(S.bookBatch(next, src(food)).plan.renew.size, 0);
  // 两顿热量一样、又都有同一样菜，各认各的
  const twin = '| 上午加餐 | 酸奶 1 杯 | 120 kcal |\n| 晚餐后加餐 | 酸奶 1 杯 | 120 kcal |';
  const two = S.bookBatch(old([['酸奶', 120, '10:00'], ['酸奶', 120, '19:00']]), src(twin));
  assert.deepEqual([two.plan.recs.length, two.plan.clashes.length, two.next.recs.map((r) => r.t).sort().join()], [0, 0, '10:00,21:00']);
  // 菜不一样、热量改过、自己记过准确时间的，不能悄悄当成同一条
  for (const list of [[['红烧肉', 200, '19:00'], ['酸奶', 120, '19:00']], [['酸梅汤', 260, '19:00'], ['酸奶', 120, '19:00']], [['酸梅汤', 200, '18:10', true], ['酸奶', 120, '19:00']]]) assert.equal(S.bookBatch(old(list), src(food)).plan.clashes.length, 1, list[0].join());
});

test('只换了旧餐名、没有新增，结果页也能撤回；什么都没动才是“再丢一份”', () => {
  const src = [{ label: '月记', kind: 'notes', recs: fromNotes(NOTE('| 晚餐后加餐（20:05 报） | 酸奶 1 杯 | 120 kcal |'), '2026-12-10').recs, bad: [], lines: [] }];
  const foot = (t) => {
    const s = mk([{ d: '2026-12-08', k: 'food', t, name: '酸奶', kcal: 120, timeUnknown: true }]), { next, plan, batch } = S.bookBatch(s, src);
    const C = { s: next, today: '2026-12-10', date: '2026-12-10', demo: false, ui: { imp: { sources: src, choices: {}, excluded: [], omit: [], from: '', to: '', batch } } };
    return toStr(importer(C, plan)).match(/data-act="(imp-undo|imp-no)"/)?.[1];
  };
  assert.equal(foot('19:00'), 'imp-undo'); assert.equal(foot('21:00'), 'imp-no');
});

test('弹力带的说明不当成负重', () => {
  const read = (s) => fromNotes(`# 训练记录\n## 2026-02-07（周六）上肢\n### 动作数据\n1. ${s}\n`, '2026-12-10').recs.map((r) => [r.kg, r.reps]);
  assert.deepEqual(read('**帕洛夫推：3×9**（弹力带版：中间挂 6 kg 壶铃，不能和绳索的比）'), Array(3).fill([0, 9]));
  assert.deepEqual(read('帕洛夫推：12.5kg×14×3（绳索）'), Array(3).fill([12.5, 14]));
});

test('不用少吃的时候，合理区间也变成吃够消耗', () => {
  const band = (p, kg = 70) => E.energy({ ...P, ...p }, kg, '2026-11-03').band;
  assert.deepEqual(band({}), E.GOALS.recomp.band); assert.deepEqual(band({ goal: 'cut', targetKg: 65 }), E.GOALS.cut.band); assert.deepEqual(band({ goal: 'bulk', fast52: true }), E.GOALS.bulk.band);
  for (const [p, kg] of [[{ fast52: true }], [{ goal: 'cut', targetKg: 65, fast52: true }], [{ goal: 'cut', targetKg: 65 }, 64.5], [{ birthYear: 2010 }]]) {
    const e = E.energy({ ...P, ...p }, kg || 70, '2026-11-03'), gap = e.burn - e.quota;
    assert.ok(gap >= e.band[0] && gap <= e.band[1], '按额度吃满要落在区间里'); assert.deepEqual(e.band, [-250, 250]);
  }
});
