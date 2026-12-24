import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as V from '../js/pages.js';
import { emptyState } from '../js/store.js';
import { toStr } from '../js/ui.js';

test('持仓页在每种目标下都能打开，称过没称过、打不打码都行', () => {
  const today = '2026-02-20', weights = [{ d: '2026-02-03', kg: 70.2, fat: 22.4 }, { d: '2026-02-18', kg: 69.8, fat: 21.3 }];
  for (const [goal, targetKg] of [['cut', 65], ['bulk', 75], ['bulk', null], ['recomp', null], ['keep', null], ['perform', null]]) for (const list of [[], weights.slice(0, 1), weights]) for (const mask of [false, true]) {
    const s = emptyState();
    s.profile = { name: '测试', sex: 'm', birthYear: 1996, cm: 175, startKg: 70, targetKg, goal, activity: 1.2, startDate: '2026-02-01' };
    s.recs = list.map((w, i) => ({ id: 'w' + i, k: 'weight', t: '08:00', ...w }));
    const m = E.buildMarket(s, today);
    const page = toStr(V.position({ s, m, today, date: today, mask, hour: 12, pos: E.position(s, m), say: () => '', vars: () => ({}) }));
    assert.match(page, /持仓/); assert.doesNotMatch(page, /undefined|NaN|null/, `${goal} ${list.length}`);
    if (mask && list.length) assert.doesNotMatch(page, /69\.8|70\.2|21\.3|22\.4|14\.9|54\.9/);
  }
});

test('开户页列出每个目标的体重、脂肪、肌肉各往哪走；只有减脂和增肌要填目标体重', () => {
  const s = emptyState();
  for (const [goal, g] of Object.entries(E.GOALS)) {
    assert.equal(g.way.length, 3); assert.equal(Object.values(g.weights).reduce((a, b) => a + b), 100, goal);
    const page = toStr(V.open({ s, demo: false, ui: { form: { goal, sex: 'm', activity: 1.2 }, heat: 2, pending: null }, hello: () => '', formPreview: () => null, say: () => '' }));
    for (const x of Object.values(E.GOALS)) assert.ok(page.includes(`<b>${x.name}</b>`));
    assert.equal(page.includes('name="targetKg"'), goal === 'cut' || goal === 'bulk', goal);
    assert.doesNotMatch(page, /undefined|NaN/);
  }
});
