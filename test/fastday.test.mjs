import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';
import * as V from '../js/pages.js';
import { kindOf, orderContext } from '../js/roast.js';

const today = '2026-12-17'; // 周四
const profile = { name: '测试', sex: 'm', birthYear: 1996, cm: 175, startKg: 70, targetKg: null, goal: 'recomp', activity: 1.2, startDate: '2026-12-14', fast52: true };
const type = (d, v) => ({ d, part: '饮食', data: [`日型 ${v} · 活动 500 kcal`], said: [] });
const eat = (d, kcal) => ({ d, k: 'food', t: '12:00', name: '鸡胸肉', kcal });
const mk = (recs, notes, p = {}, days = {}) => S.cleanState({ ...S.emptyState(), profile: { ...profile, ...p }, recs, notes, days });
const now = (recs, notes = [type(today, '断食日')], ...a) => E.buildMarket(mk(recs, notes, ...a), today).today;

test('月记里的日型：只认断食日，非断食日不能认错', () => {
  const l = ['断食日', '非断食日', '断食日（5+2）', '恢复日', '未报', '非断食日，明天断食日'].map((v, i) => type(`2026-12-0${i + 1}`, v));
  assert.deepEqual([...E.fastDays(l)], ['2026-12-01', '2026-12-03']);
  assert.equal(E.fastDays(undefined).size, 0);
  assert.equal(E.fastDays([{ ...type(today, '断食日'), part: '训练' }]).size, 0);
});

test('断食日目标 900–1000，剩余按 1000 算，练了也不加；吃够 1500 就是普通的一天', () => {
  const run = { d: today, k: 'cardio', t: '18:00', name: '跑步', min: 30, met: 9, kcal: 300 };
  for (const [kcal, left] of [[470, 530], [950, 50], [1100, -100], [1499, -499]]) { const t = now([eat(today, kcal), run]); assert.deepEqual([t.plan, t.aim, V.leftNow(t)], ['fast', { lo: 900, hi: 1000, left }, left]); }
  const t = now([eat(today, 1500)]); assert.deepEqual([t.plan, t.aim, V.leftNow(t)], ['fast', null, t.left]);
  assert.equal(now([]).aim.left, 1000);
});

test('只改显示：写不写断食日，指数和熔断一分不差', () => {
  const days = ['2026-12-14', '2026-12-15', '2026-12-16', today], other = days.map((d) => type(d, '非断食日')), fast = days.map((d) => type(d, '断食日'));
  for (const p of [{}, { fast52: false }]) for (const list of [[950, 2000, 1000, 1200], [500, 2600, 980, 0], [1000, 1000, 1000, 1000]]) {
    const recs = days.flatMap((d, i) => (list[i] ? [eat(d, list[i])] : [])), [a, b] = [other, fast].map((n) => E.buildMarket(mk(recs, n, p), today).days.map((x) => [x.c, x.quota, x.left, x.fuse, x.fast, x.fused, x.ask, x.gap]));
    assert.deepEqual(a, b);
  }
});

test('不能断食的日子不给断食目标，并说明原因；本来就不能开的人不提', () => {
  const two = [type('2026-12-16', '断食日'), type(today, '断食日')];
  assert.deepEqual([now([eat('2026-12-16', 950), eat(today, 600)], two)].map((t) => [t.plan, t.aim]), [['next', null]]);
  const used = E.buildMarket(mk([eat('2026-12-14', 950), eat('2026-12-15', 2000), eat('2026-12-16', 950), eat('2026-12-17', 2000), eat('2026-12-18', 600)], [type('2026-12-18', '断食日')]), '2026-12-18').today;
  assert.deepEqual([used.plan, used.aim], ['week', null]);
  assert.deepEqual([now([eat(today, 600)], undefined, { fast52: false })].map((t) => [t.plan, t.aim]), [['off', null]]);
  for (const p of [{ birthYear: 2010 }, { startKg: 55 }, { goal: 'bulk' }]) for (const fast52 of [true, false]) { const t = now([eat(today, 600)], undefined, { ...p, fast52 }); assert.deepEqual([t.plan, t.aim], [null, null], JSON.stringify(p)); }
  const forgot = now([eat(today, 600)], undefined, {}, { [today]: { under: 'forgot' } }); assert.deepEqual([forgot.plan, forgot.aim], [null, null]);
});

test('断食日晚上：没吃够 900 催去吃，吃够了不再催', () => {
  const s = mk([eat(today, 600)], [type(today, '断食日')]), order = { name: '酸奶', size: 1, kcal: 100, t: '20:30' };
  const key = (kcal) => { const x = { ...s, recs: [eat(today, kcal)] }; return orderContext(E.buildMarket(x, today).today, order, x, 20.5).key; };
  assert.equal(key(600), 'buy.starving'); assert.notEqual(key(920), 'buy.starving');
  assert.equal(kindOf(now([eat(today, 600)]), 21), 'hungry');
});
