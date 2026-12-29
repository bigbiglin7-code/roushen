import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as V from '../js/pages.js';
import { toStr } from '../js/ui.js';
import { demoState } from '../js/demo.js';
import { emptyState } from '../js/store.js';

const today = '2026-12-29';
const ctx = (s, ui = {}, mask = false) => {
  const m = E.buildMarket(s, today);
  return { s, m, pos: E.position(s, m), today, date: today, clock: '20:00', hour: 20, mask, day: m.today, say: () => '说一句', vars: () => ({}), kind: () => 'good', bannerKind: () => 'good', sleepKind: () => 'good', lift: (id) => s.lifts.find((l) => l.id === id) || { name: id }, ui: { tab: 'line', set: {}, k: { n: {}, off: 0, sub: 'vol' }, ...ui } };
};
const fresh = () => ({ ...emptyState(), profile: { name: 'x', sex: 'm', birthYear: 1996, cm: 175, startKg: 80, targetKg: 72, goal: 'cut', activity: 1.2, startDate: today } });
const clean = (h) => { const t = toStr(h); assert.doesNotMatch(t, /NaN|undefined|Infinity|\[object/); return t; };

test('每种图、每种副图都画得出来，刚开户一条没记也不出错', () => {
  for (const s of [fresh(), demoState(today)]) for (const tab of ['line', 'five', 'k', 'w', 'm']) for (const sub of ['vol', 'macd', 'kdj']) clean(V.home(ctx(s, { tab, k: { n: {}, off: 0, sub } })));
});

test('日 K 往回翻、缩放都有边界，翻到头不会空', () => {
  const s = demoState(today), T = E.buildMarket(s, today).days.length, view = (n, off) => V.kView(ctx(s, { tab: 'k', k: { n: { k: n }, off, sub: 'vol' } }));
  assert.equal(view(20, 0).bars.at(-1).d, today);
  const far = view(20, 9999); assert.equal(far.from, 0); assert.equal(far.bars.length, 20);
  assert.equal(view(1, 0).bars.length, 10); assert.equal(view(9999, 5).bars.length, T); assert.equal(view(9999, 5).off, 0);
  assert.equal(view(20, 3).bars.at(-1).d, E.addDays(today, -3));
});

test('周 K、月 K 的涨跌跟上一根收盘比，吃的练的加起来', () => {
  const { days } = E.buildMarket(demoState(today), today);
  for (const l of [E.weekly(days), E.monthly(days)]) {
    l.forEach((b, i) => { if (i) assert.equal(b.prev, l[i - 1].c); assert.ok(b.h >= Math.max(b.o, b.c) && b.l <= Math.min(b.o, b.c)); });
    assert.equal(l.reduce((a, b) => a + b.intake, 0), days.reduce((a, d) => a + d.intake, 0));
    assert.equal(l.at(-1).c, days.at(-1).c);
  }
});

test('MACD、KDJ：一直平就是零和五十，一直涨就朝上', () => {
  const flat = Array.from({ length: 30 }, () => ({ h: 100, l: 100, c: 100 })), rise = Array.from({ length: 30 }, (_, i) => ({ h: 101 + i, l: 99 + i, c: 100 + i }));
  assert.deepEqual(E.macd(flat).at(-1), { dif: 0, dea: 0, bar: 0 }); assert.equal(Math.round(E.kdj(flat).at(-1).j), 50);
  assert.ok(E.macd(rise).at(-1).dif > 0); assert.ok(E.kdj(rise).at(-1).k > 80);
});

test('连涨天数：没记的日子跳过，方向一变就断', () => {
  const d = (pct, halted = false) => ({ pct, halted });
  assert.equal(E.streak([d(-1), d(1), d(0, true), d(2)]), 2); assert.equal(E.streak([d(1), d(-1), d(-2)]), -2); assert.equal(E.streak([d(1), d(0)]), 0); assert.equal(E.streak([]), 0);
});

test('打码时，体重图和盘口都不带数字', () => {
  const s = demoState(today), kgs = new Set(s.recs.filter((r) => r.k === 'weight').map((r) => r.kg.toFixed(1))), page = clean(V.position(ctx(s, {}, true)));
  for (const v of kgs) assert.ok(!page.includes(`>${v}`) && !page.includes(`"${v}"`), v);
  assert.doesNotMatch(page, /data-hi=/);
});
