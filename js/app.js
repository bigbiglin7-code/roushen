import * as E from './engine.js';
import * as S from './store.js';
import * as V from './pages.js';
import { say as roast, kindOf, foodFacts, orderContext, overPoints } from './roast.js';
import { findFood, catOf, findLift, findMove, SPORTS } from './foods.js';
import { html, toStr, f1, sg, pc, ink, hrsCn, hrs, md, wk, MASK, kindOfLift, unitOf, valueText } from './ui.js';
import { groupMoves, crossMark } from './charts.js';
import { readInputs, readPaste, readTable, TEMPLATE, ASK_AI } from './importers.js';
import { drawCard } from './card.js';
import { encode, decode } from './share.js';
import { demoState } from './demo.js';
import { KINDS, recognize } from './ai.js';
import { NUTRIENTS } from './nutrition.js';
import { fetchCloud, readCloud, folderIds, scriptFor, scriptUrl } from './cloud.js';
import { TEMPLATE_TEXT, fixText } from './template.js';

const $ = (q, el = document) => el.querySelector(q), app = $('#app');
let real = S.emptyState(), demo = null, m = null, pos = null, C = null, R = null;
const now = () => new Date(), clock = () => E.hm(now()), realToday = () => E.tradeDate(now());
const defT = () => (ui.date === realToday() ? clock() : '12:30'); // 补记以前的账，时间先给中午
const newBuy = (t = defT()) => ({ name: '', size: 1, kcal: 0, t, q: '', src: '', prot: '', nu: {} });
const newForm = (p) => (p ? { name: p.name, sex: p.sex, age: Number(realToday().slice(0, 4)) - p.birthYear, cm: p.cm, startKg: p.startKg, targetKg: p.targetKg ?? '', goal: p.goal, activity: p.activity, fast52: !!p.fast52, win: E.winAt(p, realToday()) != null, winAt: E.winAt(p, realToday()) ?? p.win?.findLast((x) => x.at != null)?.at ?? 12, prot: p.prot ?? '', caf: p.caf ?? '' } : { name: '', sex: 'm', age: '', cm: '', startKg: '', targetKg: '', goal: 'cut', activity: 1.2, fast52: false, prot: '', caf: '' });
const newDiet = (from = '') => ({ n: 14, from, top: 0, back: false });
const newImport = () => ({ span: '365', page: 0, omit: [], excluded: [], choices: {}, fallback: 'keep', clashPage: 0, text: '' });
const newCloud = () => ({ folders: '', docs: false, url: '', err: '', busy: false });
const newMove = () => ({ name: '', kind: 'kg', side: false, tag: '', q: '', lib: '' });
const styleOf = (kind, side) => ({ ...(kind === 'bw' ? { bw: true } : kind === 'kg' ? {} : { by: kind }), ...(side ? { side: true } : {}) });
const ui = { tab: 'line', k: { n: {}, off: 0, sub: 'vol' }, date: realToday(), today: realToday(), open: null, rep: 'day', heat: 2, buy: newBuy(clock()), sell: { tab: 'lift', tag: '', name: '跑步', own: null, min: 30, t: clock() }, move: newMove(), set: {}, form: newForm(), pending: null, imp: newImport(), last: null, ai: null, cloud: newCloud(), cloudBusy: false, diet: newDiet(), fold: {} };
const st = () => demo || real;

// ---------- 组装给页面用的数据 ----------
function compute() {
  const s = st();
  ui.today = realToday();
  if (ui.date > ui.today) ui.date = ui.today;
  if (s.profile) { m = E.buildMarket(s, ui.today); pos = E.position(s, m); } else { m = null; pos = null; }
  C = context();
}
function blankDay(d) {
  const p = st().profile, en = E.energy(p, p.startKg, d);
  return { d, plan: null, aim: null, win: null, prev: 1000, o: 1000, c: 1000, h: 1000, l: 1000, chg: 0, pct: 0, parts: { food: 0, weight: 0, train: 0, sleep: 0 }, path: [], prs: [], halted: true, nu: {}, nuN: {}, foods: 0, macOn: false, carbPct: null, lipPct: null, prot: null, protOn: false, protGoal: E.protGoal(p, p.startKg), intake: 0, burn: 0, base: en.burn, quota: en.quota, fuse: en.fuse, line: en.fuse, budget: en.quota, left: en.quota, gap: null, kg: null, body: p.startKg, sleep: null, fused: false, fast: false, noFast: null, ask: false, under: null };
}
function context() {
  const s = st(), heat = s.profile ? s.settings.heat : ui.heat, mask = !!s.settings.maskAll, hour = demo ? 22.5 : E.tradeHour(clock());
  const live = (day) => (day.d === ui.today && !demo ? hour : null);
  const c = {
    s, m, pos, ui, demo: !!demo, mask, hour, today: ui.today, date: ui.date, clock: clock(),
    day: m && (m.by.get(ui.date) || blankDay(ui.date)),
    say: (key, vars = {}, seed = ui.today) => roast(key, { heat, clean: s.settings.clean, bmi: pos?.bmi ?? 0, seed, ...vars }),
    hasProt: s.recs.some((x) => x.prot != null), hasNu: s.recs.some((x) => x.nu), hasCaf: s.recs.some((x) => x.nu?.caf != null),
    lift: (id) => s.lifts.find((l) => l.id === id) || { name: '已删动作' },
    sleepKind: (h) => (h >= 7 ? 'good' : h >= 6 ? 'mid' : 'bad'),
    kind: (day) => kindOf(day, live(day)),
    vars(day) {
      const sl = day.path.find((e) => e.part === 'sleep')?.rec;
      const timed = sl && !sl.timeUnknown && E.bedKnown(sl);
      const lastTrain = m.days.findLast((d) => d.d <= day.d && d.path.some((e) => e.part === 'train' && e.rec));
      const idle = lastTrain && E.dayDiff(lastTrain.d, day.d);
      return {
        ...foodFacts(day, s), burn: day.burn || null, idle: idle > 3 ? idle : null,
        quota: day.quota, fuse: day.fuse, least: E.FAST.min, intake: day.intake, over: day.left < 0 ? -day.left : null, sleep: day.sleep == null ? null : hrsCn(day.sleep),
        bed: timed && E.hourOf(sl.bed) < 6 ? sl.bed : null, up: timed ? sl.up : null,
        day: s.profile.goal === 'cut' ? E.dayDiff(E.firstDate(s, ui.today), day.d) + 1 : null, lift: day.prs.length ? c.lift(day.prs[0]).name : null, kg: mask ? null : pos.now.toFixed(1),
      };
    },
    bannerKind() {
      const t = m.today, y = m.days.at(-2);
      const kind = y?.fused && t.intake < 800 ? 'fused' : kindOf(t, live(t));
      return t.aim && ['open', 'halted', 'quiet'].includes(kind) ? 'plan' : kind;
    },
    buyLine() {
      const { key, vars } = orderContext(c.day, ui.buy, s, ui.date === ui.today ? hour : null);
      return c.say(key, vars, ui.date);
    },
    hello() {
      const f = ui.form, kg = Number(f.startKg), cm = Number(f.cm);
      if (s.profile && !demo) return '资料改了，指数会按新目标重算。';
      return roast(f.goal === 'cut' ? 'hello' : `hello.${f.goal}`, { heat: ui.heat, clean: s.settings.clean, bmi: kg > 0 && cm > 100 ? E.bmi(kg, cm) : 0, seed: kg > 0 ? 'a' : 'b', kg: !mask && kg > 0 ? kg : null });
    },
    formPreview() { const p = formProfile(); return p.cm > 0 && p.startKg > 0 && p.birthYear ? E.energy(p, p.startKg, ui.today, demo ? null : m?.usual) : null; },
  };
  return c;
}
function formProfile() {
  const f = ui.form, n = (v) => (String(v ?? '').trim() === '' ? 0 : Number(v)), age = n(f.age);
  const win = E.setWin(!demo && real.profile?.win, ui.today, f.win ? Number(f.winAt) || 12 : null);
  return { name: String(f.name || '').trim().slice(0, 14) || '无名营业部', sex: f.sex, birthYear: age ? Number(ui.today.slice(0, 4)) - Math.round(age) : 0, cm: n(f.cm), startKg: n(f.startKg), targetKg: E.GOALS[f.goal].dir ? n(f.targetKg) || null : null, goal: f.goal, activity: Number(f.activity) || 1.2, startDate: (!demo && real.profile?.startDate) || ui.today, ...(f.fast52 && { fast52: true }), ...(win.length && { win }), ...(n(f.prot) && { prot: Math.round(n(f.prot)) }), ...(n(f.caf) && { caf: Math.round(n(f.caf)) }) };
}

