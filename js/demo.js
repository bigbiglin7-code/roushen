// 演示账户：编出来的 72 天，只在内存里，不会写进你的账本。
import { addDays, weekday } from './engine.js';
import { emptyState } from './store.js';

// 演示用的营养，编的。顺序：蛋白、碳水、脂肪、纤维、糖、钠、咖啡因、钙、铁、锌、镁、钾、维 A、维 C、维 D、B12
const KEYS = ['prot', 'carb', 'lip', 'fib', 'sug', 'na', 'caf', 'ca', 'fe', 'zn', 'mg', 'k', 'va', 'vc', 'vd', 'b12'];
const EAT = {
  豆浆肉包: [18, 56, 14, 4, 8, 720, 0, 70, 3.2, 2.1, 60, 420, 20, 1, 0.2, 0.4], 煎饼果子: [15, 60, 20, 3, 5, 980, 0, 80, 3, 1.6, 45, 300, 90, 4, 1, 0.5], 煮鸡蛋: [13, 1.5, 10, 0, 0.5, 130, 0, 56, 1.8, 1.3, 12, 130, 230, 0, 2, 0.9], 燕麦: [10, 52, 6, 8, 1, 6, 0, 45, 3.6, 2.8, 120, 300, 0, 0, 0, 0],
  米饭套餐: [28, 78, 21, 5, 6, 1150, 0, 90, 4, 3.5, 70, 700, 120, 25, 0.4, 0.9], 牛肉面: [30, 82, 18, 4, 5, 1800, 0, 80, 5.2, 5, 60, 600, 40, 8, 0.1, 2.1], 黄焖鸡米饭: [36, 80, 25, 3, 6, 1650, 0, 60, 3.4, 3, 65, 720, 60, 12, 0.3, 0.6], 麻辣烫: [26, 60, 28, 7, 7, 2100, 0, 190, 5, 3.2, 90, 880, 210, 38, 0.2, 0.7],
  鸡胸沙拉: [42, 30, 20, 7, 8, 620, 0, 110, 2.6, 1.9, 75, 890, 340, 46, 0.3, 0.5], 家常饭菜: [30, 74, 22, 7, 7, 1200, 0, 140, 4.6, 3.8, 85, 860, 260, 48, 0.5, 1], 清蒸鱼: [44, 18, 19, 3, 3, 760, 0, 95, 2, 1.7, 70, 820, 90, 18, 6, 3.2],
  全脂拿铁: [9, 15, 10, 0, 14, 120, 150, 300, 0.2, 1.1, 36, 420, 90, 0, 0.4, 1.1], 香蕉: [1.3, 27, 0.4, 3, 14, 1, 0, 6, 0.3, 0.2, 32, 420, 4, 10, 0, 0], 酸奶: [6, 19, 5, 0, 17, 85, 0, 200, 0.1, 0.9, 19, 260, 45, 1, 0.1, 0.6],
  火锅: [48, 40, 66, 7, 8, 2900, 0, 210, 7, 7.5, 110, 1300, 260, 40, 0.5, 3], 珍珠奶茶: [5, 72, 13, 1, 48, 130, 60, 120, 0.6, 0.5, 20, 200, 30, 0, 0.1, 0.3], 烧烤: [42, 38, 47, 3, 6, 1900, 0, 60, 5, 6.4, 70, 760, 40, 8, 0.3, 2.4], 炸鸡: [28, 24, 28, 1, 1, 980, 0, 30, 1.6, 2, 32, 320, 30, 1, 0.2, 0.4],
  美式: [0.6, 2, 0, 0, 0, 10, 150, 10, 0.1, 0, 15, 180, 0, 0, 0, 0], 苹果: [0.5, 25, 0.3, 4, 19, 2, 0, 11, 0.2, 0.1, 9, 195, 5, 8, 0, 0], 酸奶加坚果: [12, 26, 16, 3, 18, 90, 0, 230, 1.2, 1.8, 80, 430, 45, 2, 0.1, 0.6],
};
const eat = (name, k = 1) => { const [prot, ...rest] = EAT[name].map((v) => Math.round(v * k * 10) / 10); return { prot, nu: Object.fromEntries(rest.map((v, i) => [KEYS[i + 1], v])) }; };

