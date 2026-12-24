import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';

const profile = { sex: 'm', cm: 178, birthYear: 1998, startKg: 88, targetKg: 76, goal: 'cut', startDate: '2026-12-01', activity: 1.2 };
const mk = (recs, days = {}, p = {}) => ({ profile: { ...profile, ...p }, recs: recs.map((r, i) => ({ id: 'r' + i, ...r })), days, lifts: [{ id: 'squat', name: '深蹲' }, { id: 'pull', name: '引体向上', bw: true }] });

test('日期跨月跨年和星期', () => {
  assert.equal(E.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(E.addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(E.dayDiff('2026-12-01', '2026-12-22'), 21);
  assert.equal(E.mondayOf('2026-12-27'), '2026-12-21');
});

test('界面稿里的额度：82.4 公斤对应 2162 和 1712', () => {
  const e = E.energy(profile, 82.4, '2026-12-22');
  assert.deepEqual([e.burn, e.quota, e.fuse], [2162, 1712, 1500]);
});

test('额度永远不低于熔断线；到目标体重后不再制造缺口', () => {
  const small = { ...profile, sex: 'f', cm: 155, birthYear: 1970, targetKg: 45 };
  assert.ok(E.energy(small, 48, '2026-12-22').quota >= 1200);
  const e = E.energy(profile, 76, '2026-12-22');
  assert.equal(e.quota, e.burn);
});

test('目标体重不能低于健康下限，未成年不能减脂', () => {
  assert.match(E.profileProblem({ ...profile, targetKg: 50 }, '2026-12-22'), /最低 58.7/);
  assert.match(E.profileProblem({ ...profile, birthYear: 2010 }, '2026-12-22'), /未满 18/);
  assert.equal(E.profileProblem(profile, '2026-12-22'), '');
});

test('吃得少不会比吃够得分高，超额扣得更狠', () => {
  const f = (k) => E.foodPoints(k, 1700, 7);
  assert.ok(f(600) < f(1700));
  assert.equal(f(1700), 7);
  assert.ok(f(1700) - f(2160) > 9);
  assert.ok(f(9000) >= -14 && f(9000) < -13.9);
  assert.ok(E.foodPoints(1710, 2053, 3.5) - E.foodPoints(2170, 2053, 3.5) > 4); // 界面稿那份炸鸡
});

test('睡眠决定开盘：7 小时以上高开，6 到 7 平开，不到 6 低开', () => {
  assert.ok(E.sleepPoints(7.7, 4) > 0);
  assert.equal(E.sleepPoints(6.5, 4), 0);
  assert.ok(E.sleepPoints(5.9, 4) < 0);
  assert.equal(E.sleepHours({ bed: '23:08', up: '06:58' }).toFixed(2), '7.83');
  assert.equal(E.sleepHours({ bed: '01:00', up: '06:30' }), 5.5);
});

test('掉秤过快不给高分', () => {
  assert.ok(E.weightPoints('cut', 82, 82.4, 76, 5) > E.weightPoints('cut', 79, 82.4, 76, 5));
  assert.ok(E.weightPoints('cut', 83, 82.4, 76, 5) < 0);
  assert.equal(E.weightPoints('cut', 83, null, 76, 5), 0);
});

test('一天的走势：开高低收、分项加总和收盘一致', () => {
  const m = E.buildMarket(mk([
    { d: '2026-12-01', k: 'weight', t: '07:20', kg: 88 },
    { d: '2026-12-02', k: 'sleep', bed: '23:00', up: '07:00' },
    { d: '2026-12-02', k: 'food', t: '12:00', name: '牛肉面', kcal: 700 },
    { d: '2026-12-02', k: 'food', t: '21:30', name: '炸鸡', kcal: 2500 },
  ]), '2026-12-02');
  const t = m.today;
  assert.equal(t.prev, 1000);
  assert.equal(t.o, 1002);
  assert.ok(t.h > t.o && t.l === t.c && t.c < t.o);
  const sum = Object.values(t.parts).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - (t.c - t.prev)) < 1e-9);
  assert.ok(t.left < 0);
});

test('没记录就停牌，不扣分也不熔断', () => {
  const m = E.buildMarket(mk([{ d: '2026-12-01', k: 'food', t: '12:00', name: '饭', kcal: 1800 }]), '2026-12-05');
  assert.equal(m.days.length, 5);
  assert.ok(m.days[2].halted && m.days[2].c === m.days[1].c);
});

test('吃太少先问一句：确认挨饿才熔断，忘了记不扣分', () => {
  const rec = [{ d: '2026-12-01', k: 'food', t: '12:00', name: '苹果', kcal: 95 }];
  assert.ok(E.buildMarket(mk(rec), '2026-12-02').days[0].ask);
  const starved = E.buildMarket(mk(rec, { '2026-12-01': { under: 'starved' } }), '2026-12-02').days[0];
  assert.ok(starved.fused && !starved.ask);
  assert.equal(starved.c, 980);
  const forgot = E.buildMarket(mk(rec, { '2026-12-01': { under: 'forgot' } }), '2026-12-02').days[0];
  assert.equal(forgot.c, 1000);
  // 当天还没过完，不追问
  assert.ok(!E.buildMarket(mk(rec), '2026-12-01').today.ask);
});

