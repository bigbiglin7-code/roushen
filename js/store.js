import { DEFAULT_LIFTS, findLift, findMove, moveKey, looseKey, mendName } from './foods.js';
import { bedKnown, sleepHours, GOALS, WIN } from './engine.js';
import { cleanNu, withNu, moreNu } from './nutrition.js';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const emptyState = () => ({
  v: 1, uid: uid(), profile: null, recs: [], notes: [], days: {}, lifts: DEFAULT_LIFTS.map((l) => ({ ...l })), sports: [], foods: [], friends: [],
  settings: { tidy: 1, heat: 2, maskReport: true, maskAll: false, clean: false, lastBackup: null, ai: { kind: '', base: '', model: '', key: '' }, cloud: { url: '', at: 0, pass: [], choices: {} } },
});

// ---------- 清洗：外来数据一律先过这里 ----------
const DATE = /^\d{4}-\d\d-\d\d$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const num = (v, lo, hi) => { const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
// 截断后再清一次末尾空格，保证预览、保存和下次读到的名称完全一致。
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, max).replace(/[\ud800-\udbff]$/, '').trimEnd();
export const cleanName = (s) => text(s, 80); // 云端文件名，记录上的 cl 和它一致才认得出来
const okDate = (d) => DATE.test(d) && d >= '1990-01-01' && !Number.isNaN(Date.parse(d + 'T00:00Z')) && new Date(d + 'T00:00Z').toISOString().slice(0, 10) === d;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

// 动作怎么记：bw 自重；by 是 reps 只计次数、sec 计时、m 距离，都没有就是重量×次数；side 左右分开做
// 计时、距离的组可以多带三样：速度 km/h、坡度 %、组间歇秒数。只拿来看，不进指数
const PACE = [['kmh', 0.5, 45, 1], ['inc', 0, 40, 1], ['rest', 1, 3600, 0]];
// 同一条记录，一边多写了几样：营养、速度坡度。base 写了的用 base 的，没写的拿 more 的补
const fillWith = (base, more) => { const o = withNu(base, more); if (o.k === 'set') for (const [f] of PACE) if (o[f] == null && more?.[f] != null) o[f] = more[f]; return o; };
export function moreOf(old, now) {
  const l = moreNu(old, now), how = now.k === 'set' ? PACE.map(([f]) => f).filter((f) => now[f] != null && now[f] !== old[f]) : [];
  return !l || how.some((f) => old[f] != null) ? null : [...l, ...how];
}
export const liftStyle = (l) => ({ ...(['reps', 'sec', 'm'].includes(l?.by) ? { by: l.by } : l?.bw ? { bw: true } : {}), ...(l?.side ? { side: true } : {}) });

export function cleanRec(r) {
  if (!r || typeof r !== 'object' || !okDate(r.d)) return null;
  const o = { id: text(r.id, 40) || uid(), d: r.d, k: r.k, t: TIME.test(r.t) ? r.t : '12:00' };
  if (r.timeUnknown === true) o.timeUnknown = true;
  if (r.cl) o.cl = cleanName(r.cl); // 从云端哪份文件来的。手动记的、手动改过的没有
  if (r.k === 'food') { const kcal = num(r.kcal, 0, 9000), name = text(r.name, 30), prot = num(r.prot ?? '', 0, 600), nu = cleanNu(r.nu); return kcal == null || !name ? null : { ...o, name, kcal: Math.round(kcal), ...(prot == null ? {} : { prot: r1(prot) }), ...(nu ? { nu } : {}) }; } // prot 是蛋白质克数，nu 是其他营养，没写就没有
  if (r.k === 'weight') { const kg = num(r.kg, 25, 400), fat = num(r.fat, 3, 70); return kg == null ? null : { ...o, kg: r2(kg), ...(fat == null ? {} : { fat: r1(fat) }) }; } // fat 是体脂率，百分数
  if (r.k === 'sleep') {
    const h = num(r.h, 0.1, 20), times = TIME.test(r.bed) && TIME.test(r.up) && r.bed !== r.up;
    if (h == null && !times) return null;
    delete o.t;
    return { ...o, bed: times ? r.bed : '23:30', up: times ? r.up : '07:00', ...(h == null ? {} : { h: r2(h) }) };
  }
  if (r.k === 'set') {
    // kg 为负是器械辅助，只用在自重一类的动作上
    const lift = text(r.lift, 40), liftName = text(r.liftName, 16), style = liftStyle(r), timed = r.sec != null || r.m != null;
    const kg = num(r.kg, lift || style.bw || style.by ? -200 : 0, 700), reps = num(r.reps ?? (timed ? 1 : null), 1, 1000), sec = num(r.sec, 1, 36000), m = num(r.m, 1, 100000);
    if (kg == null || !reps || !(lift || liftName) || (r.sec != null && sec == null) || (r.m != null && m == null)) return null;
    const how = {}; if (sec || m) for (const [f, lo, hi, dp] of PACE) { const v = num(r[f] ?? '', lo, hi); if (v != null) how[f] = +v.toFixed(dp); } // 冲刺这类：速度、坡度、组间歇多久，没写就没有
    return { ...o, kg: r2(kg), reps: Math.round(reps), ...(sec ? { sec: Math.round(sec) } : m ? { m: Math.round(m) } : {}), ...how, ...(lift ? { lift } : { liftName, ...style }) };
  }
  if (r.k === 'cardio') {
    const min = num(r.min, 1, 1440), name = text(r.name, 16), kcal = num(r.kcal, 0, 9000), km = num(r.km, 0.1, 500);
    return min == null || !name ? null : { ...o, name, min: Math.round(min), met: num(r.met, 1, 25) ?? 6, ...(kcal == null ? {} : { kcal: Math.round(kcal) }), ...(km == null ? {} : { km: r2(km) }) };
  }
  return null;
}

