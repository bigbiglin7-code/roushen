import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';
import * as V from '../js/pages.js';
import { toStr } from '../js/ui.js';

const D = '2026-12-10', today = '2026-12-12', ON = [{ from: '2026-12-10', at: 12 }];
const base = { name: '测试', sex: 'm', birthYear: 1996, cm: 175, startKg: 70, targetKg: null, goal: 'keep', activity: 1.2, startDate: '2026-12-08' };
const eat = (t, kcal, x = {}) => ({ d: D, k: 'food', t, name: '牛肉饭', kcal, ...x });
const mk = (recs, p = {}, days = {}) => S.cleanState({ ...S.emptyState(), profile: { ...base, win: ON, ...p }, recs, days });
const day = (recs, p, days, now = today) => E.buildMarket(mk(recs, p, days), now).by.get(D);
const FULL = E.maxPoints('keep', 'food'), food = (x) => x.parts.food / (x.prev / 1000);
const diff = (recs, p) => +(food(day(recs, p)) - food(day(recs, { win: undefined }))).toFixed(3);

test('16+8：守住固定加一成，吃多吃少一样，窗口外吃扣两成，一天只扣一次', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.002, `${a} ${b}`);
  assert.equal(day([eat('12:00', 800), eat('20:00', 800)]).win.state, 'kept'); near(diff([eat('12:00', 800), eat('20:00', 800)]), FULL * E.WIN.bonus);
  const q = day([]).budget; for (const kcal of [1500, q]) near(diff([eat('12:00', kcal)]), FULL * E.WIN.bonus); // 吃得少的不能多加
  for (const l of [[eat('08:00', 400), eat('13:00', 1300)], [eat('13:00', 1600), eat('21:30', 200)], [eat('13:00', 1600), eat('21:30', 100), eat('23:00', 100)], [eat('13:00', 1600), eat('01:30', 100)]]) { assert.equal(day(l).win.state, 'broke'); near(diff(l), -FULL * E.WIN.cost); }
  assert.deepEqual([day([eat('08:00', 400), eat('13:00', 1300)]).win.side, day([eat('13:00', 1600), eat('21:30', 200)]).win.t], ['early', '21:30']);
});

test('16+8：不能逼人饿着。没吃够时补一顿不算破窗，吃得太少的日子不看窗口', () => {
  const late = [eat('13:00', 900), eat('21:30', 800)]; assert.equal(day(late).win.state, 'excused'); assert.equal(diff(late), 0);
  const low = [eat('08:00', 400), eat('13:00', 500)]; assert.equal(day(low).win.state, 'low'); assert.equal(diff(low), 0);
  const starved = (win) => day([eat('08:00', 400)], { win }, { [D]: { under: 'starved' } }); assert.equal(starved(ON).c, starved(undefined).c); assert.ok(starved(ON).fused);
  const fast = (win) => day([eat('13:00', 950)], { win, fast52: true }); assert.ok(fast(ON).fast); assert.equal(fast(ON).c, fast(undefined).c);
});

test('16+8：没写几点吃的不加不扣；黑咖啡不算开吃', () => {
  const blank = [eat('13:00', 1000), eat('19:00', 700, { timeUnknown: true })]; assert.deepEqual([day(blank).win.state, day(blank).win.none, diff(blank)], ['blank', 1, 0]);
  assert.equal(day([eat('08:00', 10, { name: '美式咖啡' }), eat('13:00', 1600)]).win.state, 'kept');
});

test('16+8：当天没过完不先发奖；只从打开那天算，换时间、关掉都不动以前的', () => {
  const l = [eat('13:00', 1600)], live = day(l, {}, {}, D); assert.equal(live.win.state, null); assert.equal(live.c, day(l, { win: undefined }, {}, D).c);
  const after = [{ from: '2026-12-11', at: 12 }]; assert.equal(day(l, { win: after }).win, null); assert.equal(day(l, { win: after }).c, day(l, { win: undefined }).c);
  assert.equal(day(l, { win: E.setWin(ON, today, null) }).c, day(l).c); assert.equal(day(l, { win: E.setWin(ON, today, 8) }).c, day(l).c);
  assert.deepEqual(E.setWin(undefined, D, null), []); assert.deepEqual(E.setWin(ON, today, 12), ON); assert.deepEqual(E.setWin(ON, D, null), []);
  assert.deepEqual(E.setWin([...ON, { from: today, at: 8 }], today, 12), ON);
});

test('16+8：没开的人一分不差；存下来再读还在，坏数据丢掉', () => {
  const l = [eat('08:00', 400), eat('21:30', 1500)]; assert.equal(day(l, { win: undefined }).win, null);
  const s = mk(l, { win: [...ON, { from: today, at: null }, { from: 'x', at: 9 }, { from: today, at: 99 }, null] });
  assert.deepEqual(s.profile.win, [...ON, { from: today, at: null }]); assert.deepEqual(S.readBackup(S.backupText(s)).profile.win, s.profile.win);
  assert.equal('win' in S.cleanState({ profile: { ...base, win: 'yes' } }).profile, false);
});

test('16+8：未满 18 岁和偏瘦的不能开，中途变瘦也自动不算', () => {
  assert.match(E.profileProblem({ ...base, win: ON, birthYear: 2010 }, today), /未满 18/); assert.match(E.profileProblem({ ...base, win: ON, startKg: 55 }, today), /偏瘦/);
  assert.equal(E.profileProblem({ ...base, win: ON }, today), ''); assert.equal(E.profileProblem({ ...base, birthYear: 2010, win: E.setWin(ON, today, null) }, today), '');
  assert.equal(day([eat('08:00', 1600)], { startKg: 55 }).win, null);
});

test('16+8：交易页各种情况都写得出来，不夸饿肚子', () => {
  const page = (recs, hour, now = D, p) => { const s = mk(recs, p), m = E.buildMarket(s, now); return toStr(V.trade({ s, m, day: m.by.get(D), today: now, date: D, hour, mask: false, ui: { fold: {}, buy: {} }, kind: () => 'open', say: () => '话', vars: () => ({}), lift: () => ({}), sleepKind: () => 'mid' })); };
  for (const [recs, hour, want] of [[[], 10.5, /还没开窗，12:00 开始吃，还有 1 小时 30 分/], [[eat('13:00', 700)], 18, /20:00 关窗，还剩 2 小时/], [[eat('13:00', 700)], 21, /还没吃够 1500 千卡。先去吃/], [[eat('13:00', 1700)], 21, /明天 12:00 再开/], [[eat('08:00', 300)], 13, /开窗前就吃了/]]) { const x = page(recs, hour); assert.match(x, want); assert.doesNotMatch(x, /undefined|NaN/); }
  assert.match(page([eat('13:00', 1700)], null, today), /守住了/); assert.match(page([eat('13:00', 1700), eat('22:00', 300)], null, today), /窗口外吃了东西/);
  assert.doesNotMatch(page([eat('13:00', 1700)], 21, D, { win: undefined }), /16\+8/);
});