// ---------- 路由 ----------
const path = () => location.hash.slice(1) || '/';
const go = (p) => { if (path() === p) render(true); else location.hash = p; };
function view() {
  const [, a, b] = path().split('/');
  if (!st().profile && !['import', 'note', 'open'].includes(a)) return V.open(C);
  switch (a) {
    case 'pos': return V.position(C);
    case 'trade': return V.trade(C);
    case 'diet': return V.diet(C);
    case 'buy': return V.buy(C);
    case 'sell': return V.sell(C);
    case 'move': return V.moves(C);
    case 'lift': return V.lift(C, decodeURIComponent(b || ''));
    case 'night': return V.night(C);
    case 'weigh': return V.weigh(C);
    case 'rank': return V.rank(C);
    case 'report': return V.report(C, (R = makeReport()));
    case 'open': return V.open(C);
    case 'me': return V.me(C);
    case 'note': if (!ui.imp.sources?.length) { ui.imp.paste = true; delete ui.imp.sources; } // 接着往下走
    case 'import': return V.importer(C, ui.imp.sources && !ui.imp.mapping && !ui.imp.busy ? importPlan() : null);
    case 'cloud': return V.cloud(C);
    case 'ai': ui.ai ||= { ...pickAi(st().settings.ai) }; return V.ai(C, KINDS);
    default: return V.home(C);
  }
}
const pickAi = (a) => (a.kind && KINDS[a.kind] ? a : { kind: Object.keys(KINDS)[0], base: Object.values(KINDS)[0].base, model: '', key: '' });
let shown = '';
function render(top = false) {
  compute();
  const keep = !top && shown === path() ? $('main')?.scrollTop : 0, f = document.activeElement?.dataset, sel = f?.act && `[data-act="${f.act}"]${f.v != null ? `[data-v="${CSS.escape(f.v)}"]` : ''}${f.id != null ? `[data-id="${CSS.escape(f.id)}"]` : ''}`;
  hideTip();
  app.innerHTML = toStr(view());
  app.classList.toggle('msk', C.mask);
  if (shown === path() && sel) $(sel, app)?.focus({ preventScroll: true });
  shown = path();
  if (keep) $('main').scrollTop = keep;
  const cv = $('#card'); if (cv) drawCard(cv, R);
}
const paint = (id, h) => { const el = document.getElementById(id); if (el) el.innerHTML = toStr(h); };
const paintTicket = () => { paint('ticket', V.ticket(C)); paint('foot', V.buyFoot(C)); };

// ---------- 存 ----------
let saving = Promise.resolve();
function persist() {
  if (demo) return saving;
  const copy = real;
  return (saving = saving.then(() => S.save(copy)).catch((e) => { console.error(e); toast('没存上：这个浏览器不让存数据，可能是无痕模式或空间满了'); }));
}
const change = (f) => { f(st()); persist(); render(); };
const held = () => [ui.last, ui.imp.batch].flatMap((b) => b?.gone || []); // 上一批导入换下来的旧记录，撤回时会回来，合并动作时要一起改
function add(rec, line) {
  const r = S.cleanRec({ ...rec, d: ui.date });
  if (!r) { toast('这笔数字不对，检查一下'); return false; }
  st().recs.push(r); persist(); compute(); if (line) toast(line(r));
  return true;
}

// ---------- 提示 ----------
let tt;
function toast(text, undo, ms = undo ? 7000 : 3500) {
  $('#toast')?.remove(); clearTimeout(tt);
  const el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); el.append(Object.assign(document.createElement('span'), { textContent: text }));
  if (undo) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: undo[0] }); b.onclick = () => { el.remove(); undo[1](); }; el.append(b); }
  document.body.append(el); tt = setTimeout(() => el.remove(), ms);
}
// 弹窗：关闭时当场移除，不等 close 事件（页面在后台时那个事件会迟迟不来）
let shut = () => {};
function dialog(body, onButton, onShut) {
  shut();
  const d = document.createElement('dialog'); d.innerHTML = toStr(body);
  shut = () => { shut = () => {}; d.close(); d.remove(); onShut?.(); };
  d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) onButton(b.value, b); });
  d.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
  document.body.append(d); d.showModal();
}
const confirmBox = (text, ok) => new Promise((done) => {
  dialog(html`<p>${text}</p><div class="two"><button type="button" class="btn line" value="">先不要</button><button type="button" class="btn red" value="1">${ok}</button></div>`, (v) => { done(!!v); shut(); }, () => done(false));
});
function download(blob, name) { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 局域网 http 下没有剪贴板权限，用老办法 */ }
  const t = Object.assign(document.createElement('textarea'), { value: text, readOnly: true }); t.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px'; document.body.append(t);
  t.select(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* 下面改成手动复制 */ }
  t.remove();
  if (!ok) dialog(html`<p>这个浏览器不让自动复制，长按下面这段，全选后复制：</p><textarea class="codebox" readonly rows="6">${text}</textarea><div class="stack"><button type="button" class="btn line" value="">关闭</button></div>`, () => shut());
  return ok;
}

