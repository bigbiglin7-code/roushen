// 自定义动作：怎么记、怎么算价、怎么存、怎么合并
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';
import * as V from '../js/pages.js';
import { MOVES, findMove, findLift, moveNames, searchMoves } from '../js/foods.js';
import { fromChat } from '../js/import-chat.js';
import { toStr, setText, valueText, kindOfLift } from '../js/ui.js';

const today = '2026-12-22', body = 70;
const profile = { name: '测试席位', sex: 'm', birthYear: 1995, cm: 175, startKg: 72, targetKg: 68, goal: 'cut', activity: 1.2, startDate: '2026-12-18' };
const LIFTS = [{ id: 'kg', name: '深蹲' }, { id: 'bw', name: '引体向上', bw: true }, { id: 'reps', name: '死虫', by: 'reps', side: true }, { id: 'sec', name: '平板支撑', by: 'sec' }, { id: 'm', name: '农夫行走', by: 'm' }];
const state = (recs = [], extra = {}) => S.cleanState({ ...S.emptyState(), profile, lifts: LIFTS, recs, ...extra });
const set = (lift, d, x) => ({ d, t: '18:30', k: 'set', lift, kg: 0, reps: 1, ...x });

test('每种记法各按各的算价', () => {
  const v = (id, x) => E.setValue({ kg: 0, reps: 1, ...x }, LIFTS.find((l) => l.id === id), body);
  assert.equal(v('kg', { kg: 100, reps: 5 }), E.oneRM(100, 5));
  assert.equal(v('bw', { kg: 10, reps: 5 }), E.oneRM(80, 5));
  assert.equal(v('bw', { kg: -20, reps: 5 }), E.oneRM(50, 5), '器械辅助要减掉');
  assert.equal(v('reps', { reps: 12 }), 12);
  assert.equal(v('sec', { sec: 60 }), 60);
  assert.equal(v('m', { kg: 24, m: 40 }), 40);
  assert.equal(v('sec', { reps: 12 }), null, '写法对不上的不进走势');
});

test('走得更远或拿得更重，都算新高', () => {
  const run = (a, b) => { const s = state([set('m', '2026-12-20', a), set('m', today, b)]), m = E.buildMarket(s, today); return [m.today.prs.length, E.liftHistory(s, m, 'm').ath]; };
  assert.deepEqual(run({ kg: 24, m: 40 }, { kg: 24, m: 50 }), [1, true]);
  assert.deepEqual(run({ kg: 24, m: 40 }, { kg: 28, m: 40 }), [1, true]);
  assert.deepEqual(run({ kg: 24, m: 40 }, { kg: 24, m: 40 }), [0, false]);
  assert.deepEqual(run({ kg: 24, m: 40 }, { kg: 20, m: 30 }), [0, false]);
});

test('各种记法存一遍再读，一个字段都不丢', () => {
  const recs = [set('bw', today, { kg: -15, reps: 8 }), set('sec', today, { sec: 90 }), set('m', today, { kg: 24, m: 40 }), { d: today, t: '19:00', k: 'cardio', name: '滑板', met: 5, min: 40, km: 6.5 }];
  const s = state(recs, { sports: [{ name: '滑板', met: 5 }], lifts: [...LIFTS, { id: 'x', name: '沙袋扛走', by: 'm', side: true, tag: '格斗', alias: ['扛沙袋'] }] });
  const back = S.cleanState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back, s);
  assert.deepEqual(s.recs.map((r) => [r.kg, r.reps, r.sec, r.m, r.km]), [[-15, 8, undefined, undefined, undefined], [0, 1, 90, undefined, undefined], [24, 1, undefined, 40, undefined], [undefined, undefined, undefined, undefined, 6.5]]);
  assert.deepEqual(back.lifts.at(-1), { id: 'x', name: '沙袋扛走', by: 'm', side: true, tag: '格斗', alias: ['扛沙袋'] });
});

test('以前的账本没有新字段，照样读得了', () => {
  const old = { v: 1, uid: 'u', profile, recs: [{ id: 'a', ...set('squat', today, { kg: 100, reps: 5 }) }], days: {}, lifts: [{ id: 'squat', name: '深蹲' }], foods: [], friends: [], settings: {} };
  const s = S.cleanState(old), m = E.buildMarket(s, today);
  assert.deepEqual(s.sports, []);
  assert.equal(E.liftHistory(s, m, 'squat').last.v, E.oneRM(100, 5));
});

test('动作库：名字不重复，叫法都指得到', () => {
  const names = MOVES.flatMap((g) => g.list.map((x) => x.name));
  assert.equal(new Set(names).size, names.length);
  for (const n of moveNames()) assert.ok(findMove(n), n);
  for (const n of names) assert.ok(n.length <= 16, n);
  assert.equal(kindOfLift(findMove('农夫走')), 'm');
});