// 照模板写的月记，每天除了入账的数，还有别的数据（data）和说明（said）。只给人看，不算账；只有饮食第一行的“活动”例外，engine.js 的 watchDays 拿它算当天消耗。cl 和记录一样，是来自哪份云端文件
const PARTS = ['饮食', '训练', '睡眠'];
export function cleanNote(x) {
  if (!x || !okDate(x.d) || !PARTS.includes(x.part)) return null;
  const list = (l) => (Array.isArray(l) ? l : []).map((s) => text(s, 400)).filter(Boolean).slice(0, 60), data = list(x.data), said = list(x.said);
  return data.length || said.length ? { d: x.d, part: x.part, ...(x.cl && { cl: cleanName(x.cl) }), data, said } : null;
}
// 读到的说明放进账本。云端的整份文件换新的；别的文件只换它写到的那几天
// kept 是像被整份盖掉的那几份云端文件：文件里没有的日子，说明也先留着
export function withNotes(state, sources, { from = '1990-01-01', to = '9999-12-31', kept = [] } = {}) {
  const put = sources.flatMap((s) => (s.notes || []).map((x) => cleanNote({ ...x, cl: s.cloud ? s.name : '' }))).filter((x) => x && x.d >= from && x.d <= to);
  const files = new Set(sources.filter((s) => s.cloud && !s.error && !kept.includes(s.name)).map((s) => s.name)), key = (x) => x.d + x.part, mine = new Map(put.map((x) => [key(x), x])); // 两份文件写了同一天，后面的算数
  return [...(state.notes || []).filter((x) => !files.has(x.cl) && !mine.has(key(x))), ...mine.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : PARTS.indexOf(a.part) - PARTS.indexOf(b.part)));
}