// ---------- 战报 ----------
function trainText(day) {
  const l = st().recs.filter((r) => r.d === day.d && (r.k === 'set' || r.k === 'cardio')), n = l.filter((r) => r.k === 'set').length, min = l.reduce((a, r) => a + (r.k === 'cardio' ? r.min : 0), 0);
  return [n && `${n} 组`, min && `${min} 分`].filter(Boolean).join('+') || '没练';
}
function factLine(kind, t, v, masked) {
  if (kind === 'fused') return `全天只吃 ${t.intake} 千卡，尾盘熔断，跌 ${f1(-(t.path.find((e) => e.label === 'fuse')?.pts ?? 0))} 点。`;
  if (kind === 'fast') return `5+2 断食日，吃了 ${t.intake} 千卡，不熔断。`;
  if (kind === 'sleepless') return `只睡 ${hrsCn(t.sleep)}，低开 ${f1(Math.abs(t.parts.sleep))} 点。`;
  if (kind === 'over' && v.loss >= 0.05) {
    const name = v.minutes || v.repeat ? '这笔' : v.food || '这笔';
    return (v.trained && t.parts.train > 0.05 ? `训练挣了 ${f1(t.parts.train)} 点，` : `超支 ${-t.left} 千卡，`) + `${v.t ? v.t + ' ' : ''}${name}赔了 ${f1(v.loss)} 点。`;
  }
  if (kind === 'pr') {
    const h = E.liftHistory(st(), { ...m, today: t }, t.prs[0]), l = h.lift;
    if (masked && l?.bw) return ''; // 自重动作的估算最大重量包含体重
    const p = h.pts.find((x) => x.d === t.d), old = Math.max(...h.pts.filter((x) => x.d < t.d).map((x) => x.v)), up = Number.isFinite(old) && p.v > old + 0.05;
    if (l?.by) return up || !p.kg ? `单组 ${valueText(l, p.v)}${up ? `，比前高多 ${valueText(l, p.v - old)}` : ''}。` : `负重加到 ${p.kg} 公斤，单组 ${valueText(l, p.v)}。`;
    return `估算最大 ${f1(p.v)} 公斤${up ? `，比前高多 ${f1(p.v - old)}` : ''}。`;
  }
  if (kind === 'good') return `练掉 ${t.burn} 千卡${t.intake ? `，吃进 ${t.intake}，还剩 ${t.left}` : ''}。`;
  if (kind === 'quiet' || kind === 'open') return `${kind === 'open' ? '目前' : '全天'}成交 ${groupMoves(t).length} 笔，振幅 ${f1(t.h - t.l)} 点。`;
  return '';
}
function reportBody(kind, t, v, masked, T, hard) {
  if (!hard) return factLine(kind, t, v, masked) + T('body');
  // 狠档把吐槽留到最后。正文有具体记录时，不再接一句泛泛的评价。
  if (kind === 'over') return (v.kcal != null ? T('body') + '\n' : '') + overPoints(t, v);
  return factLine(kind, t, v, masked) || T('body');
}
function makeReport() {
  const s = st(), masked = s.settings.maskReport || C.mask, seat = s.profile.name;
  if (ui.rep === 'week') {
    const l = m.days.slice(-7), p7 = E.pct7(m), k = p7 > 0.3 ? 'up' : p7 < -0.3 ? 'down' : 'flat', avg = (f) => { const v = l.map(f).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const w = m.weighs.filter((x) => x.d >= l[0].d), worst = l.reduce((a, b) => (b.pct < a.pct ? b : a)), up = l.filter((x) => x.chg > 0.05).length, down = l.filter((x) => x.chg < -0.05).length, fused = l.filter((x) => x.fused).length, fast = l.filter((x) => x.fast && x.d < ui.today).length, prots = l.filter((x) => x.protOn && (x.d < ui.today || demo));
    const week = { overDays: l.filter((x) => x.left < 0).length, shortNights: l.filter((x) => x.sleep != null && x.sleep < 6).length, fused };
    const V7 = (p) => C.say(`week.${k}.${p}`, week), sl = avg((x) => x.sleep), gap = avg((x) => (x.ask || x.d === ui.today && !demo && C.hour < 22 ? null : x.gap));
    const detail = s.settings.heat === 2 && !week.overDays && !week.shortNights ? '' : V7('body');
    const d = { up: p7 >= 0, date: `${md(l[0].d)} 到 ${md(l.at(-1).d)}`, pct: pc(p7), close: `收于 ${f1(m.today.c)} 点`, rating: V7('rating'), bars: l, title: V7('title'), body: `收红 ${up} 天，收绿 ${down} 天${fused ? `，熔断 ${fused} 次` : ''}${fast ? `，断食 ${fast} 天` : ''}。${prots.length > 2 ? `蛋白质够的有 ${prots.filter((x) => x.prot >= x.protGoal).length} 天。` : ''}${worst.pct < -0.05 ? `最惨是 ${md(worst.d)}，跌 ${f1(-worst.chg)} 点。` : ''}${detail}`, last: V7('last'), seat,
      stats: [['平均睡眠', sl == null ? '--' : hrs(sl)], ['训练', `${l.filter((x) => x.burn > 0).length} 天`], ['日均缺口', gap == null ? '--' : String(Math.round(gap))], ['体重变化', masked ? '█.█' : w.length > 1 ? `${sg(w.at(-1).kg - w[0].kg)} kg` : '--']] };
    return { ...d, alt: `周报，近 7 日 ${d.pct}，${d.title.replace('\n', '')}${d.body}${d.last}` };
  }
  const t = C.day, kind = C.kind(t), v = C.vars(t), T = (p) => C.say(`${kind}.${p}`, v, t.d), live = t.d === ui.today && !demo && C.hour < 22;
  if (masked) v.kg = null;
  const body = reportBody(kind, t, v, masked, T, s.settings.heat === 2);
  const d = { up: t.chg >= 0, date: `${t.d} ${wk(t.d)}`, pct: pc(t.pct), close: `${live ? '现报' : '收于'} ${f1(t.c)} 点`, rating: T('rating'), title: T('title'), body, last: T('last'), seat,
    path: [[7, t.path[0]?.part === 'sleep' ? t.o : t.prev], ...t.path.filter((e, i) => !(i === 0 && e.part === 'sleep')).map((e) => [e.h, e.v])],
    stats: [['睡眠', t.sleep == null ? '没记' : hrs(t.sleep)], ['训练', trainText(t)], [live ? '可用' : '缺口', live ? String(V.leftNow(t)) : t.gap == null ? (t.under === 'forgot' ? '漏记' : '没记') : String(t.gap)], ['体重', masked ? MASK : t.kg ? `${t.kg.toFixed(1)} kg` : '没称']] };
  return { ...d, alt: `${d.date} 战报，${d.pct}，评级${d.rating}。${d.title.replace('\n', '')}${d.body}${d.last}` };
}
async function saveCard() {
  const blob = await new Promise((ok) => $('#card').toBlob(ok, 'image/png')), name = `肉身证券-${ui.rep === 'week' ? '周报-' + ui.today : '战报-' + ui.date}.png`, file = new File([blob], name, { type: 'image/png' }), url = URL.createObjectURL(blob);
  const can = !!navigator.canShare?.({ files: [file] });
  dialog(html`<img src="${url}" alt="战报图"><p>手机上长按图片也能存到相册。</p><div class="stack">${can && html`<button type="button" class="btn red" value="share">分享或存到相册</button>`}<button type="button" class="btn ${can ? 'line' : 'red'}" value="save">下载图片</button><button type="button" class="btn line" value="">关闭</button></div>`, (v) => {
    if (v === 'share') navigator.share({ files: [file] }).catch(() => { /* 用户取消分享 */ });
    else if (v === 'save') download(blob, name); else shut();
  }, () => URL.revokeObjectURL(url));
}

// ---------- 导入 ----------
function importOpts() {
  if (ui.imp.cloud) return cloudOpts(ui.imp);
  const { sources, omit, excluded, choices, fallback } = ui.imp, span = sources.every((s) => s.chat) ? 'all' : ui.imp.span; // 一段话没有范围可选
  const from = span === 'custom' ? ui.imp.from : span === 'all' ? '1990-01-01' : E.addDays(ui.today, 1 - Number(span));
  const to = span === 'custom' && ui.imp.to < ui.today ? ui.imp.to : ui.today;
  return { from, to, omit, excluded, choices, fallback };
}
const importPlan = () => (ui.imp.cloud ? S.planCloud : S.planImport)(!st().profile && ui.pending ? { ...st(), recs: ui.pending } : S.unbatch(st(), ui.imp.batch), ui.imp.sources, importOpts());
const knownNow = () => { const { lifts, sports, foods } = st(); return { lifts, sports, foods, kg: C.day?.body ?? 65 }; };
// 离开结果页或又丢了一份进来，上一批还能撤回
function freshImport(more) {
  if (ui.imp.batch?.ids.size || ui.imp.batch?.gone.length) ui.last = ui.imp.batch;
  ui.imp = { ...newImport(), ...more };
}
function undoBatch(b) { ui.last = null; change((x) => Object.assign(x, S.unbatch(x, b))); toast('撤回了，账本回到记之前'); }
// 读完就入账；之后每改一处（取消一条、改热量、选冲突），都撤掉这一批按新的重记
async function book(first, draw = true) {
  const u = ui.imp;
  if (!st().profile || !u.sources || u.mapping) { if (draw) render(first); return; }
  const { next, batch } = (u.cloud ? S.bookCloud : S.bookBatch)(st(), u.sources, importOpts(), u.batch);
  if (u.cloud) next.settings = { ...next.settings, cloud: { ...next.settings.cloud, at: u.at, pass: u.pass } };
  if (demo) demo = next;
  else if (first) {
    try { await saveImport(next); } catch (e) { delete u.busy; delete u.sources; u.err = importError(e); render(true); return; }
    delete u.busy;
  } else { real = next; persist(); }
  u.batch = batch;
  if (draw) render(first);
}

const importError = (e) => e?.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '读取失败，请检查格式，或将云端文件完整下载到本机';
async function importFiles(files, mode) {
  if (!files.length || ui.imp.busy) return;
  const u = ui.imp;
  u.err = ''; u.busy = `正在读取 ${files.length} 个文件`;
  render(true);
  try {
    if (mode === 'restore') {
      if (demo) throw new Error('请先退出演示账户，再恢复本机备份');
      const original = real, restored = S.readBackup(await files[0].text());
      if (u !== ui.imp) return;
      delete u.busy; render();
      const ok = await confirmBox(`备份有 ${restored.recs.length} 条记录，席位名“${restored.profile.name}”。\n恢复将替换本机资料和 ${real.recs.length} 条现有记录。`, '确认替换');
      if (!ok || u !== ui.imp) return;
      if (original !== real) throw new Error('其他页面已更新本机数据，请重新确认');
      restored.settings.ai.key = real.settings.ai.key; restored.settings.cloud.url = real.settings.cloud.url;
      await saveImport(restored);
      ui.pending = null; ui.ai = null; ui.form = newForm(real.profile);
      ui.date = realToday(); go('/'); const said = `已恢复 ${real.recs.length} 条记录`; toast(said); tidy(said + '，');
      return;
    }
    if (files.length === 1 && /\.json$/i.test(files[0].name) && files[0].size < 64e6 && /"app"\s*:\s*"roushen-securities"/.test(await files[0].slice(0, 400).text())) { delete u.busy; importFiles(files, 'restore'); return; }
    const sources = await readInputs(files, { today: ui.today, day: ui.date, known: knownNow(), mode: mode === 'add' ? 'auto' : mode, onProgress(p) {
      const el = $('#ip');
      if (u === ui.imp && el) el.style.width = `${Math.round(p * 100)}%`;
    } });
    if (u !== ui.imp) return;
    const all = mode === 'add' ? [...u.sources, ...sources] : [...sources, ...(u.attach || [])];
    if (all.length > 400) throw new Error('一批最多 400 份文件，请分批来');
    if (!u.sources) u.span = all.some((s) => s.kind === 'apple') ? '365' : 'all';
    u.sources = all; u.page = 0;
    if (all.length === 1 && sources[0].table && sources[0].error) startMapping(0);
  } catch (e) { u.err = importError(e); }
  if (u !== ui.imp) return;
  delete u.busy;
  if (u.err) render(true); else await book(true);
}

async function importText(text) {
  const u = ui.imp;
  u.err = ''; u.text = text;
  try {
    const r = readPaste(text, { today: ui.today, day: ui.date, now: ui.date === ui.today ? clock() : null, known: knownNow() });
    if (r.kind === 'backup') throw new Error('这是备份文件的内容，直接把备份文件丢进来就能恢复');
    if (!r.recs.length && !r.table && !r.asks?.length) throw new Error(r.miss?.length ? `没认出能记的。“${r.miss[0].text}”：${r.miss[0].why}` : '没认出能记的。写清吃了什么、睡了多久，或者哪个动作做了几组几次');
    u.sources = [{ ...r, name: '写的文字' }, ...(u.attach || [])]; u.page = 0;
    if (r.table && r.error) startMapping(0);
  } catch (e) { u.err = importError(e); }
  if (u.err) render(true); else await book(true);
}

function startMapping(i) {
  const u = ui.imp;
  u.mapping = { i, roles: [...u.sources[i].table.roles] };
}
function applyMapping() {
  const u = ui.imp, { i, roles } = u.mapping, source = u.sources[i];
  const assigned = roles.filter(Boolean);
  try {
    if (new Set(assigned).size !== assigned.length) throw new Error('同一个字段只能选一次，请把多余的列设为「忽略」');
    const table = { ...source.table, roles };
    Object.assign(source, readTable(table, ui.today, knownNow()), { table, error: '' });
    delete u.mapping;
    u.page = 0; u.choices = {}; u.excluded = u.excluded.filter((id) => !id.startsWith(i + '-'));
  } catch (e) { u.mapping.err = importError(e); }
  book(!u.batch);
}

async function saveImport(next) {
  const u = ui.imp, original = real;
  u.busy = '正在保存到本机'; render(true);
  await saving;
  if (original !== real || u !== ui.imp) throw new Error('本机数据有变化，请重新预览');
  try { await S.save(next); }
  catch { throw new Error('没有保存成功。请检查浏览器存储权限和可用空间，原记录未替换'); }
  real = next;
}

// 还没开户：先留着，开户时一起入账
function holdImport() {
  const u = ui.imp;
  if (u.busy || !u.sources || u.mapping || st().profile) return;
  const plan = importPlan(), { recs } = plan;
  if (!recs.length) return;
  ui.pending = Object.assign([...(ui.pending || []).filter((r) => !plan.drop.has(r)), ...recs], { notes: S.withNotes({ notes: ui.pending?.notes }, u.sources, importOpts()) });
  const w = recs.filter((r) => r.k === 'weight').sort((a, b) => b.d.localeCompare(a.d))[0];
  if (w && !ui.form.startKg) ui.form.startKg = Math.round(w.kg * 10) / 10;
  go('/open');
}

// ---------- 云端更新 ----------
const cloudOpts = (u) => ({ to: ui.today, choices: { ...st().settings.cloud.choices, ...u.choices }, pass: u.pass, gone: u.gone });
const setCloud = (more) => change((s) => { s.settings.cloud = { ...s.settings.cloud, ...more }; });
// 云端来的一条在这里改了、删了：从此不跟云端
const leave = (s, r) => { if (r.cl) s.settings.cloud.pass.push(S.passKey(s, r)); };
const rejoin = (s, r) => { const l = s.settings.cloud.pass, i = r.cl ? l.lastIndexOf(S.passKey(s, r)) : -1; if (i >= 0) l.splice(i, 1); };
const watched = (notes) => JSON.stringify([...E.watchDays(notes)]);
async function cloudUpdate(url = real.settings.cloud.url) {
  const from = path(), files = await fetchCloud(url), sources = readCloud(files, { today: ui.today, known: knownNow() });
  if (demo || !real.profile) return;
  if (!sources.some((x) => x.recs.length)) throw new Error(`云端有 ${files.length} 份文件，没有一份读得出记录。${sources[0].error || ''}`);
  const u = { ...newImport(), cloud: true, sources, at: Date.now(), pass: real.settings.cloud.pass.slice() }, plan = S.planCloud(real, sources, cloudOpts(u)), { cloud } = real.settings;
  if (url !== cloud.url) setCloud({ url }); // 读得出来就算接上了
  const n = plan.added.length + plan.changed.length + plan.removed.length, asked = plan.clashes.filter((c) => !cloud.choices[c.id]).length;
  const show = () => { const p = path(); if (p === '/import') { freshImport(); ui.imp = u; book(true); return; } addEventListener('hashchange', () => { ui.imp = u; book(true); }, { once: true }); location.hash = '/import'; };
  const off = sources.reduce((k, s) => k + (s.issues?.length || 0), 0);
  // 数都没变，说明可能改了：直接换上，不用专门看一页
  if (!n && !asked && !plan.met.length && !plan.filled.length && !plan.kept.length) {
    const notes = S.withNotes(real, sources, { to: ui.today }), line = JSON.stringify(notes) === JSON.stringify(real.notes || []) ? '读过了，云端没有新的改动' : watched(notes) !== watched(real.notes) ? '手表活动量有更新，额度重算了' : '数字没变，说明换成了新的';
    change((s) => { s.notes = notes; s.settings.cloud = { ...s.settings.cloud, url, at: u.at }; });
    if (off) toast(`${line}。有 ${off} 行没按模板写`, ['看看', show], 20000); else toast(line);
    return;
  }
  // 一下子少了一大半，多半是云端那份没写完或放错了，先问一句
  if (plan.removed.length > 20 && plan.removed.length * 2 > plan.mine && !await confirmBox(`云端比上次少了 ${plan.removed.length} 条，超过一半。\n要是月记没写完整，先别更新。`, '照样更新')) return;
  if (path() === from && !$('dialog')) show(); else toast(plan.kept.length ? '云端有份月记像被盖掉了，旧记录先留着' : `云端读好了，${n ? `${n} 处更新` : `${plan.filled.length} 条补全了`}`, ['看看', show], 20000);
}

// 直接拖进窗口，或在页面上粘贴文件：在哪一页都接得住
function inbox(files, text) {
  if (ui.imp.busy || !files.length && !text.trim() || $('dialog')) return;
  const read = () => (files.length ? importFiles(files, 'auto') : importText(text));
  if (path() === '/note') { freshImport({ paste: true }); read(); return; }
  addEventListener('hashchange', read, { once: true }); location.hash = '/note';
}

// ---------- 点击 ----------
const setDay = (d) => { ui.date = d > ui.today ? ui.today : d; ui.open = null; ui.buy.t = ui.sell.t = defT(); render(); };
const chooseFood = (f) => { Object.assign(ui.buy, { name: f.name, kcal: f.kcal[ui.buy.size], ...(ui.buy.src === 'ai' && { prot: '', nu: {} }), src: '' }); // 照片估的营养是上一样东西的，换了就不要了
  compute(); paint('found', V.foundList(C)); paintTicket(); };
// 换账本时收掉旧提示，免得“撤回”把演示数据写进真实账本
const setDemo = (on) => { $('#toast')?.remove(); ui.imp = newImport(); ui.last = null; demo = on ? demoState(realToday()) : null; ui.date = realToday(); ui.open = null; ui.set = {}; ui.buy = newBuy(); go('/'); };
const act = {
  tab: (d) => { ui.tab = d.v; ui.k.off = 0; render(); },
  ksub: (d) => { ui.k.sub = d.v; render(); },
  kzoom: (d) => { const v = V.kView(C); hideTip(); setK({ n: Math.round(v.n * (d.v > 0 ? 0.7 : 1.45)), off: v.off }); },
  day: (d) => setDay(E.addDays(ui.date, Number(d.v))),
  goday: (d) => { ui.date = d.d; if (path() === '/diet') ui.diet.back = true; },
  // 点日期弹出月历。按钮的值是日期，m: 开头的是翻月份
  cal: (d) => {
    const list = d.v === 'diet', on = list ? ui.diet.from || ui.today : ui.date;
    dialog(V.calendar(C, on.slice(0, 7), on), (v, b) => {
      if (v.startsWith('m:')) { const box = $('dialog'), name = b.getAttribute('aria-label'); box.innerHTML = toStr(V.calendar(C, v.slice(2), on)); ($(`[aria-label="${name}"]:not(:disabled)`, box) || $('[aria-label="上个月"]', box)).focus(); return; }
      shut(); if (!v) return;
      if (list) { ui.diet = newDiet(v < ui.today ? v : ''); render(true); } else setDay(v);
    });
    $('dialog').classList.add('calbox'); $('dialog [aria-current]')?.focus();
  },
  'diet-more': () => { ui.diet.n += 14; render(); },
  'diet-top': () => { ui.diet = newDiet(); render(true); },
  under: (d) => change((s) => { if (d.v) s.days[d.d] = { under: d.v }; else delete s.days[d.d]; }),
  'open-row': (d) => { if (d.id) { ui.open = ui.open === d.id ? null : d.id; render(); } },
  del: (d) => {
    const s = st(), i = s.recs.findIndex((r) => r.id === d.id); if (i < 0) return;
    const [r] = s.recs.splice(i, 1); leave(s, r); ui.open = null; persist(); render();
    toast('撤单了', ['撤回', () => { st().recs.push(r); rejoin(st(), r); persist(); render(); }]);
  },
  food: (d) => { const f = findFood(d.v, st().foods); if (f) chooseFood(f); },
  'food-new': () => { Object.assign(ui.buy, { name: ui.buy.q.trim().slice(0, 30), kcal: [350, 600, 1000][ui.buy.size], src: 'new' }); compute(); paint('found', V.foundList(C)); paintTicket(); },
  size: (d) => { const b = ui.buy, f = findFood(b.name, st().foods), old = b.size; b.size = Number(d.v); const k = [0.6, 1, 1.6][b.size] / [0.6, 1, 1.6][old], by = (x) => Math.round(x * k * 10) / 10;
    if (f && b.src !== 'ai') b.kcal = f.kcal[b.size]; else if (b.name) b.kcal = Math.round(b.kcal * k);
    if (b.src === 'ai') { if (b.prot !== '') b.prot = by(b.prot); b.nu = Object.fromEntries(Object.entries(b.nu).map(([n, x]) => [n, by(x)])); }
    render();
  },
  kcal: (d) => { ui.buy.kcal = Math.max(0, Math.min(9000, (Number(ui.buy.kcal) || 0) + Number(d.v))); paintTicket(); },
  buy: () => {
    const b = ui.buy, f = findFood(b.name, st().foods), line = C.buyLine();
    if (!f && b.name) { const x = b.kcal / [0.6, 1, 1.6][b.size]; st().foods.push({ name: b.name, kcal: [0.6, 1, 1.6].map((k) => Math.round(x * k / 10) * 10), cat: catOf(b.name) }); }
    if (add({ k: 'food', t: b.t, name: b.name, kcal: b.kcal, ...(b.prot !== '' && { prot: b.prot }), nu: b.nu }, () => line)) { ui.buy = newBuy(); go('/trade'); }
  },
  'sell-tab': (d) => { ui.sell.tab = d.v; render(); },
  'sell-tag': (d) => { ui.sell.tag = d.v; render(); },
  sport: (d) => { ui.sell.own = null; ui.sell.name = d.v; render(); },
  'own-sport': () => { ui.sell.own ||= { name: '', met: 5 }; render(); $('[data-in="own-name"]').focus(); },
  effort: (d) => { ui.sell.own.met = Number(d.v); render(); },
  'del-sport': (d) => change((s) => { s.sports = s.sports.filter((x) => x.name !== d.v); }),
  'mv-kind': (d) => { ui.move.kind = d.v; paint('mvopts', V.moveOpts(C)); },
  'mv-tag': (d) => { ui.move.tag = ui.move.tag === d.v ? '' : d.v; paint('mvopts', V.moveOpts(C)); },
  'mv-cat': (d) => { ui.move.lib = ui.move.lib === d.v ? '' : d.v; paint('mvlib', V.moveLib(C)); },
  'mv-own': (d) => { const i = $('[data-in="mv-name"]'); i.value = d.v; i.focus(); input['mv-name'](i); },
  'mv-lib': (d) => {
    const x = findMove(d.v), old = findLift(st().lifts, d.v);
    if (old) { if (st().recs.some((r) => r.lift === old.id)) { go(`/lift/${old.id}`); return; } change((s) => { s.lifts = s.lifts.filter((l) => l !== old); }); return; }
    const id = S.uid(); change((s) => s.lifts.push({ id, name: x.name, ...S.liftStyle(x), tag: x.tag })); toast(`加上了 ${x.name}`, ['去记一组', () => go(`/lift/${id}`)]);
  },
  step: (d, el) => { const i = el.closest('form').elements[d.f], v = Number(d.v); i.value = Math.max(Number(i.min), Math.round(((Number(i.value) || 0) + v) * 10) / 10); },
  'same-set': (d) => {
    const r = st().recs.find((x) => x.id === d.id), l = r && C.lift(r.lift); if (!r) return;
    ui.set[r.lift] = { kg: r.kg, n: r[l.by] ?? r.reps, kmh: r.kmh, inc: r.inc, rest: r.rest }; render(); toast('填好了，做完点“卖出一组”');
  },
  join: (d) => {
    const back = S.snapLifts(st(), held()); let to; change((s) => { to = S.joinLifts(s, d.v.split(','), held()); });
    toast(`都并到「${to.name}」了`, ['撤回', () => change(back)]);
  },
  apart: (d) => change((s) => { const ids = d.v.split(','); s.lifts = s.lifts.map((l) => (ids.includes(l.id) ? { ...l, apart: [...new Set([...(l.apart || []), ...ids.filter((x) => x !== l.id)])] } : l)); }),
  'del-lift': (d) => { change((s) => { s.lifts = s.lifts.filter((l) => l.id !== d.id); }); go('/sell'); },
  'del-friend': (d) => { ui.open = null; change((s) => { s.friends = s.friends.filter((f) => f.id !== d.id); }); },
  'copy-code': async () => { const me = { id: st().uid, seat: st().profile.name, idx: m.today.c, p7: E.pct7(m), d: ui.today }; if (await copy(`【肉身证券】${me.seat} ${f1(me.idx)} 点，近 7 日 ${pc(me.p7)}。整段复制，贴进龙虎榜：${encode(me)}`)) toast('战绩码复制好了，去群里发'); },
  rep: (d) => { ui.rep = d.v; render(); },
  mask: () => change((s) => { if (s.settings.maskAll) s.settings.maskAll = s.settings.maskReport = false; else s.settings.maskReport = !s.settings.maskReport; }),
  'save-card': saveCard,
  goal: (d) => { ui.form.goal = d.v; render(); },
  fast52: () => { ui.form.fast52 = !ui.form.fast52; render(); },
  win168: () => { ui.form.win = !ui.form.win; ui.form.winAt ||= 12; render(); },
  heat: (d) => { ui.heat = Number(d.v); if (st().profile && path() !== '/open') change((s) => { s.settings.heat = ui.heat; }); else render(); },
  clean: () => change((s) => { s.settings.clean = !s.settings.clean; }),
  'mask-all': () => change((s) => { s.settings.maskAll = !s.settings.maskAll; }),
  'demo-on': () => setDemo(true), 'demo-off': () => setDemo(false), 'demo-toggle': () => setDemo(!demo),
  backup: () => { if (demo) { toast('这是演示账户，先退出再备份'); return; } download(new Blob([S.backupText(real)], { type: 'application/json' }), `肉身证券备份-${ui.today}.json`); change((s) => { s.settings.lastBackup = ui.today; }); toast('备份文件已下载，存到别的地方也留一份'); },
  pick: (d) => $('#imp-' + d.v).click(),
  photo: () => { if (!real.settings.ai.key) { go('/ai'); toast('先填一个能看图的 AI 密钥'); } else $('#photo').click(); },
  span: (d) => {
    const u = ui.imp;
    u.span = d.v; u.page = 0;
    if (d.v === 'custom') { u.from ||= ui.today.slice(0, 8) + '01'; u.to ||= ui.today; }
    book();
  },
  template: () => download(new Blob([TEMPLATE], { type: 'text/csv' }), '肉身证券导入模板.csv'),
  'imp-no': () => { ui.imp = newImport(); render(true); },
  'imp-undo': () => { const u = ui.imp, b = u.batch || ui.last; if (!b) return; ui.imp = { ...newImport(), paste: u.paste, text: u.batch ? u.text : '' }; undoBatch(b); if (u.cloud) go('/'); else render(true); },
  // 没认出来的几句放回输入框，改完再记；已经记上的不动
  'imp-fix': () => {
    let d = ''; const lines = ui.imp.sources.flatMap((s) => s.miss || []).flatMap((x) => (x.d && x.d !== d ? [d = x.d, x.text] : [x.text]));
    freshImport({ paste: true, text: lines.join('\n') });
    if (path() === '/note') render(true); else { const { text } = ui.imp; addEventListener('hashchange', () => { ui.imp.text = text; render(true); }, { once: true }); location.hash = '/note'; }
    $('#paste')?.focus();
  },
  'imp-done': (d) => {
    // 云端：看过、点了“好了”，对不上的就按现在这样，两边没再变就不重复问
    if (ui.imp.cloud) { setCloud({ choices: Object.fromEntries(importPlan().clashes.map((c) => [c.id, c.choice])) }); go('/'); return; }
    const days = [...new Set(importPlan().recs.map((r) => r.d))].sort();
    if (d.v === 'card') { ui.rep = 'day'; if (days.length) ui.date = days.at(-1); go('/report'); return; }
    const b = ui.imp.batch, n = b?.n;
    if (days.length === 1) { [ui.date] = days; go('/trade'); } else go('/');
    if (n) toast(`${demo ? '演示账户' : '这批'}记了 ${n} 条`, ['撤回', () => undoBatch(b)]);
  },
  'note-read': async () => {
    let s = ''; try { s = await navigator.clipboard.readText(); } catch { /* 没给权限，让他自己长按粘贴 */ }
    if (!s.trim()) { toast('没读到剪贴板，长按输入框自己粘贴'); $('#paste')?.focus(); return; }
    ui.imp.text = [ui.imp.text.trim(), s.trim()].filter(Boolean).join('\n'); render();
  },
  'note-ask': async () => { if (await copy(ASK_AI)) toast('复制好了，发给你的 AI，再把它回的贴到这里'); },
  'imp-ask': (d) => {
    const s = ui.imp.sources[d.i], [x] = s.asks.splice(d.j, 1);
    if (+d.v) s.recs.push({ ...x, kcal: +d.v, est: true });
    book();
  },
  'imp-paste': () => {
    const u = ui.imp;
    ui.imp = { ...newImport(), paste: true, text: u.text, attach: u.sources?.slice(1) };
    render(true); $('#paste').focus();
  },
  'imp-remove': (d) => {
    const u = ui.imp, i = +d.v;
    u.sources.splice(i, 1);
    if (i === 0 && u.paste) { u.paste = false; u.text = ''; }
    u.excluded = u.excluded.filter((id) => !id.startsWith(i + '-')).map((id) => {
      const [file, row] = id.split('-');
      return +file > i ? `${+file - 1}-${row}` : id;
    });
    u.choices = {}; u.page = 0; u.err = ''; book();
  },
  'imp-map': (d) => { startMapping(+d.v); render(true); },
  'imp-map-back': () => { const u = ui.imp; delete u.mapping; if (u.batch || u.sources.some((x) => x.recs.length)) book(!u.batch); else act['imp-no'](); },
  'imp-kind': (d) => {
    const u = ui.imp;
    u.omit = u.omit.includes(d.v) ? u.omit.filter((k) => k !== d.v) : [...u.omit, d.v];
    u.page = 0; book();
  },
  'imp-row': (d) => {
    const u = ui.imp, ids = d.v.split(','); // 一样的几组并成一行，一起选
    u.excluded = u.excluded.includes(ids[0]) ? u.excluded.filter((id) => !ids.includes(id)) : [...u.excluded, ...ids];
    book();
  },
  'imp-clash-all': (d) => { ui.imp.choices = ui.imp.cloud ? Object.fromEntries(importPlan().clashes.map((c) => [c.id, d.v === 'both' && !c.both ? 'keep' : d.v])) : {}; ui.imp.fallback = d.v; book(); },
  // 云端的一条不要了，或者又要了。同样的几组一起
  'cloud-gone': () => { ui.imp.gone = true; book(); },
  'cloud-pass': (d) => { const u = ui.imp; u.pass = u.pass.includes(d.v) ? u.pass.filter((k) => k !== d.v) : [...u.pass, ...Array(Number(d.n)).fill(d.v)]; book(); },
  'cloud-go': async () => {
    if (demo || ui.cloudBusy || !real.settings.cloud.url) return;
    ui.cloudBusy = true; render();
    try { await cloudUpdate(); } catch (e) { toast(importError(e), null, 9000); }
    ui.cloudBusy = false; if (path() !== '/import') render();
  },
  'cloud-copy': async () => { const u = ui.cloud, ids = folderIds(u.folders); if (ids.length && await copy(scriptFor(ids, u.docs))) toast('脚本复制好了，去第 3 步粘贴'); },
  'tpl-copy': async () => { if (await copy(TEMPLATE_TEXT)) toast('模板复制好了，发给帮你记录的 AI'); },
  'fix-copy': async () => { if (await copy(fixText(ui.imp.sources))) toast('复制好了，发给记录的 AI'); },
  'cloud-off': async () => { if (!await confirmBox('断开后不再读云端，已有的记录都留着。\n想让旧网址彻底作废，还要去脚本的“管理部署”里归档。', '断开')) return; setCloud({ url: '', at: 0 }); toast('断开了，记录都还在'); },
  'imp-clash': (d) => {
    const c = importPlan().clashes.find((x) => x.id === d.v), list = c.both ? ['keep', 'file', 'both'] : ['keep', 'file'];
    ui.imp.choices = { ...ui.imp.choices, [c.id]: list[(list.indexOf(c.choice) + 1) % list.length] }; book();
  },
  'imp-page': (d) => { ui.imp.page = +d.v; render(); $('#imp-rows')?.scrollIntoView({ block: 'nearest' }); },
  'imp-clash-page': (d) => { ui.imp.clashPage = +d.v; render(); $('#imp-clashes')?.scrollIntoView({ block: 'start' }); },
  'imp-ok': holdImport,
  'pending-drop': () => { ui.pending = null; render(); },
  'ai-off': () => { change((s) => { s.settings.ai = { kind: '', base: '', model: '', key: '' }; }); ui.ai = null; go('/me'); toast('密钥已删除'); },
  wipe: async () => {
    if (demo) { toast('这是演示账户，先退出'); return; }
    if (!await confirmBox(`会清空这台设备上的 ${real.recs.length} 条记录、资料和密钥，找不回来。\n要留底的话，先去“备份到文件”。`, '清空')) return;
    const line = C.say('closed');
    real = S.emptyState(); ui.form = newForm(); ui.pending = null; ui.ai = null; ui.last = null; persist(); go('/'); toast(line);
  },
};
const input = {
  'imp-text': (el) => { ui.imp.text = el.value; },
  'imp-kcal': (el) => {
    const [i, j] = el.dataset.v.split('-'), r = ui.imp.sources[i].recs[j], v = Math.round(Number(el.value));
    if (el.value === '' || !(v >= 0 && v <= 9000)) return;
    r.kcal = v; delete r.est; el.nextElementSibling.textContent = '千卡'; book(false, false);
  },
  bnu: (el) => { const k = el.dataset.v; if (k === 'prot') ui.buy.prot = el.value; else if (el.value === '') delete ui.buy.nu[k]; else ui.buy.nu[k] = el.value; },
  'cloud-folders': (el) => { ui.cloud.folders = el.value; paint('cloud-script', V.cloudScript(C)); },
  'cloud-docs': (el) => { ui.cloud.docs = el.checked; paint('cloud-script', V.cloudScript(C)); },
  'cloud-url': (el) => { ui.cloud.url = el.value; },
  'own-name': (el) => { ui.sell.own.name = el.value; },
  'mv-side': (el) => { ui.move.side = el.checked; },
  // 打的是动作库里有的名字，记法和分类直接带出来
  'mv-q': (el) => { ui.move.q = el.value; paint('mvlib', V.moveLib(C)); },
  'mv-name': (el) => { const u = ui.move, x = findMove(el.value); u.name = el.value; if (x) { Object.assign(u, { kind: kindOfLift(x), side: !!x.side, tag: x.tag }); paint('mvopts', V.moveOpts(C)); } },
  'imp-field': (el) => { ui.imp.mapping.roles[+el.dataset.i] = el.value; },
  q: (el) => { ui.buy.q = el.value; paint('found', V.foundList(C)); },
  kcal: (el) => { ui.buy.kcal = Math.max(0, Math.min(9000, Math.round(Number(el.value) || 0))); if (ui.buy.name) { paint('after', V.after(C, C.buyLine())); paint('foot', V.buyFoot(C)); } },
  btime: (el) => { if (el.value) { ui.buy.t = el.value; paint('after', V.after(C, C.buyLine())); } },
  min: (el) => { ui.sell.min = el.value; const s = V.sportNow(C); $('#est').placeholder = `估算 ${Math.round(E.burnOf({ k: 'cardio', met: s.met, min: Number(el.value) || 0 }, C.day.body))}`; },
  stime: (el) => { if (el.value) ui.sell.t = el.value; },
  form: (el) => { ui.form[el.dataset.f] = el.value; $('#err').textContent = ''; $('#hello').textContent = C.hello(); paint('preview', V.preview(C.formPreview())); },
  'ai-kind': (el) => { const k = KINDS[el.value], f = el.form; ui.ai = { kind: el.value, base: k.base, model: '', key: f.key.value }; render(); },
};
const submit = {
  'imp-map': applyMapping,
  'imp-paste': (f) => {
    const s = f.body.value.trim();
    if (!s) { toast('先写点什么'); return; }
    importText(s);
  },
  set: (f, d) => {
    const l = C.lift(d.id), kg = Number(f.kg.value), n = Number(f.n.value), best = () => { const { pts } = E.liftHistory(st(), m, d.id); return pts.length ? { v: Math.max(...pts.map((p) => p.v)), kg: Math.max(...pts.map((p) => p.kg)) } : null; }, before = best();
    const how = Object.fromEntries(['kmh', 'inc', 'rest'].filter((k) => f[k]?.value.trim()).map((k) => [k, Number(f[k].value)])); // 速度、坡度、间歇，跑和冲刺这类才有
    ui.set[d.id] = { kg, n, ...how };
    if (!add({ ...how, k: 'set', t: ui.date === ui.today ? clock() : '18:30', lift: d.id, kg, reps: 1, [{ sec: 'sec', m: 'm' }[l.by] || 'reps']: n })) return;
    const top = best(); render();
    toast(before && E.beats(top, before, l) ? C.say('rec.pr', {}, clock()) : `卖出 ${l.name} 一组`);
  },
  'add-lift': (f) => {
    const u = ui.move, name = f.name.value.trim(), tag = f.tag.value.trim() || u.tag; if (!name) return;
    const old = findLift(st().lifts, name); if (old) { go(`/lift/${old.id}`); toast(`已经有「${old.name}」了`); return; }
    const id = S.uid(); change((s) => s.lifts.push({ id, name, ...styleOf(u.kind, u.side), ...(tag ? { tag } : {}), own: true })); go(`/lift/${id}`);
  },
  'edit-lift': (f, d) => {
    const name = f.name.value.trim(), tag = f.tag.value.trim(), same = findLift(st().lifts.filter((l) => l.id !== d.id), name); if (!name) return;
    if (same) { toast(`已经有「${same.name}」了，是同一个动作就用合并`); return; }
    change((s) => {
      s.lifts = s.lifts.map((l) => {
        if (l.id !== d.id) return l;
        // 旧名字留作别名，以后导入写旧名字也认得
        const alias = [...new Set([...(l.alias || []), l.name])].filter((x) => x !== name);
        const style = styleOf(f.kind.value, f.side.checked), own = l.own || JSON.stringify(S.liftStyle(l)) !== JSON.stringify(S.liftStyle(style)); // 自己定过记法的，云端更新不再动它
        return { id: l.id, name, ...style, ...(tag && tag !== '其他' ? { tag } : {}), ...(alias.length ? { alias } : {}), ...(own && { own: true }) };
      });
    });
    delete ui.set[d.id]; render(); toast('改好了');
  },
  // 在交易页直接改一笔
  'edit-rec': (f, d) => {
    const s = st(), old = s.recs.find((x) => x.id === d.id), v = (n) => (f[n] && f[n].value.trim() !== '' ? Number(f[n].value) : undefined); if (!old) return;
    const { cl, timeUnknown, kcal, min, prot, km, ...rest } = old, r = S.cleanRec({ ...rest, name: f.name.value, t: f.t.value, kcal: v('kcal'), min: v('min'), prot: v('prot'), nu: Object.fromEntries(NUTRIENTS.map(({ key }) => [key, v(`nu-${key}`)])), km: v('km'), ...(f.t.value === old.t && { timeUnknown }) });
    if (!r) { toast('这笔数字不对，检查一下'); return; }
    ui.open = null;
    if (JSON.stringify(S.cleanRec({ ...old, cl: '' })) === JSON.stringify(r)) { render(); return; }
    const put = (a, b) => change((x) => { x.recs = x.recs.map((y) => (y.id === a.id ? b : y)); });
    leave(s, old); put(old, r); toast('改好了', ['撤回', () => { rejoin(st(), old); put(r, old); }]);
  },
  'merge-lift': async (f, d) => {
    const a = C.lift(d.id), b = C.lift(f.to.value), recs = st().recs.filter((r) => r.lift === d.id);
    const mixed = kindOfLift(a) !== kindOfLift(b) ? '两边记法不一样，以后都按后一个的记法算，对不上的组留着但不进走势。' : '';
    if (!await confirmBox(`「${a.name}」的 ${recs.length} 组会并到「${b.name}」，「${a.name}」从列表里去掉。以后导入写「${a.name}」也算「${b.name}」。${mixed}`, '合并')) return;
    const back = S.snapLifts(st(), held());
    change((s) => S.mergeLift(s, a.id, b.id, held())); go(`/lift/${b.id}`);
    toast('并好了', ['撤回', () => change(back)]);
  },
  cardio: (f) => {
    const own = ui.sell.own, s = own ? { name: f.sport.value.trim(), met: own.met } : V.sportNow(C), kcal = f.kcal.value.trim(), km = f.km.value.trim();
    if (!s.name) { toast('写一下项目名'); return; }
    if (!add({ k: 'cardio', t: f.t.value, name: s.name, met: s.met, min: Number(f.min.value), ...(km ? { km: Number(km) } : {}), ...(kcal ? { kcal: Number(kcal) } : {}) }, (r) => C.say('rec.train', {}, r.id))) return;
    if (own) { const x = st(); if (!SPORTS.some((y) => y.name === s.name)) x.sports = [...(x.sports || []).filter((y) => y.name !== s.name), s]; ui.sell.own = null; ui.sell.name = s.name; persist(); }
    go('/trade');
  },
  night: (f) => { const old = st().recs, was = old.filter((r) => r.k === 'sleep' && r.d === ui.date); st().recs = old.filter((r) => !was.includes(r)); if (!add({ k: 'sleep', bed: f.bed.value, up: f.up.value })) { st().recs = old; return; } change((s) => was.forEach((r) => leave(s, r))); render(true); toast(`夜盘结算：睡了 ${hrsCn(C.day.sleep)}`); },
  weigh: (f) => { const old = st().recs, was = old.filter((r) => r.k === 'weight' && r.d === ui.date); st().recs = old.filter((r) => !was.includes(r)); if (!add({ k: 'weight', t: f.t.value, kg: Number(f.kg.value), ...(f.fat.value && { fat: Number(f.fat.value) }) }, (r) => C.say(`rec.weight.${C.day.parts.weight > 0.05 ? 'good' : C.day.parts.weight < -0.05 ? 'bad' : 'flat'}`, {}, r.id))) { st().recs = old; return; } change((s) => was.forEach((r) => leave(s, r))); go('/pos'); },
  friend: (f) => { try { const x = decode(f.code.value); if (x.id === st().uid) throw new Error('这是你自己的战绩码，别跟自己较劲'); change((s) => { s.friends = [...s.friends.filter((y) => y.id !== x.id), x]; }); toast(`${x.seat} 上榜了`); } catch (e) { toast(e.message); } },
  open: () => {
    const p = formProfile(), bad = E.profileProblem(p, ui.today); if (bad) { $('#err').textContent = bad; $('#err').scrollIntoView({ block: 'center' }); return; }
    const first = !real.profile; demo = null; real.profile = p; real.settings.heat = ui.heat;
    let n = 0;
    if (first) { if (ui.pending) { n = S.mergeRecs(real, ui.pending).added; real.notes = ui.pending.notes || []; ui.pending = null; } else real.recs.push(S.cleanRec({ k: 'weight', d: ui.today, t: clock(), kg: p.startKg })); navigator.storage?.persist?.(); }
    persist(); go(first ? '/' : '/me');
    toast(first ? (n ? `开户成功，入账 ${n} 条` : roast('opened', { heat: ui.heat, clean: real.settings.clean, seed: ui.today, bmi: E.bmi(p.startKg, p.cm) })) : '资料已更新');
  },
  cloud: async (f) => {
    const u = ui.cloud, url = scriptUrl(f.url.value); if (u.busy) return;
    u.url = f.url.value; u.err = url ? '' : '网址不对。要的是部署完给的“Web 应用”网址，以 script.google.com 开头、/exec 结尾';
    if (demo) u.err = '这是演示账户，先退出再接';
    if (u.err) { render(); return; }
    u.busy = true; render();
    try { await cloudUpdate(url); ui.cloud = newCloud(); } catch (e) { u.err = importError(e); }
    u.busy = false; if (path() === '/cloud') render();
  },
  ai: (f) => {
    const base = f.base.value.trim().replace(/\/+$/, ''); if (!/^https:\/\/[^\s]+$/.test(base)) { toast('接口地址要以 https:// 开头'); return; }
    const a = { kind: f.kind.value, base, model: f.model.value.trim(), key: f.key.value.trim() }; real.settings.ai = a; if (demo) demo.settings.ai = a; ui.ai = null; persist().then(() => S.save(real)); go('/buy'); toast('开好了，拍一张试试');
  },
};
document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el && !el.disabled) act[el.dataset.act]?.(el.dataset, el); });
document.addEventListener('input', (e) => { const n = e.target.dataset?.in; if (n) input[n]?.(e.target); });
// 收起来的“营养”记住开没开，重画页面时不会自己合上；里面有填错的格子就先展开，不然点了没反应
document.addEventListener('toggle', (e) => { const n = e.target.dataset?.fold; if (n) ui.fold[n] = e.target.open; }, true);
document.addEventListener('invalid', (e) => { const d = e.target.closest('details'); if (d) d.open = true; }, true);
document.addEventListener('submit', (e) => { const n = e.target.dataset?.form; if (n) { e.preventDefault(); submit[n]?.(e.target.elements, e.target.dataset); } });
document.addEventListener('change', async (e) => {
  if (e.target.matches('[data-range]')) {
    if (e.target.value && e.target.validity.valid) ui.imp[e.target.dataset.range] = e.target.value;
    ui.imp.page = 0; book(); return;
  }
  const files = Array.from(e.target.files || []), f = files[0]; if (!f) return;
  e.target.value = '';
  if (e.target.id.startsWith('imp-')) importFiles(files, e.target.id.slice(4));
  if (e.target.id === 'photo') {
    toast('正在认这是什么……');
    try { const r = await recognize(f, real.settings.ai); Object.assign(ui.buy, { name: r.name, kcal: r.kcal, prot: r.prot ?? '', nu: r.nu || {}, size: 1, q: '', src: 'ai' }); if (path() === '/buy') render(); toast(`看着像${r.name}，约 ${r.kcal} 千卡，不对就改`); } catch (err) { console.warn(err); toast(err.message); }
  }
});

