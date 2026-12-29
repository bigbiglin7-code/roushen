// 纯计算：热量、指数、K 线。不碰页面和存储，方便单独测试。
import { NUTRIENTS, MICROS, FAT_BAND, CARB_BAND, KCAL, CAF_GAP, inBand, cafLimit, dailyNeed } from './nutrition.js';

// ---------- 日期 ----------
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
export const hm = (dt) => `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
export function addDays(d, n) {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day + n)).toISOString().slice(0, 10);
}
export const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00Z') - Date.parse(a + 'T00:00Z')) / 864e5);
export const weekday = (d) => new Date(d + 'T00:00Z').getUTCDay(); // 0 周日
export const mondayOf = (d) => addDays(d, -((weekday(d) + 6) % 7));
export const hourOf = (t) => { const [h, m] = (t || '12:00').split(':').map(Number); return h + m / 60; };
// 交易日凌晨 4 点换日：半夜一点的夜宵算前一天的账
export const DAY_START = 4;
export const tradeDate = (now) => ymd(new Date(now.getTime() - DAY_START * 36e5));
export const tradeHour = (t) => { const h = hourOf(t); return h < DAY_START ? h + 24 : h; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = (v) => Math.round(v * 10) / 10;

// ---------- 热量 ----------
// way 是体重、脂肪、肌肉各往哪走，开户时直接列给用户看，免得“保持”说不清保持什么。
// dir 是体重要往哪边走，0 表示不指望它动，也就没有目标体重；band 是每日热量缺口的合理区间。
export const GOALS = {
  cut: { name: '减脂', way: ['降', '降', '守住'], weights: { food: 35, weight: 25, train: 20, sleep: 20 }, delta: -450, dir: -1, band: [300, 700], note: '体重往下走，每天比消耗少吃约 450 千卡。掉得太快多半是水和肌肉，不给高分。' },
  recomp: { name: '身体重组', way: ['不动', '降', '涨'], weights: { food: 25, weight: 20, train: 35, sleep: 20 }, delta: -150, dir: 0, band: [0, 300], note: '增肌减脂一起来：体重基本不动，脂肪换成肌肉。每天只少吃约 150 千卡，训练占分最多。称重时填上体脂率，脂肪降、肌肉涨会另外加分。' },
  bulk: { name: '增肌', way: ['慢涨', '少涨', '涨'], weights: { food: 30, weight: 10, train: 40, sleep: 20 }, delta: 250, dir: 1, band: [-450, -100], note: '体重慢慢往上走，每天比消耗多吃约 250 千卡。涨得太快多半是脂肪，不给高分。' },
  keep: { name: '保持体重', way: ['不动', '不动', '不动'], weights: { food: 25, weight: 25, train: 25, sleep: 25 }, delta: 0, dir: 0, band: [-250, 250], note: '三样都维持现在这样，消耗多少吃多少。打分只看体重稳不稳；想让脂肪降、肌肉涨，选“身体重组”。' },
  perform: { name: '练表现', way: ['不管', '不管', '不管'], weights: { food: 25, weight: 0, train: 50, sleep: 25 }, delta: 0, dir: 0, band: [-250, 250], note: '只看力量、体能和运动成绩。体重照样能记，但不打分；消耗多少吃多少，别饿着练。' },
};
// 蛋白质：按目标给每公斤体重多少克；偏胖的按 BMI 25 的体重算，免得越胖要得越多。用户自己定了就听用户的
const PROT = { cut: 1.8, recomp: 2, bulk: 1.8, keep: 1.4, perform: 1.6 };
export const PROT_SHARE = 0.3; // 占饮食分的三成，满分不变
export const MACRO_SHARE = 0.1; // 碳水、脂肪各占一成。比例合适就拿满，偏了按比例少拿，不会多给
export const protGoal = (p, kg) => p.prot || Math.round(PROT[p.goal] * Math.min(kg, 25 * (p.cm / 100) ** 2) / 5) * 5;
export const PARTS = { food: '饮食', weight: '体重', train: '训练', sleep: '睡眠' };
export const MIN_BMI = 18.5;
export const FUSE_POINTS = 20; // 按 1000 点算的，实际跌昨收的 2%
// 5+2：用户自己打开的例外。每周（周一到周日）最多两天、不能连着、每天不少于 900 千卡，才不算熔断
export const FAST = { min: 900, max: 1000, perWeek: 2 }; // max 只是断食日显示的目标，不参与打分
// 16+8：每天只在 8 小时里吃。profile.win 记着从哪天起几点开窗（at 是 null 就是关了），所以开关、换时间都不动以前的指数
export const WIN = { hours: 8, from: 5, to: 16, sip: 20, bonus: 0.1, cost: 0.2 }; // sip：黑咖啡、无糖茶这点热量不算开吃。守住另加饮食满分的一成，破了扣两成
export const winAt = (p, d) => p.win?.findLast((x) => x.from <= d)?.at ?? null;
export const winFor = (p, kg, d) => (ageOn(p.birthYear, d) >= 18 && bmi(kg, p.cm) >= MIN_BMI ? winAt(p, d) : null);
export const winSide = (at, h) => (h < at ? 'early' : h > at + WIN.hours ? 'late' : null);
export function setWin(list, from, at) {
  const old = (list || []).filter((x) => x.from < from);
  return (old.at(-1)?.at ?? null) === at ? old : [...old, { from, at }];
}
export const canFast = (p, kg, d) => !!p.fast52 && p.goal !== 'bulk' && ageOn(p.birthYear, d) >= 18 && bmi(kg, p.cm) >= MIN_BMI;
export const fuseLine = (sex) => (sex === 'f' ? 1200 : 1500);
export const bmi = (kg, cm) => kg / (cm / 100) ** 2;
export const ageOn = (birthYear, d) => Number(d.slice(0, 4)) - birthYear;
export const bmr = ({ sex, cm }, kg, age) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'f' ? -161 : 5);

// 手表的全天活动量，来自照模板写的月记第一行“活动”。手表多半偏高，打 75 折。
// 足球另有净消耗，不打折；手表活动里含着这场的，先扣掉（手表数约等于净消耗除以 0.84），免得算两遍
export const WATCH = { keep: 0.75, ball: 0.84, min: 100, max: 8000, need: 3, last: 10 };
export function watchDays(notes) {
  const out = new Map();
  for (const x of notes || []) {
    if (x.part !== '饮食') continue;
    const m = x.data.join(' · ').match(/(?:^|· )活动 约?\s?(\d[\d,]*(?:\.\d+)?)\s?(kJ|千焦)?/i), v = m && Number(m[1].replace(/,/g, '')) / (m[2] ? 4.184 : 1);
    if (v >= WATCH.min && v <= WATCH.max) out.set(x.d, Math.round(v));
  }
  return out;
}
// 踢球时没戴手表的，月记会写“500 kcal（不含足球）”：这个数里没有球赛，不用再扣
export const apartDays = (notes) => new Set((notes || []).filter((x) => x.part === '饮食' && /(?:^|· )活动 [^·]*不含(?:足球|球赛|踢球)/.test(x.data.join(' · '))).map((x) => x.d));
// 月记第一行写了“日型：断食日”的日子。只拿来换目标的显示；算不算断食日、怎么打分，还是看实际吃了多少
export function fastDays(notes) {
  const type = (x) => x.data.join(' · ').match(/(?:^|· )日型 ([^·]*)/)?.[1] || '';
  return new Set((notes || []).filter((x) => x.part === '饮食' && /断食日/.test(type(x)) && !/非断食/.test(type(x))).map((x) => x.d));
}
const isBall = (r) => r.k === 'cardio' && r.name.includes('足球');
// 这天除了静息，还动掉多少（含训练）。手表记的比当天的训练还少，说明没戴全，不用它
function moved(act, burn, ball, idle, apart) {
  if (act == null) return null;
  const v = ball ? ball + (apart ? act : act - ball / WATCH.ball) * WATCH.keep : act * WATCH.keep;
  return v >= burn + (ball && !apart ? idle / 2 : 0) ? v : null; // 扣掉球赛后，剩的还不到平时活动的一半，多半是踢球时没戴
}

// idle 是训练以外的日常活动，不给就按“平时活动量”估
export function energy(profile, kg, d, idle = null) {
  const rest = bmr(profile, kg, ageOn(profile.birthYear, d)), burn = Math.round(idle == null ? rest * (profile.activity || 1.2) : rest + idle);
  const fuse = fuseLine(profile.sex);
  // 减脂到目标体重后，自动按“保持体重”算，不再继续扣热量；未成年或本来就偏瘦的，选什么目标都不让少吃
  const goal = GOALS[profile.goal], done = profile.goal === 'cut' && kg <= profile.targetKg;
  const spare = goal.delta < 0 && (ageOn(profile.birthYear, d) < 18 || bmi(kg, profile.cm) < MIN_BMI);
  // 开了 5+2，缺口由那两天出，另外五天按消耗吃，不再两头都少吃
  const fast = canFast(profile, kg, d);
  const want = done || spare || fast && goal.delta < 0 ? 0 : goal.delta;
  const delta = Math.max(want, -0.25 * burn);
  // 不用少吃的时候，合理区间也跟着变成吃够消耗
  return { rest: Math.round(rest), burn, fuse, fast, band: want ? goal.band : GOALS.keep.band, quota: Math.max(Math.round(burn + delta), fuse) };
}

// 开户检查：目标不能低于健康体重下限；未成年不提供减脂
export function profileProblem(p, today) {
  const age = ageOn(p.birthYear, today);
  if (!(p.cm >= 120 && p.cm <= 230)) return '身高要在 120 到 230 厘米之间';
  if (!(p.startKg >= 30 && p.startKg <= 300)) return '体重要在 30 到 300 公斤之间';
  if (!(age >= 12 && age <= 100)) return '年龄要在 12 到 100 岁之间';
  if (p.goal === 'cut' && age < 18) return '未满 18 岁不开减脂仓位，选“身体重组”“增肌”或“保持体重”';
  if (p.fast52 && p.goal !== 'bulk') {
    if (age < 18) return '未满 18 岁不能开 5+2，把它关掉再保存';
    if (bmi(p.startKg, p.cm) < MIN_BMI) return '你现在偏瘦（BMI 低于 18.5），不能开 5+2，把它关掉再保存';
  }
  if (winAt(p, today) != null) {
    if (age < 18) return '未满 18 岁不能开 16+8，把它关掉再保存';
    if (bmi(p.startKg, p.cm) < MIN_BMI) return '你现在偏瘦（BMI 低于 18.5），不能开 16+8，把它关掉再保存';
  }
  if (p.prot && !(p.prot >= 30 && p.prot <= 400)) return '每日蛋白目标要在 30 到 400 克之间，不填就按体重算';
  if (p.caf && !(p.caf >= 20 && p.caf <= 1000)) return '咖啡因上限要在 20 到 1000 毫克之间，不填就按 400 算';
  if (p.goal === 'cut') {
    if (!(p.targetKg > 0)) return '填一个止盈体重';
    const floor = Math.ceil(MIN_BMI * (p.cm / 100) ** 2 * 10) / 10;
    if (p.targetKg < floor) return `止盈体重最低 ${floor} 公斤，再低就不是减脂，是退市`;
    if (p.targetKg >= p.startKg) return '止盈体重要比现在的体重低';
  }
  return '';
}

// ---------- 训练 ----------
export const STRENGTH_MET = 4; // 已扣除静息消耗
export const SET_MINUTES = 3;
export const oneRM = (kg, reps) => (reps <= 1 ? kg : kg * (1 + Math.min(reps, 12) / 30));
// 自重动作的 kg 是额外加的重量，负数表示器械辅助
export const setLoad = (rec, lift, bodyKg) => Math.max(0, (lift && lift.bw ? bodyKg : 0) + rec.kg);
// 一组的“股价”：默认按估算最大重量；by 是 reps、sec、m 的动作按次数、秒数、米数。写法对不上的那组没有价，不进走势
export function setValue(rec, lift, bodyKg) {
  if (lift?.by === 'reps') return rec.sec || rec.m ? null : rec.reps;
  if (lift?.by) return rec[lift.by] ?? null;
  const load = setLoad(rec, lift, bodyKg);
  return load > 0 ? oneRM(load, rec.reps) : null; // 没写重量的那组没有价，不能算成跌到零
}
// 不按重量算价的动作，加重了也算新高
export const beats = (now, old, lift) => now.v > old.v + 0.05 || !!lift?.by && now.kg > old.kg + 0.05;
export function burnOf(rec, bodyKg) {
  if (rec.k === 'set') return STRENGTH_MET * bodyKg * Math.max(SET_MINUTES, rec.sec ? rec.sec / 60 + 1 : 0) / 60;
  if (rec.k === 'cardio') return rec.kcal ?? Math.max(0, rec.met - 1) * bodyKg * rec.min / 60;
  return 0;
}
// 只写了时长的睡眠，cleanRec 会补上 23:30 到 07:00 占位，不能当成真的上床时间
export const bedKnown = (rec) => !(rec.h > 0 && rec.bed === '23:30' && rec.up === '07:00');
export function sleepHours(rec) {
  if (rec.h > 0) return rec.h;
  const v = hourOf(rec.up) - hourOf(rec.bed);
  return v <= 0 ? v + 24 : v;
}

// ---------- 打分 ----------
const SCALE = 0.1; // 每 1% 权重对应的单日最高点数，四项全满一天约涨 1%
export const maxPoints = (goal, part) => GOALS[goal].weights[part] * SCALE;

// 额度内吃到多少拿多少分，吃少了不会多拿；一超额就重扣，超一成基本扣光，封底是满分的两倍
export function foodPoints(total, budget, max) {
  const inside = Math.min(total, budget), outside = Math.max(0, total - budget);
  return max * (inside / budget) - 3 * max * (1 - Math.exp(-outside / (0.08 * budget)));
}
export function sleepPoints(h, max) {
  if (h >= 7) return max * (h > 9.5 ? 0.5 : clamp(h - 6.5, 0.5, 1));
  if (h >= 6) return 0;
  return -max * clamp(0.4 + (6 - h) * 0.3, 0.4, 1);
}
// 记过体脂率，就能把体重拆成脂肪和去脂体重
export const splitBody = (w) => ({ fat: w.kg * w.fat / 100, lean: w.kg * (1 - w.fat / 100) });
// shift：和最近 28 天的平均比，脂肪和去脂体重各变了多少公斤，没记体脂率就是 null
// fast：一周掉多少（占体重的比例）算太快
export function weightPoints(goal, kg, ref, targetKg, max, shift = null, fast = 0.018) {
  if (ref == null) return 0;
  const d = kg - ref;
  if (goal === 'cut' && kg > targetKg) {
    // 掉得比每周 1.2% 还快，多半是水分和肌肉，不给高分
    if (-d > fast * ref) return max * 0.2;
    return max * clamp(-d / 0.6, -1, 1);
  }
  if (goal === 'recomp') {
    // 体重在 1% 以内晃都算稳，拿一半；另一半看脂肪是不是在换成肌肉
    const steady = 0.5 - Math.max(0, Math.abs(d) - 0.01 * ref);
    return max * clamp(steady + (shift ? 0.5 * clamp(shift.lean - shift.fat, -1, 1) : 0), -1, 1);
  }
  if (goal === 'bulk') return max * (d > 0.012 * ref ? 0.2 : clamp(d / 0.5, -1, 1));
  return max * clamp(0.5 - Math.abs(d) / 1, -1, 0.5);
}

// ---------- 大盘 ----------
export function firstDate(state, today) {
  let d = state.profile?.startDate || today;
  for (const r of state.recs) if (r.d < d) d = r.d;
  return d;
}

export function buildMarket(state, today) {
  const { profile, recs } = state;
  const lifts = Object.fromEntries(state.lifts.map((l) => [l.id, l]));
  const by = new Map();
  for (const r of recs) { if (r.d > today) continue; if (!by.has(r.d)) by.set(r.d, []); by.get(r.d).push(r); }
  const days = [], best = {}, weighs = [], watch = watchDays(state.notes), without = apartDays(state.notes), planned = fastDays(state.notes), still = []; // still：不训练的日子，手表记下的日常活动
  let prev = 1000, kg = null, lastTrain = null, week = '', fasts = 0, lowBefore = false;
  // 开户体重作为第一次称重前的参考
  const total = dayDiff(firstDate(state, today), today);
  let d = firstDate(state, today);
  for (let n = 0; n <= total; n++, d = addDays(d, 1)) {
    const list = (by.get(d) || []).slice().sort((a, b) => timeKey(a) - timeKey(b));
    const flag = state.days[d]?.under;
    const w = list.find((r) => r.k === 'weight');
    if (mondayOf(d) !== week) { week = mondayOf(d); fasts = 0; }
    if (w) kg = w.kg;
    const body = kg ?? profile.startKg;
    let burn = 0, intake = 0, ball = 0;
    for (const r of list) { if (r.k === 'food') intake += r.kcal; else { burn += burnOf(r, body); if (isBall(r)) ball += burnOf(r, body); } }
    burn = Math.round(burn);
    // 有手表活动量就按它算；没有的，按最近不训练那几天估，只看这天以前的，免得旧账跟着新数变。踢球的日子别处动得少，照旧
    const plain = energy(profile, body, d), act = watch.get(d) ?? null, apart = ball > 0 && without.has(d), all = moved(act, burn, ball, plain.burn - plain.rest, apart), usual = usualOf(still);
    const idle = all != null ? all - burn : ball ? null : usual, en = idle == null ? plain : energy(profile, body, d, idle);
    if (all != null && !burn) still.push(all);
    // 蛋白质只在当天一半以上的热量都写了的时候才打分，不然漏写几样就成了“没吃够”
    const known = list.filter((r) => r.k === 'food' && r.prot != null), prot = known.length ? known.reduce((a, r) => a + r.prot, 0) : null;
    const protOn = known.reduce((a, r) => a + r.kcal, 0) * 2 >= intake && prot > 0;
    const eatenList = list.filter((r) => r.k === 'food'), both = eatenList.filter(hasMacros), macKcal = both.reduce((a, r) => a + r.kcal, 0);
    // 碳水和脂肪看的是比例，漏一顿比例就歪了，所以九成以上的热量都写了才打分
    const macOn = macKcal > 0 && macKcal >= intake * 0.9, share = (k) => both.reduce((a, r) => a + r.nu[k], 0) * KCAL[k] / macKcal;
    const budget = en.quota + burn;
    // 这天还能不能算断食日。能算的话熔断线降到 900；前一天也吃得少、或者这周用完两天了，照旧
    const low = flag === 'starved' || flag !== 'forgot' && intake > 0 && intake < en.fuse, may = en.fast && fasts < FAST.perWeek && !lowBefore;
    const fuse = may ? FAST.min : en.fuse, fast = may && low && intake >= FAST.min && intake < en.fuse;
    // 月记说这天断食：能算的话目标显示 900–1000，吃够普通熔断线就是普通的一天；不能算的说明原因。没开 5+2 又本来不能开的人不提
    const plan = !planned.has(d) || flag === 'forgot' ? null : may ? 'fast' : en.fast ? (lowBefore ? 'next' : 'week') : canFast({ ...profile, fast52: true }, body, d) ? 'off' : null;
    const aim = plan === 'fast' && intake < en.fuse ? { lo: FAST.min, hi: FAST.max, left: FAST.max - intake } : null;
    const day = {
      plan, aim,
      d, prev, parts: { food: 0, weight: 0, train: 0, sleep: 0 }, path: [], halted: !list.length,
      intake, burn, ball: Math.round(ball), rest: en.rest, act, apart, how: all != null ? 'watch' : act != null ? 'part' : idle != null ? 'usual' : null, base: en.burn, quota: en.quota, fuse, line: en.fuse, budget, left: budget - intake, fast,
      noFast: en.fast && low && !fast && intake < en.fuse ? (lowBefore ? 'next' : fasts >= FAST.perWeek ? 'week' : 'min') : null,
      gap: intake && flag !== 'forgot' ? en.burn + burn - intake : null, kg: w ? w.kg : null, body, sleep: null, prs: [], fused: false,
      prot: prot == null ? null : Math.round(prot), protOn, protGoal: protGoal(profile, body),
      ...sumNu(eatenList), macOn, carbPct: macOn ? share('carb') : null, lipPct: macOn ? share('lip') : null,
      ask: d < today && intake > 0 && intake < fuse && !flag, under: flag || null, last: null,
    };
    let v = prev;
    const unit = prev / 1000; // 点数按昨收折算成百分比，指数涨高了，同样的表现涨幅也不缩水
    const move = (h, raw, part, rec, label) => {
      const pts = raw * unit;
      if (part) day.parts[part] += pts;
      v = Math.max(100, v + pts);
      day.path.push({ h, v, pts, part, rec, label });
    };
    const sl = list.filter((r) => r.k === 'sleep');
    if (sl.length) {
      day.sleep = sl.reduce((a, r) => a + sleepHours(r), 0);
      move(hourOf(sl[0].up), sleepPoints(day.sleep, maxPoints(profile.goal, 'sleep')), 'sleep', sl[0]);
    }
    const open = v;
    const fMax = maxPoints(profile.goal, 'food'), tMax = maxPoints(profile.goal, 'train');
    // 吃得少的日子，蛋白够了也不能多拿分，只能少拿
    const capped = fast || low && d < today, foodScore = (kcal, g, c, l, seen) => {
      const part = Math.min(kcal, budget) / budget, got = Math.min(1, g / day.protGoal);
      const off = macOn && !capped && seen ? 2 - inBand(c * KCAL.carb / seen, CARB_BAND) - inBand(l * KCAL.lip / seen, FAT_BAND) : 0;
      return foodPoints(kcal, budget, fMax) - MACRO_SHARE * fMax * part * off - (protOn ? PROT_SHARE * fMax * (part - (capped ? Math.min(got, part) : got)) : 0);
    };
    // 16+8：吃得太少的日子不看窗口，先吃够再说；关窗时还没吃够的那笔也不算破窗，不能为了守窗饿着
    const at = winFor(profile, body, d), bites = at == null ? [] : eatenList.filter((r) => r.kcal > WIN.sip), win = at == null || flag ? null : { at, state: null, t: null, side: null };
    let missed = null, excused = false, charged = false;
    let eaten = 0, grams = 0, carb = 0, lip = 0, seen = 0, sweat = 0, trainPts = 0, weighed = false;
    for (const r of list) {
      if (r.k === 'weight' && !weighed) {
        weighed = true;
        const { ref, rate } = refWeight(weighs, r, profile);
        move(tradeHour(r.t), weightPoints(profile.goal, r.kg, ref, profile.targetKg, maxPoints(profile.goal, 'weight'), bodyShift(weighs, r), rate), 'weight', r);
      } else if (r.k === 'food') {
        const a = foodScore(eaten, grams, carb, lip, seen), side = win && !r.timeUnknown && r.kcal > WIN.sip ? winSide(at, tradeHour(r.t)) : null;
        if (side === 'late' && eaten < en.fuse) excused = true; else if (side && !missed) missed = { t: r.t, side };
        eaten += r.kcal; grams += r.prot || 0;
        if (hasMacros(r)) { carb += r.nu.carb; lip += r.nu.lip; seen += r.kcal; }
        move(tradeHour(r.t), flag && !fast ? 0 : foodScore(eaten, grams, carb, lip, seen) - a, 'food', r);
        if (missed && !charged && eaten >= en.fuse) { charged = true; move(tradeHour(r.t), -WIN.cost * fMax, 'food', null, 'win'); }
      } else if (r.k === 'set' || r.k === 'cardio') {
        sweat += burnOf(r, body);
        let pr = false;
        if (r.k === 'set') {
          const l = lifts[r.lift], v = setValue(r, l, body), old = best[r.lift];
          if (v != null) {
            if (old && beats({ v, kg: r.kg }, old, l)) { pr = true; if (!day.prs.includes(r.lift)) day.prs.push(r.lift); }
            best[r.lift] = { v: Math.max(v, old?.v ?? v), kg: Math.max(r.kg, old?.kg ?? r.kg) };
          }
        }
        const now = tMax * Math.min(1, 0.6 * Math.min(1, sweat / 250) + (day.prs.length ? 0.4 : 0));
        move(tradeHour(r.t), now - trainPts, 'train', r, pr ? 'pr' : undefined);
        trainPts = now; lastTrain = d;
      }
    }
    const end = Math.max(23, ...day.path.map((p) => p.h));
    if (d < today && list.length && lastTrain && dayDiff(lastTrain, d) > 3) move(end + 0.1, -0.25 * tMax, 'train', null, 'lazy');
    if (win && bites.length) {
      Object.assign(win, missed, { state: intake < en.fuse && d < today ? 'low' : missed ? 'broke' : intake < en.fuse ? null : bites.some((r) => r.timeUnknown) ? 'blank' : excused ? 'excused' : d < today ? 'kept' : null, none: bites.filter((r) => r.timeUnknown).length });
      if (win.state === 'kept') move(end + 0.15, WIN.bonus * fMax, 'food', null, 'win'); // 不封顶在满分：封了就变成吃得越少加得越多
    }
    day.win = win;
    if (flag === 'starved' && !fast && d < today) { day.fused = true; move(end + 0.2, -FUSE_POINTS, 'food', null, 'fuse'); }
    const vals = [open, ...day.path.filter((p) => p.part !== 'sleep').map((p) => p.v)];
    Object.assign(day, { o: open, c: v, h: Math.max(...vals), l: Math.min(...vals), chg: v - prev, pct: (v / prev - 1) * 100 });
    if (w) weighs.push({ d, kg: w.kg, ...(w.fat == null ? {} : { fat: w.fat }) });
    days.push(day);
    prev = v; lowBefore = low; if (fast) fasts++;
  }
  return { days, by: new Map(days.map((x) => [x.d, x])), today: days[days.length - 1], weighs, usual: usualOf(still) };
}
// 取中间那个数：练了忘记记的那天活动会特别高，用平均会被带偏
const usualOf = (l) => { const a = l.slice(-WATCH.last).sort((x, y) => x - y), n = a.length; return n < WATCH.need ? null : (a[(n - 1) >> 1] + a[n >> 1]) / 2; };
const hasMacros = (r) => r.nu?.carb != null && r.nu.lip != null;
// 当天各种营养的合计，和各有几笔写了。没写的不当成 0
function sumNu(foods) {
  const nu = {}, nuN = {};
  for (const { key } of NUTRIENTS) { const l = foods.filter((r) => r.nu?.[key] != null); if (l.length) { nu[key] = Math.round(l.reduce((a, r) => a + r.nu[key], 0) * 100) / 100; nuN[key] = l.length; } }
  return { nu, nuN, foods: foods.length };
}
const timeKey = (r) => (r.k === 'sleep' ? -1 : tradeHour(r.t));
function bodyShift(weighs, r) {
  if (r.fat == null) return null;
  const l = weighs.filter((w) => w.fat != null && dayDiff(w.d, r.d) <= 28).map(splitBody), now = splitBody(r);
  if (!l.length) return null;
  const mean = (k) => l.reduce((a, x) => a + x[k], 0) / l.length;
  return { fat: now.fat - mean('fat'), lean: now.lean - mean('lean') };
}
// 跟谁比：最近 10 天称过就取平均。隔得更久的，跟上一次比（没称过就跟开户体重比），折成一周的变化，不然隔久了永远是 0 分
function refWeight(weighs, r, profile) {
  const l = weighs.slice(-7).filter((w) => dayDiff(w.d, r.d) <= 10);
  if (l.length) return { ref: l.reduce((a, w) => a + w.kg, 0) / l.length };
  const last = weighs[weighs.length - 1] || profile.startDate && { d: profile.startDate, kg: profile.startKg }, gap = last ? dayDiff(last.d, r.d) : 0;
  return gap >= 7 ? { ref: r.kg - (r.kg - last.kg) * 7 / gap, rate: 0.012 } : { ref: null };
}

export const pct7 = (m) => {
  const n = m.days.length, now = m.days[n - 1].c, then = n > 7 ? m.days[n - 8].c : m.days[0].prev;
  return (now / then - 1) * 100;
};
export const ma = (list, k, i) => (i + 1 < k ? null : list.slice(i - k + 1, i + 1).reduce((a, b) => a + b.c, 0) / k);

// 每日收盘合成一根周 K、月 K。prev 是上一根的收盘，涨跌幅跟它比；吃的、练的加起来当成交量
function grouped(days, keyOf) {
  const out = [];
  for (const x of days) {
    const k = keyOf(x.d); let last = out[out.length - 1];
    if (last?.d !== k) out.push(last = { d: k, end: x.d, prev: x.prev, o: x.o, h: x.h, l: x.l, c: x.c, intake: 0, burn: 0 });
    last.h = Math.max(last.h, x.h); last.l = Math.min(last.l, x.l); last.c = x.c; last.end = x.d; last.intake += x.intake; last.burn += x.burn; last.pct = (last.c / last.prev - 1) * 100;
  }
  return out;
}
export const weekly = (days) => grouped(days, mondayOf);
export const monthly = (days) => grouped(days, (d) => `${d.slice(0, 7)}-01`);
// 副图用的两个老指标，只拿来看，不进指数
export function macd(list) {
  let fast = null, slow = null, dea = 0;
  return list.map(({ c }) => {
    fast = fast == null ? c : fast + (c - fast) * 2 / 13; slow = slow == null ? c : slow + (c - slow) * 2 / 27;
    const dif = fast - slow; dea += (dif - dea) * 2 / 10;
    return { dif, dea, bar: 2 * (dif - dea) };
  });
}
export function kdj(list, n = 9) {
  let k = 50, d = 50;
  return list.map((x, i) => {
    const w = list.slice(Math.max(0, i - n + 1), i + 1), hi = Math.max(...w.map((q) => q.h)), lo = Math.min(...w.map((q) => q.l));
    k = (2 * k + (hi > lo ? (x.c - lo) / (hi - lo) * 100 : 50)) / 3; d = (2 * d + k) / 3;
    return { k, d, j: 3 * k - 2 * d };
  });
}
// 连涨、连跌了几天，跌是负数。没记账的日子跳过，平盘就断
export function streak(days) {
  let n = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const x = days[i]; if (x.halted) continue;
    const s = Math.abs(x.pct) < 0.005 ? 0 : Math.sign(x.pct); if (!s || n && Math.sign(n) !== s) break;
    n += s;
  }
  return n;
}
// 一串离散数值（体重、力量）合成周 K：开盘等于上周收盘
export function weeklyValues(points) {
  const out = [];
  for (const p of points) {
    const w = mondayOf(p.d), last = out[out.length - 1];
    if (last && last.d === w) { last.h = Math.max(last.h, p.v); last.l = Math.min(last.l, p.v); last.c = p.v; last.end = p.d; if (p.vol) last.vol = (last.vol || 0) + p.vol; } else {
      const o = last ? last.c : p.o ?? p.v;
      out.push({ d: w, end: p.d, o, h: Math.max(o, p.v), l: Math.min(o, p.v), c: p.v, ...(p.vol && { vol: p.vol }) });
    }
  }
  return out;
}

// ---------- 体重仓位 ----------
export function position(state, m) {
  const p = state.profile, w = m.weighs, now = w.length ? w[w.length - 1].kg : p.startKg;
  const last7 = w.slice(-7), avg = last7.length ? last7.reduce((a, x) => a + x.kg, 0) / last7.length : now;
  const { dir } = GOALS[p.goal], target = dir ? p.targetKg : null;
  let perWeek = null;
  if (w.length > 1) {
    const end = w[w.length - 1], from = w.find((x) => dayDiff(x.d, end.d) <= 28) || w[0], span = dayDiff(from.d, end.d);
    if (span >= 7) perWeek = (end.kg - from.kg) / span * 7;
  }
  const need = target ? target - now : 0, span = target ? target - p.startKg : 0;
  const done = span ? clamp((now - p.startKg) / span, 0, 1) : 0;
  const weeks = perWeek && need * perWeek > 0 ? Math.ceil(need / perWeek) : null;
  return { now, avg, perWeek, done, weeks, need, profit: (dir || -1) * (now - p.startKg), bmi: bmi(now, p.cm), reached: !!target && need * dir <= 0, body: bodyTrend(w) };
}

// 脂肪和去脂体重从开始记体脂率到现在各变了多少。家用秤每天会飘，次数够了就取头尾各三次的平均
function bodyTrend(weighs) {
  const l = weighs.filter((w) => w.fat != null).map((w) => ({ d: w.d, pct: w.fat, ...splitBody(w) })), n = l.length;
  if (!n) return null;
  const k = clamp(Math.floor(n / 2), 1, 3), mean = (a, f) => a.reduce((x, y) => x + y[f], 0) / a.length;
  const diff = (f) => (n > 1 ? mean(l.slice(-k), f) - mean(l.slice(0, k), f) : null);
  return { n, from: l[0].d, to: l[n - 1].d, pct: l[n - 1].pct, fat: l[n - 1].fat, lean: l[n - 1].lean, dFat: diff('fat'), dLean: diff('lean') };
}

// ---------- 个股（按组记的动作） ----------
export function liftHistory(state, m, id) {
  const lift = state.lifts.find((l) => l.id === id), map = new Map();
  for (const r of state.recs) {
    if (r.k !== 'set' || r.lift !== id) continue;
    const body = m.by.get(r.d)?.body ?? state.profile.startKg, v = setValue(r, lift, body), old = map.get(r.d);
    if (v != null) map.set(r.d, { v: Math.max(old?.v ?? 0, v), kg: Math.max(old?.kg ?? r.kg, r.kg), top: !old || v > old.v ? r : old.top }); // top 是当天最好的一组
  }
  const pts = [...map].map(([d, x]) => ({ d, ...x })).sort((a, b) => (a.d < b.d ? -1 : 1));
  const last = pts[pts.length - 1], before = pts[pts.length - 2];
  const oldBest = pts.length > 1 ? pts.slice(0, -1).reduce((a, x) => (x.v > a.v ? x : a)) : null;
  const top = oldBest && { v: oldBest.v, kg: Math.max(...pts.slice(0, -1).map((x) => x.kg)) };
  return {
    lift, pts, last, before, oldBest,
    chg: last && before ? last.v - before.v : 0, pct: last && before ? (last.v / before.v - 1) * 100 : 0,
    ath: !!top && beats(last, top, lift), idle: last ? dayDiff(last.d, m.today.d) : null,
  };
}

// ---------- 微量营养和咖啡因 ----------
// 看最近 7 个过完的日子。一天里写了的热量不到一半，不算“写了”；一共写了不到 4 天，不下结论
export const MICRO_DAYS = 4;
export function microWeek(state, m, last = addDays(m.today.d, -1)) {
  const need = dailyNeed(state.profile, m.today.d), days = m.days.filter((x) => x.d <= last && x.d > addDays(last, -7)), foods = new Map(days.map((x) => [x.d, state.recs.filter((r) => r.k === 'food' && r.d === x.d)]));
  return MICROS.map((key) => {
    const on = days.filter((x) => { const l = foods.get(x.d); return l.length && l.reduce((a, r) => a + (r.nu?.[key] != null ? r.kcal : 0), 0) * 2 >= x.intake; });
    const avg = on.length ? on.reduce((a, x) => a + (x.nu[key] ?? 0), 0) / on.length : null;
    return { key, n: on.length, avg, need: need?.[key] ?? null, pct: avg != null && need ? avg / need[key] * 100 : null, ok: on.length >= MICRO_DAYS };
  });
}
// 平时几点上床：最近 14 晚写了钟点的取中间那个，不到 3 晚就不知道。24 点以后写成 25、26
export function usualBed(state, d) {
  const l = state.recs.filter((r) => r.k === 'sleep' && r.d <= d && !r.timeUnknown && bedKnown(r)).sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, 14).map((r) => { const h = hourOf(r.bed); return h < 12 ? h + 24 : h; }).sort((a, b) => a - b);
  return l.length < 3 ? null : l[Math.floor(l.length / 2)];
}
export function caffeine(state, day) {
  const cups = state.recs.filter((r) => r.k === 'food' && r.d === day.d && r.nu?.caf > 0).sort((a, b) => tradeHour(a.t) - tradeHour(b.t)), total = Math.round(day.nu.caf ?? 0);
  const last = cups.filter((r) => !r.timeUnknown).at(-1) || null, bed = usualBed(state, day.d), limit = cafLimit(state.profile, day.body, day.d);
  // 没写钟点的那杯不拿来说“离上床几小时”
  return { total, limit, over: Math.max(0, total - limit), last: last?.t ?? null, known: cups.every((r) => !r.timeUnknown), late: !!last && bed != null && bed - tradeHour(last.t) < CAF_GAP };
}
// 下午两点以后喝了咖啡因的日子，和确定没喝的日子，当晚各睡多久。喝了但没写毫克数的，看名字也算喝了；一杯都没写的那天不知道，不算
export const CAF_NIGHTS = 5, CAF_HOUR = 14;
const DRINKS = /咖啡(?!因)|拿铁|美式|摩卡|卡布奇诺|冷萃|冰萃|浓缩|澳白|奶茶|乳茶|红茶|绿茶|乌龙|抹茶|能量饮料|红牛/, DECAF = /低因|无咖啡因|脱因/;
export function cafSleep(state, m, span = 28) {
  const from = addDays(m.today.d, -span), by = new Map(), out = { late: [], none: [] };
  for (const r of state.recs) if (r.k === 'food' && r.d >= from && r.d < m.today.d) by.set(r.d, [...(by.get(r.d) || []), r]);
  for (const [d, l] of by) {
    const night = m.by.get(addDays(d, 1))?.sleep; if (night == null) continue;
    const drank = l.some((r) => tradeHour(r.t) >= CAF_HOUR && (r.nu?.caf > 0 || r.nu?.caf == null && DRINKS.test(r.name) && !DECAF.test(r.name)));
    if (drank) out.late.push(night); else if (l.some((r) => r.nu?.caf != null)) out.none.push(night);
  }
  const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
  return { late: { n: out.late.length, h: mean(out.late) }, none: { n: out.none.length, h: mean(out.none) }, ok: out.late.length >= CAF_NIGHTS && out.none.length >= CAF_NIGHTS };
}

// ---------- 榜单 ----------
export function topLists(state, m, span = 7) {
  const from = addDays(m.today.d, -(span - 1)), buy = new Map(), sell = new Map();
  const add = (map, key, kcal, tag) => { const x = map.get(key) || { n: key, kcal: 0, times: new Set() }; x.kcal += kcal; x.times.add(tag); map.set(key, x); };
  for (const r of state.recs) {
    if (r.d < from || r.d > m.today.d) continue;
    const body = m.by.get(r.d)?.body ?? state.profile.startKg;
    if (r.k === 'food') add(buy, r.name, r.kcal, r.id);
    if (r.k === 'set') add(sell, '力量训练', burnOf(r, body), r.d);
    if (r.k === 'cardio') add(sell, r.name, burnOf(r, body), r.id);
  }
  const top = (map) => [...map.values()].map((x) => ({ n: x.n, kcal: Math.round(x.kcal), times: x.times.size })).sort((a, b) => b.kcal - a.kcal);
  return { buy: top(buy), sell: top(sell) };
}
export { r1 as round1 };