function cleanProfile(p) {
  if (!p || typeof p !== 'object') return null;
  const o = { name: text(p.name, 16) || '无名营业部', sex: p.sex === 'f' ? 'f' : 'm', birthYear: num(p.birthYear, 1900, 2100), cm: num(p.cm, 120, 230), startKg: num(p.startKg, 30, 300), targetKg: num(p.targetKg, 30, 300), goal: Object.hasOwn(GOALS, p.goal) ? p.goal : 'keep', startDate: okDate(p.startDate) ? p.startDate : null, activity: num(p.activity, 1.1, 2) ?? 1.2 };
  if (p.fast52 === true) o.fast52 = true;
  const win = (Array.isArray(p.win) ? p.win : []).filter((x) => x && okDate(x.from) && (x.at === null || Number.isInteger(x.at) && x.at >= WIN.from && x.at <= WIN.to)).map(({ from, at }) => ({ from, at })).sort((a, b) => (a.from < b.from ? -1 : 1)).slice(-200); // 16+8 从哪天起几点开窗
  if (win.length) o.win = win;
  const prot = num(p.prot ?? '', 30, 400); if (prot) o.prot = Math.round(prot); // 自己定的每日蛋白目标，没有就按体重算
  const caf = num(p.caf ?? '', 20, 1000); if (caf) o.caf = Math.round(caf); // 自己定的咖啡因上限，没有就用 400 毫克
  return o.birthYear && o.cm && o.startKg && o.startDate ? o : null;
}
export function cleanFriend(f) {
  if (!f || typeof f !== 'object') return null;
  const idx = num(f.idx, 0, 1e6), p7 = num(f.p7, -100, 1000), id = text(f.id, 40), seat = text(f.seat, 16);
  return idx == null || p7 == null || !id || !seat || !okDate(f.d) ? null : { id, seat, idx, p7, d: f.d };
}
export function cleanState(s) {
  const o = emptyState();
  if (!s || typeof s !== 'object') return o;
  const list = (v) => (Array.isArray(v) ? v : []);
  o.uid = text(s.uid, 40) || o.uid;
  o.profile = cleanProfile(s.profile);
  const seen = new Set();
  // 保留导入记录的 timeUnknown 标志。旧备份没有此字段，仍按原来的时间显示。
  for (const raw of list(s.recs)) {
    const rec = cleanRec(raw);
    if (!rec || seen.has(rec.id)) continue;
    seen.add(rec.id);
    o.recs.push(rec);
  }
  o.notes = list(s.notes).map(cleanNote).filter(Boolean).slice(-20000);
  for (const [d, v] of Object.entries(s.days || {})) if (okDate(d) && ['starved', 'forgot'].includes(v?.under)) o.days[d] = { under: v.under };
  const lifts = list(s.lifts).map((l) => {
    const tag = text(l?.tag, 8), alias = list(l?.alias).map((a) => text(a, 16)).filter(Boolean).slice(0, 30);
    const apart = list(l?.apart).map((a) => text(a, 40)).filter(Boolean).slice(0, 60); // 用户说过不是同一个的动作
    return { id: text(l?.id, 40), name: text(l?.name, 16), ...liftStyle(l), ...(tag ? { tag } : {}), ...(alias.length ? { alias } : {}), ...(apart.length ? { apart } : {}), ...(l?.own ? { own: true } : {}) };
  }).filter((l) => l.id && l.name);
  if (lifts.length) o.lifts = lifts;
  o.sports = list(s.sports).map((x) => ({ name: text(x?.name, 16), met: num(x?.met, 1, 25) })).filter((x) => x.name && x.met).slice(0, 60);
  o.foods = list(s.foods).map((f) => ({ name: text(f?.name, 30), kcal: list(f?.kcal).slice(0, 3).map((k) => num(k, 0, 9000)), cat: text(f?.cat, 12) || 'other' })).filter((f) => f.name && f.kcal.length === 3 && !f.kcal.includes(null));
  o.friends = list(s.friends).map(cleanFriend).filter(Boolean);
  const t = s.settings || {}, ai = t.ai || {}, cl = t.cloud || {};
  o.settings = { tidy: t.tidy === 1 ? 1 : 0, heat: [0, 1, 2].includes(t.heat) ? t.heat : 2, maskReport: t.maskReport !== false, maskAll: !!t.maskAll, clean: t.clean === true, lastBackup: okDate(t.lastBackup) ? t.lastBackup : null, ai: { kind: text(ai.kind, 20), base: text(ai.base, 200), model: text(ai.model, 80), key: text(ai.key, 300) },
    // url 是用户自己的读取链接；pass 是云端里用户改过、删过的那几条，不再跟；choices 是对不上的地方上次怎么选的
    cloud: { url: /^https:\/\/script\.google\.com\/[\w./-]+\/exec$/.test(cl.url) ? cl.url : '', at: num(cl.at ?? '', 0, 1e14) || 0, pass: list(cl.pass).filter((x) => typeof x === 'string' && x[0] === '[').slice(-2000), choices: Object.fromEntries(Object.entries(cl.choices || {}).filter(([, v]) => ['keep', 'file', 'both'].includes(v)).slice(0, 2000)) } };
  // 训练记录引用了不存在的动作时补一个，避免丢数据
  resolveLifts(o, o.recs);
  mendLifts(o);
  return o;
}
// 以前读坏的动作名改回来。原来的名字留作别名，旧记录才认得出来，再导入不会多记；已经有正确的那个就并过去。自己改过名、定过记法的不动
function mendLifts(state) {
  for (const l of state.lifts.filter((x) => !x.own && mendName(x.name) !== x.name)) {
    const name = mendName(l.name), good = findLift(state.lifts.filter((x) => x !== l), name), move = findMove(name);
    if (good) mergeLift(state, l.id, good.id);
    else Object.assign(l, { name, ...(!l.tag && move && { tag: move.tag }), alias: [...new Set([...(l.alias || []), l.name])] });
  }
}
// 新动作怎么记。同一批里有写了重量的，就按重量记，免得头一组没写重量，整个动作只计次数。只写明是每侧的，其余照动作库
function styleFor(r, recs, move) {
  const key = moveKey(r.liftName || ''), full = r.by === 'reps' && recs.find((x) => x.kg > 0 && !x.by && x.liftName && moveKey(x.liftName) === key), style = liftStyle(full || r);
  return r.liftName && (style.by || style.bw) ? style : { ...liftStyle((!r.kg || !move?.by) && move), ...style };
}
// 以前读错的，动作的记法也跟着错（“20kg 杆＋5kg 片”成了自重加 5）。记录这次全换掉的，记法重新认；换完一条不剩、又是当时读错名字才有的，去掉这个动作。
// 云端来的动作，每条都写着“每侧”的补上每侧。用户自己定过记法的（own）不动。返回改之前的样子，撤回要用
function refit(state, gone, recs, cloud = []) {
  const sets = (list) => list.filter((r) => r.k === 'set'), out = new Set(gone), was = new Set(sets([...out]).map((r) => r.lift)), kept = new Set(), hand = new Set(), undo = [];
  for (const r of sets(state.recs)) { if (!out.has(r)) kept.add(r.lift); if (!r.cl) hand.add(r.lift); }
  const group = (list) => { const m = new Map(), of = new Map(); for (const r of sets(list)) { if (!r.liftName) continue; if (!of.has(r.liftName)) of.set(r.liftName, findLift(state.lifts, r.liftName)?.id); const id = of.get(r.liftName); if (id) m.set(id, [...(m.get(id) || []), r]); } return m; };
  const next = group(recs), all = group(cloud);
  state.lifts = state.lifts.flatMap((l) => {
    const mine = next.get(l.id), { id, name, bw, by, side, ...rest } = l;
    let to = l;
    if (l.own) return [l];
    if (was.has(id) && !kept.has(id)) {
      if (mine) to = { id, name, ...styleFor(mine[0], mine, findMove(mine[0].liftName)), ...rest };
      else if (!l.tag && !l.alias && !l.apart && !findMove(name)) to = null;
    } else if (!side && !hand.has(id) && all.get(id)?.every((r) => r.side)) to = { id, name, ...liftStyle({ ...l, side: true }), ...rest };
    if (to && JSON.stringify(liftStyle(to)) === JSON.stringify(liftStyle(l))) return [l];
    undo.push({ from: l, to });
    return to ? [to] : [];
  });
  return undo;
}
function resolveLifts(state, recs) {
  for (const r of recs) {
    if (r.k !== 'set') continue;
    let l = r.lift ? state.lifts.find((x) => x.id === r.lift) : findLift(state.lifts, r.liftName);
    if (!l) {
      const move = findMove(r.liftName || '');
      l = { id: r.lift || uid(), name: r.liftName || '未命名动作', ...styleFor(r, recs, move), ...(move ? { tag: move.tag } : {}) };
      state.lifts.push(l);
    }
    r.lift = l.id; for (const k of ['liftName', 'bw', 'by', 'side']) delete r[k];
  }
}
// 两个名字其实是同一个动作：记录都归到 to 名下，旧名字记成别名，以后导入也认
export function mergeLift(state, from, to, extra = []) {
  const a = state.lifts.find((l) => l.id === from), b = state.lifts.find((l) => l.id === to);
  for (const r of [...state.recs, ...extra]) if (r.lift === from) r.lift = to;
  b.alias = [...new Set([...(b.alias || []), a.name, ...(a.alias || [])])];
  state.lifts = state.lifts.filter((l) => l !== a);
}
// 几个动作并成一个，留组数最多的那个；一样多就留动作库里有的名字
export function joinLifts(state, ids, extra) {
  const n = new Map(ids.map((id) => [id, 0]));
  for (const r of state.recs) if (n.has(r.lift)) n.set(r.lift, n.get(r.lift) + 1);
  const known = (id) => (findMove(state.lifts.find((l) => l.id === id).name) ? 1 : 0);
  const [to, ...rest] = [...ids].sort((a, b) => n.get(b) - n.get(a) || known(b) - known(a));
  for (const id of rest) mergeLift(state, id, to, extra);
  return state.lifts.find((l) => l.id === to);
}
// 动作和记录的对应关系先存一份，返回的函数能原样退回去
export function snapLifts(state, extra = []) {
  const lifts = state.lifts.map((l) => ({ ...l })), of0 = new Set(lifts.map((l) => l.id)), of = new Map([...state.recs, ...extra].map((r) => [r.id, r.lift]));
  return (s) => { for (const r of [...s.recs, ...extra]) if (of.get(r.id)) r.lift = of.get(r.id); s.lifts = [...lifts.map((l) => ({ ...l })), ...s.lifts.filter((l) => !of0.has(l.id))]; }; // 之后新加的动作留着
}
const groups = (list, f) => { const m = new Map(); for (const x of list) { const k = f(x); m.set(k, [...(m.get(k) || []), x]); } return [...m.values()]; };
// 以前写法不同就会拆成几个动作。整理一次：纯写法不同的并起来；明明写了重量、却只计次数的帕洛夫推和伐木改成按重量记
export function tidyLifts(state) {
  const done = [];
  state.lifts = state.lifts.map((l) => {
    const move = l.by === 'reps' && findMove(l.name), sets = move && !move.by && !move.bw ? state.recs.filter((r) => r.lift === l.id) : [];
    if (!sets.length || sets.filter((r) => r.kg > 0).length * 2 < sets.length) return l;
    const { by, ...rest } = l; done.push({ to: l.name, from: [] });
    return rest;
  });
  for (const g of groups(state.lifts, (l) => moveKey(l.name))) if (g.length > 1) { const to = joinLifts(state, g.map((l) => l.id)); done.push({ to: to.name, from: g.filter((l) => l.id !== to.id).map((l) => l.name) }); }
  return done;
}
// 名字很像、拿不准是不是同一个的动作，一组一组列出来让用户点。说过不是的不再问
export function likeLifts(state) {
  const n = new Map(); for (const r of state.recs) if (r.lift) n.set(r.lift, (n.get(r.lift) || 0) + 1);
  return groups(state.lifts.filter((l) => n.has(l.id)), (l) => looseKey(l.name)).map((g) => {
    const out = [];
    const differ = (a, b) => { const x = findMove(a.name), y = findMove(b.name); return x && y && x !== y; }; // 动作库里分开列的，就是两个动作
    for (const l of g) if (!out.some((x) => x.lift.apart?.includes(l.id) || l.apart?.includes(x.lift.id) || differ(x.lift, l))) out.push({ lift: l, n: n.get(l.id) });
    return out.sort((a, b) => b.n - a.n);
  }).filter((g) => g.length > 1);
}