document.addEventListener('dragover', (e) => { const t = [...e.dataTransfer.types]; if ((t.includes('Files') || t.includes('text/plain') && !t.includes('text/uri-list')) && !e.target.matches?.('input,textarea')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
document.addEventListener('drop', (e) => { const files = [...e.dataTransfer.files]; if (!files.length && e.target.matches?.('input,textarea')) return; e.preventDefault(); inbox(files, e.dataTransfer.getData('text/plain')); });
document.addEventListener('paste', (e) => { const files = [...e.clipboardData.files], typing = e.target.matches?.('input,textarea'); if (typing && !files.length || files.length && e.clipboardData.getData('text/plain')) return; e.preventDefault(); inbox(files, e.clipboardData.getData('text/plain')); });

// ---------- 图表上的读数 ----------
// 图上面的均线、副图的指标，写第 i 根的数
const nums = (v, i) => { paint('readout', V.maLine(v.all, i)); const el = $('.subname'); if (el) el.innerHTML = toStr(V.subName(v.sub, v.all, i)); };
let pinned = false; // 点过一根，光标和面板就停住，鼠标移开也不跟着跑，好去点它
const hideTip = () => {
  pinned = false; if (!$('#tip')) return;
  $('#tip').remove(); document.querySelectorAll('.cr').forEach((c) => c.replaceChildren());
  if ($('#readout')) { const v = V.kView(C); nums(v, v.to - 1); }
};
// 返回 { x 对齐的横坐标, text 一行字 } 或 { x, v 收盘, rows 面板里的各行, d 能点进去的日期 }
function readout(svg, x) {
  const kind = svg.dataset.chart, step = Number(svg.dataset.step), i = Math.floor(x / step), days = m.days, at = i * step + step / 2;
  const span = (b) => (b.end && b.end !== b.d ? `${md(b.d)} 到 ${md(b.end)}` : md(b.d));
  const bar = (b, name, pct, n = 1, more = []) => { const c = (v) => ink(v - (b.prev ?? b.o)); return { x: at, v: b.c, date: b.end ? md(b.end) : md(b.d), rows: [[name], ['开', b.o.toFixed(n), c(b.o)], ['高', b.h.toFixed(n), c(b.h)], ['低', b.l.toFixed(n), c(b.l)], ['收', b.c.toFixed(n), c(b.c)], ['涨跌', pc(pct), ink(pct)], ...more] }; };
  const ate = (b) => [['吃', String(b.intake)], ['练', String(b.burn)]];
  if (kind === 'day') {
    const x0 = Number(svg.dataset.x0), x1 = Number(svg.dataset.x1), pw = 326, xOf = (h) => (h - x0) / (x1 - x0) * pw, l = m.today.path; if (!l.length) return null;
    const e = l.reduce((a, b) => (Math.abs(xOf(b.h) - x) < Math.abs(xOf(a.h) - x) ? b : a)), t = e.rec?.timeUnknown ? '时间未报' : e.rec ? e.rec.t || e.rec.up : e.label === 'win' ? '窗口' : '收盘';
    return { x: xOf(e.h), v: e.v, text: `${t}  ${V.moveName(C, { ...e, recs: e.rec ? [e.rec] : [] })}  ${sg(e.pts)}` };
  }
  if (kind === 'five') { const d = days.slice(-5)[i]; return d && { ...bar(d, `${md(d.d)} ${wk(d.d)}`, d.pct, 1, ate(d)), d: d.d }; }
  if (['k', 'w', 'm'].includes(kind)) {
    const v = V.kView(C), b = v.bars[i]; if (!b) return null;
    return { ...bar(b, kind === 'k' ? `${md(b.d)} ${wk(b.d)}` : kind === 'm' ? b.d.slice(0, 7) : span(b), b.pct, 1, ate(b)), i: v.from + i, view: v, ...(kind === 'k' && { d: b.d }) };
  }
  if (kind === 'prot') { const d = days.slice(-14)[i]; return d && { x: at, text: d.prot == null ? `${md(d.d)}  没写蛋白质` : `${md(d.d)}  蛋白质 ${d.prot} / ${d.protGoal} 克${d.protOn ? '' : '，没写全，不打分'}` }; }
  if (kind === 'gap') { const d = days.slice(-14)[i]; return d && { x: at, text: d.gap == null ? `${md(d.d)}  ${d.under === 'forgot' ? '标了漏记，不算缺口' : '没记饮食'}` : `${md(d.d)}  吃 ${d.intake}  练 ${d.burn}  缺口 ${d.gap}${d.fast ? '  断食日' : ''}` }; }
  if (kind === 'kg') { if (C.mask) return null; const p = m.weighs.map((w) => ({ d: w.d, v: w.kg })), b = E.weeklyValues([{ ...p[0], o: st().profile.startKg }, ...p.slice(1)]).slice(-26)[i]; return b && bar(b, span(b), (b.c / b.o - 1) * 100); }
  if (kind === 'lift') { const h = E.liftHistory(st(), m, decodeURIComponent(path().split('/')[2])), l = h.lift; if (C.mask && l.bw) return null; const b = V.liftBars(C, h).bars[i]; return b && bar(b, span(b), (b.c / b.o - 1) * 100, l.by ? 0 : 1, b.vol ? [['成交', `${Math.round(b.vol)} ${unitOf(l)}`]] : []); }
  return null;
}
function show(svg, clientX, pin) {
  const b = svg.getBoundingClientRect(), k = b.width / 366, r = readout(svg, Math.max(0, (clientX - b.left) / k)); hideTip(); if (!r) return;
  const { hi, lo, top = 16, main, bottom, digits } = svg.dataset, H = svg.viewBox.baseVal.height, mainY = Number(main || H - 22);
  const y = r.v == null || hi == null ? null : Number(top) + (hi - r.v) / (hi - lo) * (mainY - top);
  $('.cr', svg).innerHTML = toStr(crossMark({ x: r.x, y, price: r.v?.toFixed(Number(digits) || 0), date: r.date, top: Number(top), main: mainY, bottom: Number(bottom || mainY) }));
  if (r.view) nums(r.view, r.i);
  const t = Object.assign(document.createElement(r.d ? 'a' : 'div'), { id: 'tip' });
  if (r.rows) { const [[name], ...rows] = r.rows; t.className = 'panel'; t.innerHTML = toStr(html`<b>${name}</b>${rows.map(([a, v, c]) => html`<span>${a}</span><i class="${c || ''}">${v}</i>`)}${r.d && html`<em>看这天 ›</em>`}`); } else t.textContent = r.text;
  if (r.d) { t.href = '#/trade'; t.classList.add('go'); Object.assign(t.dataset, { act: 'goday', d: r.d }); }
  document.body.append(t); pinned = pin;
  // 面板放在光标对面那一边，不挡正在看的那根
  t.style.left = `${r.rows ? (r.x > 163 ? b.left + 4 : b.left + 326 * k - t.offsetWidth - 4) : Math.max(4, Math.min(innerWidth - t.offsetWidth - 4, b.left + r.x * k - t.offsetWidth / 2))}px`;
  t.style.top = `${r.rows ? Math.max(4, b.top + 14 * k) : Math.max(4, b.top - t.offsetHeight + 14)}px`;
}
// 换一段看：只换图这一块，不重画整页，拖的时候才跟手
function setK({ n, off }) {
  const u = ui.k, old = V.kView(C), v = V.kView(C, { n: { ...u.n, [ui.tab]: n }, off }); if (v.n === old.n && v.off === old.off) return;
  u.n[ui.tab] = v.n; u.off = v.off;
  const box = $('#kpane'), next = document.createElement('div'); next.innerHTML = toStr(V.kPane(C));
  const a = $('svg', box), b = $('svg', next); for (const x of b.attributes) a.setAttribute(x.name, x.value); a.replaceChildren(...b.childNodes); // 图本身留着，手指还按在它上面
  $('#readout').replaceWith($('#readout', next)); $('.kbar', box).replaceWith($('.kbar', next));
}
// 日 K、周 K、月 K 的手势：左右拖是翻看，两指捏合是缩放，点一下或按住出十字光标
const fingers = new Map(); let hand = null;
const scalable = (svg) => ['k', 'w', 'm'].includes(svg?.dataset.chart);
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest?.('#tip')) return;
  const svg = e.target.closest?.('svg[data-chart]'); if (!svg || !m) { hideTip(); return; }
  if (!scalable(svg)) { show(svg, e.clientX, true); return; }
  try { svg.setPointerCapture(e.pointerId); } catch { /* 抓不住也能用 */ }
  fingers.set(e.pointerId, e.clientX); clearTimeout(hand?.timer);
  const v = V.kView(C);
  if (fingers.size === 2) { const [p, q] = [...fingers.values()]; hand = { svg, mode: 'pinch', gap: Math.max(20, Math.abs(p - q)), n: v.n, off: v.off }; hideTip(); return; }
  hand = { svg, x: e.clientX, n: v.n, off: v.off, mode: pinned ? 'look' : '' };
  if (!pinned) { const h = hand; h.timer = setTimeout(() => { if (hand === h && !h.mode) { h.mode = 'look'; h.held = true; show(svg, h.x, true); } }, 260); }
});
document.addEventListener('pointermove', (e) => {
  if (hand && fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, e.clientX);
    if (hand.mode === 'pinch') { const [p, q] = [...fingers.values()]; if (fingers.size > 1) setK({ n: Math.round(hand.n * hand.gap / Math.max(20, Math.abs(p - q))), off: hand.off }); return; }
    const dx = e.clientX - hand.x;
    if (!hand.mode && Math.abs(dx) > 6) { hand.mode = 'pan'; clearTimeout(hand.timer); hideTip(); }
    if (hand.mode === 'pan') setK({ n: hand.n, off: Math.max(0, hand.off + Math.round(dx / (hand.svg.getBoundingClientRect().width / 366 * Number(hand.svg.dataset.step)))) });
    else if (hand.mode === 'look' && (hand.held || Math.abs(dx) > 3)) { hand.moved = true; show(hand.svg, e.clientX, true); }
    return;
  }
  const svg = !e.target.closest?.('#tip') && e.target.closest?.('svg[data-chart]');
  if (svg && m && (e.buttons || e.pointerType === 'mouse' && !pinned)) show(svg, e.clientX, !!e.buttons);
  else if (!svg && e.pointerType === 'mouse' && !pinned && !e.target.closest?.('#tip')) hideTip();
});
const lift = (e) => {
  if (!fingers.delete(e.pointerId) || !hand) return;
  clearTimeout(hand.timer);
  if (e.type === 'pointerup' && (!hand.mode || hand.mode === 'look' && !hand.moved && !hand.held)) show(hand.svg, e.clientX, true); // 点一下
  if (!fingers.size) hand = null;
};
document.addEventListener('pointerup', lift);
document.addEventListener('pointercancel', lift);
document.addEventListener('scroll', hideTip, true);