test('动作库里的名字随手写进训练记录，都读得回来', () => {
  const amount = { reps: '12次', sec: '30秒', m: '20米' };
  for (const x of MOVES.flatMap((g) => g.list)) {
    const s = `${x.name} ${amount[x.by] || '20kg 12次'} 3组`, sets = fromChat(s, { today, known: { lifts: LIFTS, sports: [] } }).recs;
    assert.deepEqual(sets.map((r) => findMove(r.liftName)?.name), [x.name, x.name, x.name], s);
  }
});

test('搜动作：词序随便、别的叫法和部位也搜得到，精确的排前面', () => {
  const top = (q) => searchMoves(q)[0]?.name, all = (q) => searchMoves(q).map((x) => x.name);
  assert.deepEqual([top('深蹲'), top('划船 哑铃'), top('单手哑铃推肩'), top('碎颅者'), top('平板支撑')], ['深蹲', '哑铃划船', '哑铃单臂推肩', '仰卧臂屈伸', '平板支撑']);
  for (const [q, name] of [['哑铃弓步', '哑铃箭步蹲'], ['三头', '绳把下压'], ['背', '高位下拉'], ['瑜伽球', '瑞士球卷腹'], ['ez杆', '曲杆弯举'], ['澳式引体', '反向划船'], ['滑垫', '滑盘侧弓步'], ['bosu 单腿', '波速球单腿蹲'], ['90-90', '坐姿髋内外旋']]) assert.ok(all(q).includes(name), q);
  assert.deepEqual([all(''), all('  '), all('没有这个动作')], [[], [], []]);
});

test('动作库里分开列的两个动作，不问是不是同一个', () => {
  const two = (a, b) => S.likeLifts(state([set('a', today, { kg: 20, reps: 8 }), set('b', today, { kg: 20, reps: 8 })], { lifts: [{ id: 'a', name: a }, { id: 'b', name: b }] })).length;
  assert.deepEqual([two('器械划船', '划船'), two('反握绳索水平侧拉', '反握绳索侧拉')], [0, 1]);
});

test('“开合跳 10 分钟”照旧算按时间练，最早的动作和自己加过的算一组计时', () => {
  const kinds = (s, lifts = []) => fromChat(s, { today, known: { lifts, sports: [] } }).recs.map((r) => r.k);
  assert.deepEqual([kinds('开合跳 10分钟'), kinds('平板支撑 3分钟'), kinds('开合跳 10分钟', [{ id: 'x', name: '开合跳', by: 'reps' }])], [['cardio'], ['set'], ['set']]);
});

test('加动作页：先看分类和搜索，不把整个动作库铺开', () => {
  const C = ctx(state()), n = (h) => (toStr(h).match(/data-act="mv-lib"/g) || []).length;
  assert.equal(n(V.moves(C)), 0);
  C.ui.move.lib = '手臂'; assert.equal(n(V.moves(C)), MOVES.find((g) => g.tag === '手臂').list.length);
  C.ui.move.q = '弯举'; assert.ok(n(V.moves(C)) > 20);
  C.ui.move.q = '<b>没有'; const p = toStr(V.moves(C)); assert.ok(p.includes('自己加「&lt;b&gt;没有」') && !p.includes('<b>没有'));
});

test('合并动作：记录搬过去，旧名字以后也认', () => {
  const s = state([set('a', '2026-12-20', { kg: 20, reps: 8 }), set('b', today, { kg: 22, reps: 8 })], { lifts: [{ id: 'a', name: '平板哑铃卧推' }, { id: 'b', name: '哑铃平板卧推' }] });
  S.mergeLift(s, 'a', 'b');
  assert.deepEqual([s.lifts.length, s.recs.every((r) => r.lift === 'b')], [1, true]);
  assert.equal(findLift(s.lifts, '平板哑铃卧推').id, 'b');
  S.mergeRecs(s, [{ d: '2026-12-21', t: '18:00', k: 'set', liftName: '平板哑铃卧推', kg: 24, reps: 6 }]);
  assert.deepEqual([s.lifts.length, s.recs.at(-1).lift], [1, 'b']);
});

test('导入没见过的动作，记法和分类一起建好', () => {
  const s = state();
  S.mergeRecs(s, [{ d: today, t: '18:00', k: 'set', liftName: '沙袋扛走', kg: 30, reps: 1, m: 20, by: 'm' }, { d: today, t: '18:00', k: 'set', liftName: '熊爬', kg: 0, reps: 1, m: 20, by: 'm' }]);
  assert.deepEqual([findLift(s.lifts, '沙袋扛走').by, findLift(s.lifts, '熊爬').tag], ['m', '功能性']);
});