// 所有文件先在内存里合并预览，按来源依次并入“账本”（本机记录加上前面的文件）。
// 饮食按天比，力量按同一天的同一个动作比，体重和睡眠每天一条，有氧按同名且时间基本重合比：
//   文件里只是多了几条，补上差额；
//   两边互有不同（改过数字、手记和月记写了同一顿），算“对不上”，由 choices 决定：
//   keep 保留已有的，file 换成文件里的，both 两边都记（每天只能有一条的没有这一项）。
// 一个文件内相同的力量组按出现次数保留。
const keyWith = (liftOf) => (r) => JSON.stringify([r.k, r.d, r.k === 'food' && foodSource(r) === 1 ? '' : r.t, r.k === 'set' ? liftOf(r) : r.name, r.kcal, r.kg, r.reps, r.min, r.sec, r.m]);
// 用户在这里改了或删了云端来的一条，记下它的样子，以后更新不再跟
export const passKey = (state, r) => keyWith(() => state.lifts.find((l) => l.id === r.lift)?.name)(r);
const dishes = (a, b) => a.name.split('、').some((x) => b.name.split('、').includes(x)); // 至少有一样菜相同
const foodSource = (r) => r.name === '当天合计' ? 1 : r.name === '苹果健康饮食' ? 2 : 3;
const isStrength = (r) => r.k === 'cardio' && r.name === '力量训练';
// 体重、睡眠的数值是不是一回事。睡眠只写了时长的，时长一样就算一样
const alike = (a, b) => a.k === 'weight' ? Math.abs(a.kg - b.kg) < 0.05 && (a.fat == null || b.fat == null || Math.abs(a.fat - b.fat) < 0.05)
  : Math.abs(sleepHours(a) - sleepHours(b)) < 0.02 && (!bedKnown(a) || !bedKnown(b) || a.bed === b.bed && a.up === b.up);
