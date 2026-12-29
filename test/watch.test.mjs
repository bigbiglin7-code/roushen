import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';
import { fromTemplate } from '../js/template.js';

const profile = { name: '测试', sex: 'm', birthYear: 1996, cm: 175, startKg: 70, targetKg: null, goal: 'keep', activity: 1.2, startDate: '2026-12-01' };
const REST = 1649, today = '2026-12-20'; // 10×70 + 6.25×175 − 5×30 + 5，四舍五入
const day = (d, act, extra = '') => ({ d, part: '饮食', data: [`日型 非断食日 · 活动 ${act}${extra}`], said: [] });
const mk = (recs = [], notes = [], p = {}) => S.cleanState({ ...S.emptyState(), profile: { ...profile, ...p }, notes, recs: recs.map((r) => ({ t: '18:00', ...r })) });
const of = (d, ...a) => E.buildMarket(mk(...a), today).by.get(d);
const total = (x) => x.base + x.burn;
const BALL = { d: '2026-12-10', k: 'cardio', name: '足球', min: 80, met: 8, kcal: 800 }, RUN = { d: '2026-12-10', k: 'cardio', name: '跑步', min: 30, met: 9, kcal: 300 };

test('手表活动量：从当天第一行读，写法不同也认，离谱的不要', () => {
  const m = E.watchDays([day('2026-12-01', '1,240 kcal', ' · 步数 12,345'), day('2026-12-02', '约 520 kcal'), day('2026-12-03', '2,092 kJ'), day('2026-12-04', '40 kcal'), day('2026-12-05', '99,999 kcal'), { ...day('2026-12-06', '500 kcal'), part: '训练' }]);
  assert.deepEqual([...m], [['2026-12-01', 1240], ['2026-12-02', 520], ['2026-12-03', 500]]);
  assert.equal(E.watchDays(undefined).size, 0);
});

test('照模板写的月记读进来，额度就按手表算；保存再打开还在', () => {
  const text = '# 饮食与睡眠记录 · 2026 年 12 月\n> 格式：肉身证券模板 1\n\n## 饮食\n\n### 2026-12-10（周四）\n日型：非断食日｜体重：未报｜体脂：未报｜活动：600 kcal｜步数：9,800\n\n| 餐次 | 时间 | 内容 | 热量 | 蛋白 | 脂肪 | 碳水 | 备注 |\n|---|---|---|---:|---:|---:|---:|---|\n| 早餐 | 08:00 | 牛肉面 1 碗 | 600 | 30 | 18 | 80 | |\n';
  const r = fromTemplate(text, today); assert.deepEqual(r.issues, []);
  const s = mk([], r.notes), again = S.readBackup(S.backupText(s));
  for (const x of [s, again]) assert.equal(total(E.buildMarket(x, today).by.get('2026-12-10')), REST + 450);
});

test('没有手表活动量的，跟以前一模一样', () => {
  for (const recs of [[], [RUN], [BALL]]) { const x = of('2026-12-10', recs); assert.deepEqual([x.how, x.base, x.quota], [null, 1979, 1979]); }
});

test('练过的日子：手表里已经含了训练，不重复加；回款照样单列', () => {
  const x = of('2026-12-10', [RUN], [day('2026-12-10', '1,000 kcal')]);
  assert.deepEqual([x.how, x.burn, total(x), x.budget, x.gap], ['watch', 300, REST + 750, x.quota + 300, null]);
  const y = of('2026-12-10', [RUN, { d: '2026-12-10', k: 'food', name: '面', kcal: 2000 }], [day('2026-12-10', '1,000 kcal')]);
  assert.equal(y.gap, REST + 750 - 2000);
});

test('手表比训练还少，说明没戴全，不用它', () => {
  const x = of('2026-12-10', [RUN], [day('2026-12-10', '200 kcal')]);
  assert.deepEqual([x.how, x.base], ['part', 1979]);
});

test('足球用净消耗，不打折；手表含着这场的先扣掉，没记全的按平时估', () => {
  const full = of('2026-12-10', [BALL], [day('2026-12-10', '1,700 kcal')]);
  assert.equal(full.how, 'watch'); assert.ok(Math.abs(total(full) - (REST + 800 + (1700 - 800 / 0.84) * 0.75)) <= 1);
  const less = of('2026-12-10', [BALL], [day('2026-12-10', '1,250 kcal')]); // 踢完就歇着，别处动得少，照手表的算
  assert.deepEqual([less.how, total(less)], ['watch', Math.round(1648.75 + 800 + (1250 - 800 / 0.84) * 0.75)]);
  const part = of('2026-12-10', [BALL], [day('2026-12-10', '520 kcal')]);
  assert.deepEqual([part.how, part.base], ['part', 1979]);
});

test('写明“不含足球”的：不再扣这场球，球赛和手表各算各的', () => {
  const x = of('2026-12-10', [BALL], [day('2026-12-10', '520 kcal（不含足球）', ' · 步数 9,000')]);
  assert.deepEqual([x.how, x.apart, total(x)], ['watch', true, Math.round(1648.75 + 800 + 520 * 0.75)]);
  const y = of('2026-12-10', [BALL, RUN], [day('2026-12-10', '200 kcal（不含足球）')]); // 比同一天的跑步还少，还是没戴全
  assert.equal(y.how, 'part');
  assert.equal(of('2026-12-10', [], [day('2026-12-10', '520 kcal（不含足球）')]).apart, false); // 没有球赛就是普通的一天
});

test('还没有手表数的日子，按以前不训练那几天的中间数估；不够三天不估，也不拿后来的数改旧账', () => {
  const notes = [['2026-12-02', '600 kcal'], ['2026-12-03', '500 kcal'], ['2026-12-04', '700 kcal'], ['2026-12-09', '2,000 kcal']].map((x) => day(...x));
  const m = E.buildMarket(mk([RUN], notes), today), at = (d) => m.by.get(d);
  assert.deepEqual([at('2026-12-01').how, at('2026-12-05').how, at('2026-12-05').base], [null, 'usual', REST + 450]);
  assert.equal(total(at('2026-12-10')), Math.round(1648.75 + (450 + 525) / 2) + 300); // 忘了记训练的那天特别高，不能带偏
  assert.equal(of('2026-12-10', [BALL], notes).how, null); // 踢球那天别处动得少，照旧
});

test('额度再怎么算，也不低于熔断线', () => {
  const x = of('2026-12-10', [], [day('2026-12-10', '120 kcal')], { goal: 'cut', targetKg: 60, startKg: 62, cm: 165 });
  assert.equal(x.how, 'watch'); assert.equal(x.quota, 1500);
});