test('训练：回款加进额度，第二次破纪录才算新高', () => {
  const s = mk([
    { d: '2026-12-01', k: 'set', t: '18:00', lift: 'squat', kg: 97.5, reps: 5 },
    { d: '2026-12-02', k: 'set', t: '18:00', lift: 'squat', kg: 100, reps: 5 },
  ]);
  const m = E.buildMarket(s, '2026-12-02');
  assert.equal(m.days[0].prs.length, 0);
  assert.deepEqual(m.days[1].prs, ['squat']);
  assert.equal(m.today.budget, m.today.quota + m.today.burn);
  const h = E.liftHistory(s, m, 'squat');
  assert.equal(h.last.v.toFixed(1), '116.7');
  assert.equal(h.chg.toFixed(1), '2.9');
  assert.ok(h.ath);
});

test('自重动作把体重算进去', () => {
  const s = mk([{ d: '2026-12-01', k: 'set', t: '18:00', lift: 'pull', kg: 0, reps: 6 }]);
  assert.equal(E.liftHistory(s, E.buildMarket(s, '2026-12-01'), 'pull').last.v.toFixed(1), (88 * 1.2).toFixed(1));
});

test('周 K 开盘接上周收盘', () => {
  const w = E.weeklyValues([{ d: '2026-12-01', v: 88 }, { d: '2026-12-05', v: 87.4 }, { d: '2026-12-08', v: 87.9 }]);
  assert.equal(w.length, 2);
  assert.equal(w[1].o, 87.4);
  assert.equal(w[1].c, 87.9);
});

test('仓位：浮盈、进度、预计周数', () => {
  const recs = Array.from({ length: 15 }, (_, i) => ({ d: E.addDays('2026-12-01', i), k: 'weight', t: '07:00', kg: 88 - i * 0.1 }));
  const s = mk(recs), pos = E.position(s, E.buildMarket(s, '2026-12-15'));
  assert.equal(pos.profit.toFixed(1), '1.4');
  assert.equal(pos.perWeek.toFixed(1), '-0.7');
  assert.equal(pos.weeks, 16);
});

test('身体重组：体重稳住拿一半，脂肪换成肌肉再加分，换反了扣分', () => {
  const day = (now) => { const x = E.buildMarket(mk([{ d: '2026-12-15', k: 'weight', t: '07:00', kg: 70, fat: 20 }, { d: '2026-12-20', k: 'weight', t: '07:00', ...now }], {}, { goal: 'recomp', targetKg: null, startKg: 70 }), '2026-12-22').by.get('2026-12-20'); return +(x.parts.weight / x.prev * 1000).toFixed(6); };
  assert.equal(day({ kg: 70 }), 1, '没记体脂率，只看体重稳不稳');
  assert.equal(day({ kg: 70, fat: 20 }), 1);
  assert.equal(day({ kg: 70, fat: 18.5 }), 2, '脂肪少一公斤、肌肉多一公斤，满分');
  assert.equal(day({ kg: 70, fat: 21.5 }), 0);
  assert.ok(day({ kg: 72, fat: 22 }) < -1, '体重脂肪一起涨');
  assert.ok(day({ kg: 68, fat: 20 }) < 0, '掉太快不算重组');
});

test('练表现不给体重打分；重组不让未成年和偏瘦的人少吃', () => {
  const m = E.buildMarket(mk([{ d: '2026-12-15', k: 'weight', t: '07:00', kg: 70 }, { d: '2026-12-20', k: 'weight', t: '07:00', kg: 75 }], {}, { goal: 'perform', targetKg: null }), '2026-12-22');
  assert.ok(m.days.every((d) => d.parts.weight === 0));
  const p = { ...profile, goal: 'recomp', targetKg: null }, gap = (x, kg) => { const e = E.energy({ ...p, ...x }, kg, '2026-12-22'); return e.burn - e.quota; };
  assert.deepEqual([gap({}, 80), gap({ birthYear: 2010 }, 80), gap({}, 57)], [150, 0, 0]);
});

test('脂肪和去脂体重的变化取头尾各几次的平均', () => {
  const recs = [22, 21.6, 21, 20.4, 20, 19.6].map((fat, i) => ({ d: `2026-12-${10 + i * 2}`, k: 'weight', t: '07:00', kg: 70, fat }));
  const s = mk(recs, {}, { goal: 'recomp', targetKg: null, startKg: 70 }), b = E.position(s, E.buildMarket(s, '2026-12-22')).body;
  assert.deepEqual([b.n, b.pct, b.dFat.toFixed(2), b.dLean.toFixed(2)], [6, 19.6, '-1.07', '1.07']);
  assert.equal(E.position(mk([]), E.buildMarket(mk([]), '2026-12-22')).body, null);
});