export function planImport(state, sources, { from = '1990-01-01', to = '9999-12-31', omit = [], excluded = [], choices = {}, fallback = 'keep', pass = [] } = {}) {
  const labels = new Map(state.lifts.map((l) => [l.id, l.name])), named = new Map(), pool = [...state.lifts];
  const liftOf = (r) => {
    if (!r.liftName) return labels.get(r.lift) || r.lift;
    if (!named.has(r.liftName)) {
      const old = findLift(pool, r.liftName);
      if (!old) pool.push({ name: r.liftName }); // 两份文件写法不同的新动作，也要对得上
      named.set(r.liftName, old?.name || r.liftName);
    }
    return named.get(r.liftName);
  };
  const key = keyWith(liftOf), sig = (r) => JSON.stringify([key(r), r.fat, r.bed, r.up, r.h]);
  const slotOf = (r) => r.k === 'food' ? `food|${r.d}` : r.k === 'set' ? `set|${r.d}|${liftOf(r)}` : isStrength(r) ? `gym|${r.d}` : `${r.k}|${r.d}|${r.name || ''}`;
  const start = (r) => (Number(r.t.slice(0, 2)) + 20) % 24 * 60 + Number(r.t.slice(3));
  const ledger = new Map(), setDays = new Set(); // 账本：slot -> [{ r, entry }]，entry 只有文件来的才有
  const held = (slot) => ledger.get(slot) || [];
  const remember = (r, entry) => {
    const slot = slotOf(r);
    if (!ledger.has(slot)) ledger.set(slot, []);
    ledger.get(slot).push({ r, entry });
    if (r.k === 'set') setDays.add(r.d);
  };
  for (const r of state.recs) remember(r);

  const counts = {}, entries = [], skip = new Set(excluded), clashes = [], drop = new Set(), renew = new Map();
  const level = new Map(), fileSets = new Set(); // 所有文件里，每天最细的饮食口径，和哪天有逐组记录
  let outside = 0, invalid = 0;
  // 同样的几组可能只去掉了其中一组，按次数算；动作后来改了名、合并过也要对得上
  const passed = new Map();
  for (const k of pass) { const a = JSON.parse(k); if (a[0] === 'set') a[3] = liftOf({ liftName: a[3] }); const n = JSON.stringify(a); passed.set(n, (passed.get(n) || 0) + 1); }
  for (const [i, source] of sources.entries()) {
    for (const [j, raw] of source.recs.entries()) {
      const r = cleanRec({ ...raw, id: 'preview' });
      if (!r) { invalid++; continue; }
      if (r.d < from || r.d > to) { outside++; continue; }
      counts[r.k] = (counts[r.k] || 0) + 1;
      if (omit.includes(r.k)) continue;
      const id = `${i}-${j}`, k = passed.size && key(r), mine = passed.get(k) > 0, checked = !skip.has(id) && !mine;
      if (mine) passed.set(k, passed.get(k) - 1);
      entries.push({ id, r, checked, source: i, est: raw.est, loose: raw.loose, was: raw.was, ...(mine && { mine }) });
      if (!checked) continue;
      if (r.k === 'food') level.set(r.d, Math.max(level.get(r.d) || 0, foodSource(r)));
      if (r.k === 'set') fileSets.add(r.d);
    }
  }

  const take = (entry) => { entry.take = true; remember(entry.r, entry); };
  const remove = (slot, gone) => {
    ledger.set(slot, held(slot).filter((x) => !gone.includes(x)));
    for (const { r, entry } of gone) {
      if (entry) { entry.take = false; entry.reason = '已换'; } else drop.add(r);
    }
  };
  // 云端的要记住上次怎么选，所以按两边的内容编号：文件多了一份不影响，内容变了才重新问
  const clashId = (slot, i, had, group, own = i) => (sources[i].cloud ? `${slot}|${hash([...had, 0, ...group].map((x) => x && sig(x.r)).join())}` : `${slot}|${own}`);
  // 记下一处对不上，返回这一处怎么处理
  const settle = (k, id, i, had, group, both) => {
    const want = Object.hasOwn(choices, id) ? choices[id] : fallback;
    const choice = want === 'both' && !both ? 'keep' : want;
    const { d } = group[0].r;
    clashes.push({ id, k, d, source: i, name: k === 'set' ? liftOf(group[0].r) : k === 'cardio' ? group[0].r.name : '', had: had.map((x) => x.r), has: group.map((e) => e.r), both, choice });
    return choice;
  };
  // 随手写的一段话多半只写了一天里的一部分，不能拿它没写的几顿当冲突：同名，或者同一个饭点，才算写了同一顿。
  // 餐名和时间的取法会改，热量不会：同一天、热量一样、至少有一样菜相同、时间一样或本来就是估的，就是以前导过的同一条
  const samePlate = (r, old) => r.kcal === old.kcal && (r.t === old.t || old.timeUnknown) && dishes(old, r);
  // 月记没写时刻的只有个大概时间，放宽到两小时
  const sameMeal = (e, x) => { const { cloud } = sources[e.source]; return e.r.name === x.r.name || cloud && dishes(e.r, x.r) || !e.loose && Math.abs(start(e.r) - start(x.r)) <= (cloud && (e.r.timeUnknown || x.r.timeUnknown) ? 120 : 60); };
  // 认出是以前记过的同一条。换成新写法；以前没写蛋白质和其他营养、这份写了的，补上
  const meet = (e, x, renamed) => {
    e.reason = '已记';
    if (x.entry) return;
    e.old = x.r;
    const full = fillWith(x.r, e.r);
    if (renamed) renew.set(x.r, fillWith(e.r, x.r)); else if (moreOf(x.r, full).length) renew.set(x.r, full);
  };
  // 已有的和文件里的逐条配对，剩下的才是差别。同一顿饭写两遍只算一次，力量组按次数算。
  const merge = (slot, i, group) => {
    const had = held(slot), food = group[0].r.k === 'food', left = new Map(), fresh = [];
    for (const x of had) left.set(key(x.r), [...(left.get(key(x.r)) || []), x]);
    const seen = new Set();
    for (const e of group) {
      const k = key(e.r); let pair = left.get(k), renamed = false;
      // 旧版把整句原文截成餐名、把汇报时间当用餐时间。还是同一条就换成新写法，不算对不上
      if (!pair?.length && e.was) {
        pair = left.get(key({ ...e.r, name: text(e.was.name, 30), t: e.was.t }));
        renamed = !!pair?.length;
      }
      if (pair?.length) { for (const x of food ? pair.splice(0).reverse() : [pair.pop()]) meet(e, x, renamed); } else if (food && seen.has(k)) e.reason = '已记'; else fresh.push(e);
      seen.add(k);
    }
    for (const e of food ? fresh.slice() : []) {
      const list = e.was && [...left.values()].find((v) => v.some((x) => samePlate(e.r, x.r)));
      if (!list) continue;
      const [x] = list.splice(list.findIndex((y) => samePlate(e.r, y.r)), 1);
      meet(e, x, true); fresh.splice(fresh.indexOf(e), 1);
    }
    // 手机上当场记的和月记里事后写的，往往只差时间。算同一条，留手机上那条
    for (const e of sources[i].cloud ? fresh.slice() : []) {
      const same = (x) => !x.entry && (food ? x.r.kcal === e.r.kcal && dishes(x.r, e.r) : key({ ...x.r, t: '' }) === key({ ...e.r, t: '' }));
      const list = [...left.values()].find((v) => v.some(same));
      if (!list) continue;
      list.splice(list.findIndex(same), 1); e.reason = '已记'; fresh.splice(fresh.indexOf(e), 1);
    }
    let spare = [...left.values()].flat();
    if (food && (sources[i].chat || sources[i].cloud) && had.every((x) => foodSource(x.r) === foodSource(group[0].r))) {
      const doubt = fresh.filter((e) => spare.some((x) => sameMeal(e, x)));
      for (const e of fresh) if (!doubt.includes(e)) take(e);
      spare = spare.filter((x) => doubt.some((e) => sameMeal(e, x)));
      if (!doubt.length) return;
      if (settle('food', clashId(slot, i, spare, doubt), i, spare, doubt, true) === 'keep') { for (const e of doubt) e.reason = '冲突'; return; }
      if (clashes.at(-1).choice === 'file') remove(slot, spare);
      doubt.forEach(take);
      return;
    }
    if (fresh.length && spare.length) {
      const both = !food || Math.max(...had.map((x) => foodSource(x.r))) === level.get(group[0].r.d);
      const choice = settle(food ? 'food' : 'set', clashId(slot, i, had, group), i, had, group, both);
      if (choice === 'keep') { for (const e of fresh) e.reason = '冲突'; return; }
      if (choice === 'file') remove(slot, spare);
    }
    fresh.forEach(take);
  };
  const groupBy = (list, f) => { const m = new Map(); for (const x of list) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };

  for (const i of sources.keys()) {
    const mine = entries.filter((e) => e.source === i && e.checked);
    const foods = mine.filter((e) => e.r.k === 'food'), sets = mine.filter((e) => e.r.k === 'set');
    // 有每餐就不记合计。合计不能盖掉已有的每餐，每餐可以换掉已有的合计。
    for (const [slot, group] of groupBy(foods, (e) => slotOf(e.r))) {
      const best = Math.max(level.get(group[0].r.d), ...held(slot).map((x) => foodSource(x.r)));
      const fine = group.filter((e) => foodSource(e.r) === best);
      for (const e of group) if (!fine.includes(e)) e.reason = '重叠';
      if (fine.length) merge(slot, i, fine);
    }
    for (const [d, group] of groupBy(sets, (e) => e.r.d)) {
      const slot = `gym|${d}`, gym = setDays.has(d) ? [] : held(slot);
      if (gym.length) {
        if (settle('gym', clashId(slot, i, gym, group), i, gym, group, false) === 'keep') { for (const e of group) e.reason = '冲突'; continue; }
        remove(slot, gym);
      }
      for (const [s, g] of groupBy(group, (e) => slotOf(e.r))) merge(s, i, g);
    }
    // 体重、睡眠每天一条，一个文件里写了多次的取第一次
    for (const [slot, group] of groupBy(mine.filter((e) => e.r.k === 'weight' || e.r.k === 'sleep'), (e) => slotOf(e.r))) {
      const had = held(slot), [first] = group;
      for (const e of group) e.reason = '已记';
      const twin = had.find((x) => group.some((e) => alike(e.r, x.r)));
      // 体重一样，这份多写了体脂率：换成写全的那条
      const fuller = twin?.r.k === 'weight' && twin.r.fat == null && group.find((e) => e.r.fat != null && alike(e.r, twin.r));
      if (fuller) { delete fuller.reason; remove(slot, had); take(fuller); continue; }
      const exact = had.find((x) => !x.entry && sig(x.r) === sig(first.r)); if (exact) first.old = exact.r;
      if (twin) continue;
      delete first.reason;
      if (had.length && settle(first.r.k, clashId(slot, i, had, [first]), i, had, [first], false) === 'keep') { first.reason = '冲突'; continue; }
      remove(slot, had); take(first);
    }
    // 有氧先认出一模一样的，剩下的再看时间是不是和还没对上的旧记录重合
    const cardio = mine.filter((e) => e.r.k === 'cardio'), matched = new Set(), own = new Set(sets.map((e) => e.r.d)); // own：这份文件里哪天有逐组记录
    for (const e of cardio) {
      const pair = held(slotOf(e.r)).find((x) => key(x.r) === key(e.r));
      if (pair) { matched.add(pair); e.reason = '已记'; if (!pair.entry) e.old = pair.r; }
    }
    for (const e of cardio) {
      const { r } = e, slot = slotOf(r);
      if (e.reason) continue;
      if (isStrength(r) && (setDays.has(r.d) || !held(slot).length && fileSets.has(r.d))) { e.reason = '重叠'; continue; }
      const same = held(slot).filter(({ r: s, entry }) => (sources[i].chat || sources[i].cloud) && !entry && (r.timeUnknown || s.timeUnknown) ||
        Math.min(start(s) + s.min, start(r) + r.min) - Math.max(start(s), start(r)) >= Math.min(r.min, s.min) * 0.8);
      if (same.length && isStrength(r) && own.has(r.d) || same.some((x) => x.entry?.source === i || matched.has(x) || x.r.min === r.min && x.r.kcal === r.kcal)) { e.reason = '重叠'; continue; }
      if (same.length) {
        const choice = settle('cardio', clashId(slot, i, same, [e], e.id), i, same, [e], true);
        if (choice === 'keep') { e.reason = '冲突'; continue; }
        if (choice === 'file') remove(slot, same);
      }
      take(e);
    }
  }
  const tally = (...reasons) => entries.filter((e) => reasons.includes(e.reason)).length;
  const recs = entries.filter((e) => e.take).map(({ r: { id, ...rec } }) => rec);
  for (const r of drop) renew.delete(r);
  return { recs, entries, counts, clashes, drop, renew, outside, invalid, skipped: tally('已记'), overlap: tally('重叠'), clash: tally('冲突', '已换'), key, sig, slot: slotOf };
}