export function demoState(today) {
  let seed = 20261222;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)];
  const s = emptyState(), N = 72, recs = [], add = (d, r) => recs.push({ id: `demo${recs.length}`, d, ...r });
  s.uid = 'demo';
  s.profile = { name: '炸鸡路营业部', sex: 'm', birthYear: Number(today.slice(0, 4)) - 28, cm: 178, startKg: 88, targetKg: 76, goal: 'cut', startDate: addDays(today, -N), activity: 1.2 };
  const meals = { am: [['豆浆肉包', 420], ['煎饼果子', 480], ['煮鸡蛋', 150], ['燕麦', 300]], noon: [['米饭套餐', 620], ['牛肉面', 620], ['黄焖鸡米饭', 700], ['麻辣烫', 600]], pm: [['鸡胸沙拉', 480], ['家常饭菜', 620], ['清蒸鱼', 420], ['米饭套餐', 560]], snack: [['全脂拿铁', 190], ['香蕉', 105], ['酸奶', 150]], bad: [['火锅', 950], ['珍珠奶茶', 430], ['烧烤', 750], ['炸鸡', 460]] };
  let kg = 88;
  for (let i = N; i > 0; i--) {
    const d = addDays(today, -i), p = (N - i) / N, starve = i === 10, tired = i === 4, slack = !starve && (tired || rnd() < 0.24);
    if (i !== N) kg = 88 - 5.5 * Math.pow(p, 0.94) + (rnd() - 0.5) * 0.7 + (i > 34 && i < 40 ? 0.7 : 0);
    if (i === N || rnd() < 0.86) add(d, { k: 'weight', t: '07:20', kg: +kg.toFixed(1) });
    const h = tired ? 5.9 : starve ? 6.83 : +(6.1 + rnd() * 1.9).toFixed(2);
    add(d, { k: 'sleep', bed: tired ? '01:10' : '23:20', up: '07:00', h });
    if (starve) { add(d, { k: 'food', t: '13:00', name: '鸡胸沙拉', kcal: 480, ...eat('鸡胸沙拉') }); add(d, { k: 'food', t: '19:00', name: '苹果', kcal: 95, ...eat('苹果') }); s.days[d] = { under: 'starved' }; continue; }
    let ate = 0;
    for (const [slot, t] of [['am', '08:10'], ['noon', '12:25'], ['pm', '19:20']]) { const [name, kcal] = pick(meals[slot]); ate += kcal; add(d, { k: 'food', t, name, kcal, ...eat(name) }); }
    if (ate < 1540) add(d, { k: 'food', t: '16:30', name: '酸奶加坚果', ...((kcal) => ({ kcal, ...eat('酸奶加坚果', kcal / 295) }))(1540 - ate + Math.round(rnd() * 120)) });
    else if (rnd() < 0.4) { const [name, kcal] = pick(meals.snack); add(d, { k: 'food', t: '15:40', name, kcal, ...eat(name) }); }
    if (slack) { const [name, kcal] = pick(meals.bad); add(d, { k: 'food', t: '21:40', name, kcal, ...eat(name) }); }
    if (i < 27 && i % 3 === 0) add(d, { k: 'food', t: '15:20', name: '美式', kcal: 10, ...eat('美式') });
    const w = weekday(d), up = (from, to) => Math.round((from + (to - from) * p) / 2.5) * 2.5;
    if (w === 2 || w === 5) for (let k = 0; k < 4; k++) add(d, { k: 'set', t: `18:${35 + k * 4}`, lift: 'squat', kg: k ? up(70, 97.5) : 60, reps: k ? 5 : 8 });
    if (w === 4) for (let k = 0; k < 4; k++) add(d, { k: 'set', t: `18:${35 + k * 4}`, lift: 'bench', kg: k ? up(60, 75) : 40, reps: k ? 5 : 8 });
    if (w === 0 && rnd() < 0.8) add(d, { k: 'cardio', t: '17:00', name: pick(['跑步', '爬楼']), met: 7.5, min: 30 });
  }
  const t = today;
  add(t, { k: 'sleep', bed: '23:08', up: '07:00', h: 7.7 });
  add(t, { k: 'weight', t: '07:20', kg: 82.4 });
  for (const [h, name, kcal] of [['08:10', '豆浆肉包', 420], ['12:25', '牛肉面', 620], ['15:40', '全脂拿铁', 190], ['20:05', '鸡胸沙拉', 480], ['21:30', '炸鸡', 460]]) add(t, { k: 'food', t: h, name, kcal, ...eat(name) });
  [[60, 8], [80, 5], [100, 5], [100, 5], [100, 5]].forEach(([w, reps], k) => add(t, { k: 'set', t: `18:${35 + k * 4}`, lift: 'squat', kg: w, reps }));
  add(t, { k: 'cardio', t: '19:10', name: '爬楼', met: 6.8, min: 30 });
  s.recs = recs;
  s.friends = [['撸铁路营业部', 1263.5, 3.12], ['早睡街营业部', 1148, 2.67], ['奶茶巷营业部', 1021.4, -0.73], ['夜宵城营业部', 968.2, -1.95]].map(([seat, idx, p7], i) => ({ id: 'demo-f' + i, seat, idx, p7, d: today }));
  return s;
}