test('一组怎么写给人看', () => {
  const t = (id, x) => setText({ kg: 0, reps: 1, ...x }, LIFTS.find((l) => l.id === id));
  assert.deepEqual([t('kg', { kg: 100, reps: 5 }), t('bw', { reps: 8 }), t('bw', { kg: -15, reps: 8 }), t('reps', { reps: 10 }), t('sec', { sec: 90 }), t('m', { kg: 24, m: 40 })],
    ['100 kg × 5 次', '自重 × 8 次', '辅助 15 kg × 8 次', '每侧 10 次', '1 分 30 秒', '24 kg × 40 米']);
  assert.equal(valueText(LIFTS[4], 40), '40 米');
});

// ---------- 页面 ----------
const recs = [set('kg', '2026-12-20', { kg: 100, reps: 5 }), set('kg', today, { kg: 105, reps: 5 }), set('bw', '2026-12-20', { kg: -15, reps: 8 }), set('bw', today, { reps: 6 }), set('reps', today, { reps: 12 }), set('sec', '2026-12-20', { sec: 60 }), set('sec', today, { sec: 90 }), set('m', today, { kg: 24, m: 40 })];
function ctx(s, { mask = false, imp = {} } = {}) {
  const m = E.buildMarket(s, today);
  return { s, m, pos: E.position(s, m), today, date: today, clock: '20:00', hour: 20, mask, day: m.today, say: () => '', vars: () => ({}), kind: () => 'good', bannerKind: () => 'good', sleepKind: () => 'good', lift: (id) => s.lifts.find((l) => l.id === id) || { name: '已删动作' },
    ui: { tab: 'line', set: {}, open: null, sell: { tab: 'lift', tag: '', name: '跑步', own: null, min: 30, t: '20:00' }, move: { name: '', kind: 'kg', side: false, tag: '' }, imp: { span: '365', page: 0, omit: [], excluded: [], choices: {}, fallback: 'keep', clashPage: 0, text: '', ...imp } } };
}
const clean = (h) => { const p = toStr(h); assert.ok(!/undefined|NaN|\[object|null/.test(p), p.match(/.{60}(?:undefined|NaN|\[object|null).{40}/s)?.[0]); return p; };

test('五种记法的动作页、首页、交易页、卖出页都打得开', () => {
  const s = state(recs), C = ctx(s);
  for (const l of LIFTS) clean(V.lift(C, l.id));
  assert.match(clean(V.lift(C, 'sec')), /1:30/);
  for (const f of [V.home, V.trade, V.sell, V.moves]) clean(f(C));
  for (const own of [null, { name: '滑板', met: 5 }]) { C.ui.sell = { ...C.ui.sell, tab: 'cardio', own }; clean(V.sell(C)); }
  assert.match(toStr(V.home(C)), /href="#\/note"/);
  assert.match(toStr(V.trade(C)), /href="#\/note"/);
});

test('打码时，自重动作推得出体重的数字都不出现', () => {
  const C = ctx(state(recs), { mask: true }), v = E.liftHistory(C.s, C.m, 'bw').last.v.toFixed(1);
  for (const p of [V.home(C), V.sell(C), V.lift(C, 'bw')]) assert.ok(!clean(p).includes(v), v);
});

test('自己加的运动排在前面', () => {
  const C = ctx(state([{ d: today, t: '19:00', k: 'cardio', name: '攀岩', met: 6.5, min: 40 }], { sports: [{ name: '滑板', met: 5 }] }));
  assert.deepEqual(V.sportsOf(C).slice(0, 2).map((x) => x.name), ['攀岩', '滑板']);
});

test('识别结果页：估不出的让人选，写进来的标签不会变成网页代码', () => {
  const s = state(recs), sources = [{ kind: 'chat', chat: true, name: '写的文字', recs: [{ d: today, t: '12:30', k: 'food', name: '<img src=x>', kcal: 500, est: true }, ...Array.from({ length: 3 }, () => ({ d: today, t: '18:30', timeUnknown: true, k: 'set', liftName: '沙袋扛走', kg: 30, reps: 1, m: 20, by: 'm' }))], asks: [{ d: today, t: '19:00', k: 'food', name: '湘菜' }], miss: [{ text: '卧推做了几组', why: '没写次数、时间或距离' }] }];
  const C = ctx(s, { imp: { paste: true, sources, batch: { ids: new Set(), gone: [], had: new Set() } } }), p = clean(V.importer(C, S.planImport(s, sources, {})));
  assert.ok(!p.includes('<img src=x>'));
  for (const x of ['湘菜', '卧推做了几组', '30 kg × 20 米', '3 组', '>4</b> 条已入账', '撤回', '千卡，估']) assert.ok(p.includes(x), x);
});