// 预览里的 recs 已经是差额，再去重一次会少记重复组。drop 是要换掉的旧记录。
export function applyImport(state, plan) {
  const recs = plan.recs.map((r) => cleanRec({ ...r, id: '' })).filter(Boolean);
  plan.refit = refit(state, plan.drop, recs);
  resolveLifts(state, recs);
  const now = (r) => { const x = plan.renew.get(r); if (!x) return r; if (r.k === 'set') return fillWith(r, x); const { timeUnknown, ...rest } = r; return { ...rest, name: x.name, t: x.t, ...(x.timeUnknown && { timeUnknown: true }), ...(x.prot != null && { prot: x.prot }), ...(x.nu && { nu: x.nu }) }; };
  state.recs = state.recs.filter((r) => !plan.drop.has(r)).map(now).concat(recs);
  return recs.length;
}

// 丢进来就入账。batch 记着这一批添了谁、换掉了谁：改一处选择就先撤掉整批再重记，撤回也靠它
export function unbatch(s, b) {
  if (!b) return s;
  const redo = b.refit || [], same = (x, y) => JSON.stringify(liftStyle(x)) === JSON.stringify(liftStyle(y));
  const lifts = s.lifts.filter((l) => b.had.has(l.id) || s.recs.some((r) => r.lift === l.id && !b.ids.has(r.id))).map((l) => {
    const x = redo.find((y) => y.to?.id === l.id), { id, name, bw, by, side, ...rest } = l;
    return x && same(l, x.to) ? { id, name, ...liftStyle(x.from), ...rest } : l; // 记法也还原。之后用户自己又改过的不动
  });
  for (const x of redo) if (!x.to && !lifts.some((l) => l.id === x.from.id)) lifts.push(x.from);
  return { ...s, recs: s.recs.filter((r) => !b.ids.has(r.id)).concat(b.gone), lifts, notes: b.notes || s.notes };
}
export function bookBatch(state, sources, opts, batch) {
  const base = unbatch(state, batch), plan = planImport(base, sources, opts), old = new Set(base.recs.map((r) => r.id));
  const next = { ...base, recs: base.recs.slice(), lifts: base.lifts.slice() };
  applyImport(next, plan);
  next.notes = withNotes(base, sources, opts);
  const renewed = [...plan.renew.keys()];
  return { next, plan, batch: { n: plan.recs.length, ids: new Set([...next.recs.filter((r) => !old.has(r.id)), ...renewed].map((r) => r.id)), gone: [...plan.drop, ...renewed], had: new Set(base.lifts.map((l) => l.id)), refit: plan.refit, notes: base.notes || [] } };
}