// ---------- 启动 ----------
// 以前写法不同就会拆成几个动作，旧账本第一次打开时整理一遍，能撤回
function tidy(said = '') {
  if (real.settings.tidy) return;
  const back = S.snapLifts(real), done = S.tidyLifts(real), n = done.reduce((a, x) => a + x.from.length, 0);
  real.settings.tidy = 1;
  if (!real.profile && !real.recs.length) return;
  persist();
  if (n) setTimeout(() => toast(`${said}有 ${n} 个动作只是写法不同，并到一起了`, ['撤回', () => { back(real); persist(); render(); }], 20000));
}
window.addEventListener('hashchange', () => {
  const p = path(); hideTip(); ui.open = null; delete ui.fold.buy; delete ui.fold.edit;
  if (shown === '/diet') ui.diet.top = $('main').scrollTop;
  const back = p === '/diet' && ui.diet.back; if (p === '/diet') { if (back) ui.diet.back = false; else ui.diet = newDiet(); }
  freshImport(); // “丢进来就记”和选文件导入各从头开始
  if (p === '/move') ui.move = newMove();
  if (p === '/buy') ui.buy = newBuy();
  if (p === '/sell') { ui.sell.t = defT(); ui.sell.own = null; }
  if (p === '/open') { ui.form = real.profile ? newForm(real.profile) : ui.form; ui.heat = real.profile ? real.settings.heat : ui.heat; }
  if (p === '/ai') ui.ai = null;
  if (['/', '/pos', '/rank', '/me'].includes(p)) ui.date = realToday();
  shut(); render(true);
  if (back) $('main').scrollTop = ui.diet.top; // 从某一天回来，还停在刚才看到的地方
});
const wake = () => { if (document.visibilityState !== 'visible' || !m) return; if (realToday() !== ui.today) { ui.date = realToday(); if (demo) demo = demoState(ui.date); render(); } else if (path() === '/') render(); };
document.addEventListener('visibilitychange', wake);
setInterval(() => { if (!$('dialog') && path() === '/') wake(); }, 60000);
S.onOtherTab(async () => { real = await S.load(); if (!demo) render(); });

try { real = await S.load(); } catch (e) { console.error(e); setTimeout(() => toast('这个浏览器不让存数据，记了也留不住。换个浏览器，或退出无痕模式')); }
tidy();
if (real.profile) { ui.form = newForm(real.profile); ui.heat = real.settings.heat; } // 在资料页刷新，表单也要有内容
if (location.search.includes('demo')) demo = demoState(realToday());
render(true);
if ('serviceWorker' in navigator && window.isSecureContext) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const ready = (w) => { if (had) toast('有新版本', ['更新', () => { w.postMessage('skip'); navigator.serviceWorker.addEventListener('controllerchange', () => location.reload()); }], 30000); };
    if (reg.waiting) ready(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
  }).catch((e) => console.warn(e));
}