// 云端：以云端为准。上次从这些文件来的记录（cl 是文件名）先放一边，按这次读到的重新算一遍，再比出新增、改了、删了哪些。
// 手动记的、手动改过的没有 cl，只拿来比对，不动；这次没读出来的文件，它的记录原样留着。
export function planCloud(state, sources, opts = {}) {
  const read = new Set(sources.filter((s) => s.recs.length).map((s) => s.name)), mine = state.recs.filter((r) => read.has(r.cl));
  const plan = planImport({ ...state, recs: state.recs.filter((r) => !read.has(r.cl)) }, sources, opts);
  // 营养另外比：云端多写了几项是“补上”，不算改了；云端没写的，这里有就留着
  const whole = (r) => plan.sig(r) + JSON.stringify([r.km, r.timeUnknown]), left = new Map(), rest = [], filled = [];
  const pull = (e, fits) => { const l = left.get(whole(e.r)) || [], i = l.findIndex((r) => { const more = moreOf(r, e.r); return more && fits(more.length); }); return i < 0 ? null : l.splice(i, 1)[0]; };
  for (const r of mine) left.set(whole(r), [...(left.get(whole(r)) || []), r]);
  for (const e of plan.entries) if (e.take && !pull(e, (n) => !n)) rest.push(e);
  for (const e of rest.splice(0)) { const from = pull(e, () => true); if (from) filled.push({ e, from }); else rest.push(e); }
  // 以前没写几点、现在写了，或者多写了几公里，别的都一样：也是补上。没写几点的那个时间本来就是估的，换个估法不算改
  const bare = (r) => plan.sig({ ...r, t: '' }), late = (r, n) => (r.timeUnknown || r.t === n.t && !n.timeUnknown) && (r.km == null || r.km === n.km) && moreOf(r, n);
  const sameDish = (r, n) => r.k === 'food' && r.d === n.d && r.kcal === n.kcal && (r.t === n.t || r.timeUnknown && dishes(r, n)) && moreOf(r, n);
  const loose = new Map(); if (rest.length) for (const l of left.values()) for (const r of l) loose.set(bare(r), [...(loose.get(bare(r)) || []), { r, l }]);
  for (const e of rest.splice(0)) {
    const l = loose.get(bare(e.r)) || [], i = l.findIndex((x) => late(x.r, e.r));
    if (i < 0) { rest.push(e); continue; }
    const [{ r, l: home }] = l.splice(i, 1); home.splice(home.indexOf(r), 1); filled.push({ e, from: r });
  }
  // 同一天、同一顿、同样的热量，只是菜名换了写法：换上新名字，不算改了
  for (const e of rest.splice(0)) {
    const n = e.r, i = n.k !== 'food' ? -1 : [...left.values()].findIndex((l) => l.some((r) => sameDish(r, n)));
    if (i < 0) { rest.push(e); continue; }
    const home = [...left.values()][i]; filled.push({ e, from: home.splice(home.findIndex((r) => sameDish(r, n)), 1)[0], named: true });
  }
  const removed = [...left.values()].flat(), added = [], changed = [];
  for (const e of rest) {
    const i = removed.findIndex((r) => plan.slot(r) === plan.slot(e.r) && (r.k !== 'food' || r.t === e.r.t || dishes(r, e.r)));
    if (i < 0) added.push(e); else changed.push({ e, from: removed.splice(i, 1)[0] });
  }
  // 一份文件突然少了一大半的日子，多半是写月记的 AI 拿一天的内容盖掉了整份。先不跟着删，等用户说确实不要了（opts.gone）
  const spot = (r) => r.cl + r.d + (r.k === 'sleep'), still = new Set(sources.flatMap((s) => s.recs.map((r) => spot({ ...r, cl: s.name })))), kept = [];
  for (const { name } of opts.gone ? [] : sources) {
    const away = removed.filter((r) => r.cl === name && !still.has(spot(r)));
    if (away.length < 10 || away.length * 2 <= mine.filter((r) => r.cl === name).length) continue;
    const out = new Set(away); removed.splice(0, removed.length, ...removed.filter((r) => !out.has(r))); kept.push({ name, n: away.length, days: new Set(away.map((r) => r.d)).size });
  }
  return Object.assign(plan, { kept, mine: mine.length, added, changed, removed, filled, met: plan.entries.filter((e) => e.old && !e.take) }); // met 是以前导入过的同一条，从此算云端来的
}
export function bookCloud(state, sources, opts, batch) {
  const base = unbatch(state, batch), plan = planCloud(base, sources, opts), next = { ...base, lifts: base.lifts.slice() };
  const make = (e, id, old = e.old) => cleanRec({ ...fillWith(e.r, old), id, cl: sources[e.source].name });
  const put = [...plan.met.map((e) => make(e, e.old.id)), ...plan.filled.map((x) => make(x.e, x.from.id, x.from)), ...plan.changed.map((x) => make(x.e, x.from.id)), ...plan.added.map((e) => make(e, ''))];
  const redo = refit(next, [...plan.changed.map((x) => x.from), ...plan.removed, ...plan.drop], put, plan.entries.map((e) => e.r));
  resolveLifts(next, put);
  const gone = [...plan.met.map((e) => e.old), ...plan.filled.map((x) => x.from), ...plan.changed.map((x) => x.from), ...plan.removed, ...plan.drop], out = new Set(gone);
  next.recs = base.recs.filter((r) => !out.has(r)).concat(put);
  next.notes = withNotes(base, sources, { ...opts, kept: plan.kept.map((x) => x.name) });
  return { next, plan, batch: { n: plan.added.length + plan.changed.length + plan.removed.length, ids: new Set(put.map((r) => r.id)), gone, had: new Set(base.lifts.map((l) => l.id)), refit: redo, notes: base.notes || [] } };
}

export function mergeRecs(state, incoming) {
  const added = applyImport(state, planImport(state, [{ recs: incoming }]));
  return { added, skipped: incoming.length - added };
}

// ---------- 备份 ----------
export const backupText = (state) => JSON.stringify({ app: 'roushen-securities', v: 1, at: new Date().toISOString(), state: { ...state, settings: { ...state.settings, ai: { ...state.settings.ai, key: '' }, cloud: { ...state.settings.cloud, url: '' } } } });
export function readBackup(str) {
  let o; try { o = JSON.parse(str); } catch { throw new Error('这个文件读不出来，可能没下载完整'); }
  if (o?.app !== 'roushen-securities' || !o.state) throw new Error('这不是肉身证券的备份文件');
  const s = cleanState(o.state);
  if (!s.profile) throw new Error('备份里没有开户资料，恢复不了');
  return s;
}

// ---------- 存在本机 ----------
const DB = 'roushen', KEY = 'state';
let dbp;
const db = () => (dbp ||= new Promise((ok, no) => {
  const q = indexedDB.open(DB, 1);
  q.onupgradeneeded = () => q.result.createObjectStore('kv');
  q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
}));
const run = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
let ch;
const channel = () => (typeof BroadcastChannel === 'undefined' ? null : (ch ||= new BroadcastChannel(DB)));

export async function load() { const s = await run('readonly', (o) => o.get(KEY)); return s ? cleanState(s) : emptyState(); }
export async function save(state) { await run('readwrite', (o) => o.put(JSON.parse(JSON.stringify(state)), KEY)); channel()?.postMessage('changed'); }
export const onOtherTab = (f) => { const c = channel(); if (c) c.onmessage = f; };
