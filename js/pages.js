import { html, raw, f1, sg, pc, ink, hrs, md, wk, MASK, KINDS_OF_LIFT, kindOfLift, unitOf, valueText, loadText, amountText, setText, paceText, topText, weightText, diffText, bigValue, when } from './ui.js';
import { kchart, intraday, fiveDay, spark, groupMoves, gapChart, protChart, nightChart } from './charts.js';
import * as E from './engine.js';
import { HEAT } from './roast.js';
import { likeLifts, moreOf } from './store.js';
import { NUTRIENTS, MICROS, nutrient, nuText, FAT_BAND, CARB_BAND, KCAL } from './nutrition.js';
import { FIELDS } from './import-table.js';
import { folderIds, scriptFor } from './cloud.js';
import { TEMPLATE_TEXT } from './template.js';
import { FOODS, SIZES, DEFAULT_COMMON, SPORTS, EFFORT, MOVES, searchMoves, findMove, findLift, searchFoods, findFood, catOf } from './foods.js';

// ---------- 小零件 ----------
const head = (title, right, back) => html`<header class="top">${back && html`<a href="#${back[0]}" class="back">‹ ${back[1]}</a>`}<h1>${title}</h1><span class="sub">${right}</span></header>`;
const NAV = [['/', '大盘', 'M7 3v3M7 14v4M4.500 6h5v8h-5ZM16 5v3M16 17v3M13.500 8h5v9h-5Z'], ['/pos', '持仓', 'M4 7h15v12H4ZM8.500 7V4h6v3M4 12h15'], ['/trade', '交易', 'M4 8.500h14L14 4.500M19 14.500H5l4 4'], ['/rank', '龙虎榜', 'M4 20v-7h4.500v7M9.200 20V5h4.600v15M14.500 20v-10H19v10M3 20h17'], ['/report', '战报', 'M5.500 3.500h12v16h-12ZM8.500 8h6M8.500 11.500h6M8.500 15h3.500']];
export const nav = (on) => html`<nav aria-label="主导航">${NAV.map(([p, n, d]) => html`<a href="#${p}" class="${p === '/trade' ? 'hot' : ''}"${p === on && raw(' aria-current="page"')}><svg viewBox="0 0 23 23" aria-hidden="true"><path d="${d}"/></svg>${n}</a>`)}</nav>`;
// 不在大盘页时，底部也看得到指数
const ticker = (C) => { const t = C.m.today, c = ink(t.chg) || 'fl'; return html`<a class="ticker" href="#/"><span>身体大盘</span><b class="${c}">${f1(t.c)}</b><span class="${c}">${sg(t.chg)}</span><span class="${c}">${pc(t.pct)}</span><i>›</i></a>`; };
// 盘口：两个一行，名字靠左、数字靠右
const stats = (list, cls = '') => html`<dl class="stat ${cls}">${list.map(([k, v, c]) => html`<div><dt>${k}</dt><dd class="${c || ''}">${v}</dd></div>`)}</dl>`;
const cell = (k, v, cls = '') => html`<div><div class="lab">${k}</div><div class="val ${cls}">${v}</div></div>`;
const sec = (t, r) => html`<div class="sec"><h2>${t}</h2><span>${r}</span></div>`;
const seg = (act, list, on) => html`<div class="seg" style="grid-template-columns:repeat(${list.length},minmax(0,1fr))">${list.map(([v, n]) => html`<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(on)}">${n}</button>`)}</div>`;
export const dayName = (C, d) => (d === C.today ? '今天' : `${md(d)} ${wk(d)}`);
const status = (C) => (C.demo || C.hour >= 22 ? '已收盘' : C.m.today.halted ? '未开盘' : '盘中');
const dayBar = (C) => html`<div class="daybar"><button type="button" data-act="day" data-v="-1" aria-label="前一天">‹</button><button type="button" class="pick" data-act="cal" aria-label="选日期，现在是${dayName(C, C.date)}">${dayName(C, C.date)}</button><button type="button" data-act="day" data-v="1" aria-label="后一天"${C.date >= C.today && raw(' disabled')}>›</button></div>`;
// 月历：放在弹窗里，按钮的 value 是日期，m: 开头的是翻月份
export function calendar(C, ym, on) {
  const [y, mo] = ym.split('-').map(Number), last = C.today.slice(0, 7), n = new Date(Date.UTC(y, mo, 0)).getUTCDate(), lead = (E.weekday(`${ym}-01`) + 6) % 7;
  const move = (k, text, name) => { const to = new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7), go = k > 0 && to > last ? last : to; return html`<button type="button" value="m:${go}" aria-label="${name}"${(k > 0 ? ym >= last : to < '1990-01') && raw(' disabled')}>${text}</button>`; };
  const cell = (i) => {
    const d = `${ym}-${String(i).padStart(2, '0')}`, x = C.m.by.get(d), has = !!x && !x.halted, v = has ? x.pct : 0, flat = Math.abs(v) < 0.05, cls = !has ? '' : flat ? 'flat' : v > 0 ? (v >= 0.5 ? 'r3' : 'r1') : v <= -0.5 ? 'g2' : 'g1';
    return html`<button type="button" value="${d}" class="${cls}"${d > C.today && raw(' disabled')}${d === on && raw(' aria-current="date"')} aria-label="${mo} 月 ${i} 日，${has ? (flat ? '平' : `${v > 0 ? '涨' : '跌'} ${Math.abs(v).toFixed(2)}%`) : '没记'}"><b>${i}</b><small>${has ? (flat ? '平' : sg(v, 1)) : ''}</small></button>`;
  };
  return html`<div class="calnav">${move(-12, '«', '前一年')}${move(-1, '‹', '上个月')}<h2 aria-live="polite">${y} 年 ${mo} 月</h2>${move(1, '›', '下个月')}${move(12, '»', '后一年')}</div>
<div class="cal"><i>一</i><i>二</i><i>三</i><i>四</i><i>五</i><i>六</i><i>日</i>${Array.from({ length: lead }, () => html`<span></span>`)}${Array.from({ length: n }, (_, i) => cell(i + 1))}</div>
<p class="dim">红涨绿跌，数字是当天涨跌的百分比，黑的是没记。</p><div class="two"><button type="button" class="btn line" value="${C.today}">回到今天</button><button type="button" class="btn line" value="">关闭</button></div>`;
}
// 微信、QQ、抖音里点开的网页，数据和手机浏览器不互通，也下载不了文件
const inApp = /MicroMessenger|\bQQ\/|aweme|Weibo/i.test(globalThis.navigator?.userAgent ?? '') && html`<div class="tip">你是在聊天软件里打开的，这里记的账随时可能丢。点右上角菜单，选“在浏览器打开”，或复制网址到手机浏览器再开户。</div>`;
const backfill = (C) => (C.date === C.today ? '' : html`<div class="tip">正在补记 ${md(C.date)} ${wk(C.date)} 的账</div>`);
const emptyBox = (text, href, btn) => html`<div class="empty"><p>${text}</p>${href && html`<a class="btn red" href="#${href}">${btn}</a>`}</div>`;
const kg = (C, v, n = 1) => (C.mask ? MASK : v.toFixed(n));
const NO_FAST = { next: '前一天也吃得少，不能连着', week: '这周已经用掉两天', min: '不到 900 千卡' };
const noFast = (day) => day.noFast && `，不算断食日：${NO_FAST[day.noFast]}`;
// 现在还能吃多少。月记写了断食日的，跟断食日目标比；指数里照旧按真实额度算
export const leftNow = (t) => (t.aim ? t.aim.left : t.left);
// 再吃这么多以后：吃够普通熔断线，就回到普通的一天
const leftAfter = (t, kcal) => (t.aim && t.intake + kcal < t.line ? { aim: true, left: t.aim.left - kcal } : { back: !!t.aim, left: t.left - kcal });
// 吃得少的那天怎么算的，以及怎么改
const underTip = (C, t) => {
  const fix = (v, name) => html`<button type="button" class="lnk" data-act="under" data-d="${t.d}" data-v="${v}">${name}</button>`;
  const now = t.d === C.today, more = t.aim ? -t.aim.left : 0, goal = `${E.FAST.min}–${E.FAST.max}`;
  if (t.fast) return html`<div class="tip">${more > 50 && `比断食日目标多吃了 ${more} 千卡${now ? '，不用往回扣' : ''}。`}${now ? `今天先按 5+2 断食日算。饿了就吃，吃够 ${t.line} 千卡就是普通的一天。` : '这天按 5+2 断食日算，没熔断。'}${t.d < C.today && fix('forgot', '其实是漏记了')}</div>`;
  if (t.plan === 'off' && t.intake < t.line) return html`<div class="tip">月记写的是断食日，但 5+2 没开，所以还按普通的一天算，不到 ${t.line} 千卡会熔断。<a class="lnk" href="#/open">去账户资料打开</a></div>`;
  if (now && t.aim) return html`<div class="tip">月记写的是断食日，目标 ${goal} 千卡。至少吃够 ${t.aim.lo}，再少照样熔断。</div>`;
  if (now && t.plan === 'fast') return html`<div class="tip">月记写的是断食日，已经吃够 ${t.line} 千卡，按普通的一天算，额度照常。</div>`;
  if (now && ['next', 'week'].includes(t.plan) && t.intake < t.line) return html`<div class="tip">月记写的是断食日，但${NO_FAST[t.plan]}，今天按普通的一天算，别少于 ${t.line} 千卡。</div>`;
  return t.under && html`<div class="tip">${t.under === 'starved' ? `这天按熔断处理${noFast(t) || ''}。` : '这天标成了漏记，饮食不计分，也不算缺口。'}${fix('', '改一下')}</div>`;
};
const askBox = (C, day) => html`<div class="ask"><b>${C.say('ask.title', C.vars(day), day.d).replace('\n', '')}</b><span>${dayName(C, day.d)}，熔断线 ${day.fuse} 千卡${noFast(day)}</span><div class="two"><button type="button" class="btn line" data-act="under" data-d="${day.d}" data-v="starved">真没吃</button><button type="button" class="btn line" data-act="under" data-d="${day.d}" data-v="forgot">漏记了</button></div><a href="#/trade" data-act="goday" data-d="${day.d}">去补记 ›</a></div>`;

// 自重动作的估算重量里含体重，打码时一起遮住
const liftVal = (C, l, v) => (C.mask && l.bw ? `${MASK} kg` : valueText(l, v));
export const tagOf = (l) => l.tag || findMove(l.name)?.tag || '其他';
const tagList = (C) => [...new Set([...C.s.lifts.map(tagOf), ...MOVES.map((g) => g.tag)])].filter((t) => t !== '其他');
const noteLink = html`<a class="notelink" href="#/note">懒得一样样点？丢一段话或一个文件，自动记 ›</a>`;

export function moveName(C, g) {
  if (g.part === 'sleep') return g.pts > 0.05 ? '睡够高开' : g.pts < -0.05 ? '没睡低开' : '平开';
  if (g.part === 'weight') return '称重';
  if (g.label === 'win') return g.pts < 0 ? '窗口外吃' : '守住窗口';
  if (g.label === 'lazy') return '旷练阴跌';
  if (g.label === 'fuse') return '饿到熔断';
  if (g.part === 'train') { const id = g.recs.find((r) => r.k === 'set')?.lift, n = id ? C.lift(id).name : g.recs[0].name; return n + (g.label === 'pr' ? '新高' : ''); }
  return g.rec.name.split('、')[0].slice(0, 7);
}

// ---------- 大盘 ----------
export function home(C) {
  const t = C.m.today, days = C.m.days, tab = C.ui.tab, i = days.length - 1;
  const ask = days.slice(-8, -1).reverse().find((x) => x.ask), kind = C.bannerKind(), low7 = days.slice(-7), fused7 = low7.filter((x) => x.fused).length, weak = fused7 >= 3 || fused7 > 0 && fused7 + low7.filter((x) => x.fast).length >= 3; // 光是合规的断食日不提醒，再多出一天就提醒
  const tiles = ['sleep', 'train', 'weight', 'food'].map((p) => {
    const v = t.parts[p], has = p === 'sleep' ? t.sleep != null : p === 'weight' ? t.kg != null : p === 'food' ? t.intake > 0 : t.burn > 0, max = E.maxPoints(C.s.profile.goal, p) * t.prev / 1000, r = max ? Math.abs(v) / max : 0;
    return html`<div class="${!has && Math.abs(v) < 0.05 ? 't0' : v >= 0 ? (r > 0.66 ? 'r3' : r > 0.33 ? 'r2' : 'r1') : r > 0.33 ? 'g2' : 'g1'}"><div>${E.PARTS[p]}</div><b>${has && !max ? '不打分' : has || Math.abs(v) >= 0.05 ? sg(v) : '没记'}</b></div>`;
  });
  const w = C.m.weighs, lifts = C.s.lifts.map((l) => E.liftHistory(C.s, C.m, l.id)).filter((h) => h.last).sort((a, b) => b.last.d.localeCompare(a.last.d)).filter((h, k, all) => k < 4 || k < 12 && h.last.d === all[0].last.d); // 最近一次练的全列出来
  const { dir } = E.GOALS[C.s.profile.goal], nights = days.filter((x) => x.sleep != null), n1 = nights.at(-1), n2 = nights.at(-2);
  const cl = C.s.settings.cloud, note = cl.url && !C.demo
    ? html`<div class="two pair"><button type="button" class="btn line notebtn" data-act="cloud-go"${C.ui.cloudBusy && raw(' disabled')}>${C.ui.cloudBusy ? '正在读云端' : '更新'}<small>${C.ui.cloudBusy ? '大约十秒' : cl.at ? `上次 ${when(cl.at)}` : '读云端月记'}</small></button><a class="btn line notebtn" href="#/note">丢进来就记<small>文字或文件</small></a></div>`
    : html`<a class="btn line notebtn" href="#/note">丢进来就记<small>一段话或一个文件，自动入账</small></a>`;
  const row = (href, name, tag, last, chg, cls, line = []) => html`<a class="row stock" href="#${href}"><span class="nm">${name}<small>${tag}</small></span>${spark(line)}<span>${last}</span><span class="chg ${cls}">${chg}</span></a>`;
  const dw = w.length > 1 ? w.at(-1).kg - w.at(-2).kg : 0, run = E.streak(days), swing = (t.h - t.l) / t.prev * 100;
  return html`<header class="top"><h1>肉身证券</h1><span class="sub">${C.demo && html`<button type="button" class="tag" data-act="demo-off">退出演示</button>`}<span>${md(C.today)}<i> ${wk(C.today)}</i> ${status(C)}</span><a href="#/me" class="gear">我的</a></span></header>
<main><section class="quote"><div><h2>身体大盘指数</h2><div class="big ${ink(t.chg) || 'fl'}"><b>${f1(t.c)}</b><span>${sg(t.chg)}<br>${pc(t.pct)}</span></div></div>
${stats([['今开', f1(t.o), ink(t.o - t.prev)], ['昨收', f1(t.prev)], ['最高', f1(t.h), ink(t.h - t.prev)], ['最低', f1(t.l), ink(t.l - t.prev)], ['振幅', `${swing.toFixed(2)}%`], [run < 0 ? '连跌' : '连涨', `${Math.abs(run)} 天`, run ? (run > 0 ? 'up' : 'dn') : ''], ['吃', t.intake], ['练', t.burn]])}</section>
<div class="tabs">${[['line', '分时'], ['five', '五日'], ['k', '日K'], ['w', '周K'], ['m', '月K']].map(([v, n]) => html`<button type="button" data-act="tab" data-v="${v}" aria-pressed="${tab === v}">${n}</button>`)}<span>开户 ${days.length} 天</span></div>
<div id="kpane">${kPane(C)}</div>
<section class="tiles">${tiles}</section>
${ask ? askBox(C, ask) : html`<a class="banner" href="#/report"><b>快讯</b><span>${C.say('banner.' + kind, C.vars(kind === 'fused' ? days.at(-2) : t), C.today)}</span><small>看战报 ›</small></a>`}
${note}${weak && html`<div class="tip">这周已经有三天以上吃得太少。先恢复正常吃饭；要是头晕、乏力、停经或者控制不住不吃，去看医生。</div>`}
<div class="row stock th"><span>自选</span><span>走势</span><span>最近一次</span><span>较上次</span></div>
${w.length ? row('/pos', '体重', C.say(`tag.weight.${dir ? (dw * dir >= 0 ? 'good' : 'bad') : C.s.profile.goal === 'perform' ? 'free' : Math.abs(dw) <= 0.01 * w.at(-1).kg ? 'flat' : 'drift'}`, {}, C.today), `${kg(C, w.at(-1).kg)} kg`, w.length > 1 ? sg(dw) : '首日', ink(dw), w.slice(-20).map((x) => x.kg)) : row('/weigh', '体重', C.say('tag.weight.none', {}, C.today), '--', '去称重 ›', 'go')}
${lifts.map((h) => row(`/lift/${h.lift.id}`, h.lift.name, C.say(h.ath && h.idle < 7 ? 'tag.ath' : h.idle >= 7 ? 'tag.idle' : 'tag.lift', { idle: h.idle }, h.lift.id + C.today), topText(h.last.top, h.lift), h.before ? pc(h.pct) : '首日', ink(h.pct), h.pts.slice(-12).map((x) => x.v)))}
${!lifts.length && row('/sell', '力量', '还没上市', '--', '练一组 ›', 'go')}
${n1 ? row('/night', '睡眠', C.say(`tag.sleep.${C.sleepKind(n1.sleep)}`, {}, C.today), hrs(n1.sleep), n2 ? (n1.sleep >= n2.sleep ? '+' : '-') + hrs(Math.abs(n1.sleep - n2.sleep)) : '首日', n2 ? ink(n1.sleep - n2.sleep) : '', nights.slice(-14).map((x) => x.sleep)) : row('/night', '睡眠', '夜盘未开', '--', '记一晚 ›', 'go')}
</main>${nav('/')}`;
}

// ---------- 大盘的图 ----------
// 日 K、周 K、月 K 看哪一段：n 是一屏几根，off 是往回翻了几根
const K_DEF = { k: 36, w: 26, m: 12 }, K_MIN = { k: 20, w: 16, m: 12 };
export function kView(C, want = {}) {
  const u = { n: {}, off: 0, sub: 'vol', ...C.ui.k, ...want }, tab = C.ui.tab, days = C.m.days, all = tab === 'k' ? days : tab === 'w' ? E.weekly(days) : E.monthly(days), T = all.length;
  const n = Math.max(10, Math.min(u.n[tab] || K_DEF[tab], Math.max(T, 10), 240)), off = Math.max(0, Math.min(u.off, T - n)), to = T - off, from = Math.max(0, to - n);
  return { all, from, to, bars: all.slice(from, to), n, off, sub: u.sub, tab, min: K_MIN[tab], more: n > 10, less: n < Math.min(T, 240) };
}
const MAS = [[5, 'ma5'], [10, 'ma10'], [20, 'ma20']];
export const maLine = (all, i) => MAS.map(([k, c]) => html`<i class="${c}t">MA${k} ${i >= k - 1 ? f1(E.ma(all, k, i)) : '--'}</i>`);
const eat = (v) => (v >= 10000 ? `${(v / 10000).toFixed(1)}万` : String(Math.round(v)));
// 副图左上角那行数字，光标停在哪根就写哪根的
export function subName(sub, all, i) {
  if (sub === 'vol') return `成交 千卡　吃 ${all[i].intake}　练 ${all[i].burn}`;
  const z = E[sub](all.slice(0, i + 1)).at(-1);
  return sub === 'macd' ? html`MACD　<tspan class="sw1">DIF ${f1(z.dif)}</tspan>　<tspan class="sw2">DEA ${f1(z.dea)}</tspan>` : html`KDJ　<tspan class="sw1">K ${f1(z.k)}</tspan>　<tspan class="sw2">D ${f1(z.d)}</tspan>　<tspan class="sw3">J ${f1(z.j)}</tspan>`;
}
export function kPane(C) {
  const days = C.m.days, t = C.m.today, tab = C.ui.tab;
  if (tab === 'line' || tab === 'five' || !tab) return html`<div class="kinfo"><span>${tab === 'five' ? '最近五天连着看' : html`<i class="yl">均价线</i> 是当天平均在哪`}</span><span class="dim">记吃不记打</span></div>
<section class="plot">${tab === 'five' ? fiveDay(days.slice(-5)) : intraday({ ...t, live: C.demo ? null : C.hour }, (g) => moveName(C, g))}</section>`;
  const v = kView(C), { all, from, to, bars, sub } = v, cut = (l) => l.slice(from, to), last = all.at(-1);
  const mas = MAS.map(([k, cls]) => ({ cls, v: bars.map((_, i) => E.ma(all, k, from + i)) }));
  const notes = tab === 'k' ? bars.map((x, i) => ({ i, on: x.fused, text: '饿出来的熔断' })).filter((x) => x.on).slice(-1) : [];
  const osc = sub === 'macd' ? cut(E.macd(all)) : sub === 'kdj' ? cut(E.kdj(all)) : null, name = subName(sub, all, to - 1), col = (k) => osc.map((x) => x[k]);
  const pane = sub === 'macd' ? { name, zero: true, bars: col('bar'), lines: [{ v: col('dif'), cls: 'ma5' }, { v: col('dea'), cls: 'ma10' }] }
    : sub === 'kdj' ? { name, lines: [{ v: col('k'), cls: 'ma5' }, { v: col('d'), cls: 'ma10' }, { v: col('j'), cls: 'ma20' }] }
      : { name, vol: true, fmt: eat, bars: bars.map((b) => b.intake), lines: [{ v: bars.map((_, i) => (from + i < 4 ? null : all.slice(from + i - 4, from + i + 1).reduce((a, b) => a + b.intake, 0) / 5)), cls: 'ma5' }] };
  return html`<div class="kinfo" id="readout">${maLine(all, to - 1)}</div>
<section class="plot">${kchart(bars, { min: v.min, lines: mas, act: tab, label: `${{ k: '日', w: '周', m: '月' }[tab]} K，${bars.length} 根，最新 ${f1(last.c)}`, notes, sub: pane, last: { v: last.c, up: last.c >= last.prev }, tick: tab === 'm' ? (b) => b.d.slice(0, 7) : undefined })}</section>
<div class="kbar">${[['vol', '成交'], ['macd', 'MACD'], ['kdj', 'KDJ']].map(([k, n]) => html`<button type="button" data-act="ksub" data-v="${k}" aria-pressed="${sub === k}">${n}</button>`)}<button type="button" class="z" data-act="kzoom" data-v="-1" aria-label="缩小，多看几根"${!v.less && raw(' disabled')}>−</button><button type="button" class="z" data-act="kzoom" data-v="1" aria-label="放大，少看几根"${!v.more && raw(' disabled')}>＋</button></div>`;
}

// ---------- 持仓 ----------
const POSITION = { // 标题、大数字的名字、周 K 的说明
  cut: ['体重，做空中', '空单浮盈', '跌才是赚'], bulk: ['体重，做多中', '多单浮盈', '涨才是赚'],
  recomp: ['脂肪换肌肉，调仓中', '偏离开仓价', '横着就是赢'], keep: ['体重，横盘中', '偏离开仓价', '横着就是赢'], perform: ['体重，只看不打分', '偏离开仓价', '只看，不打分'],
};
// 体脂率拆出来的脂肪和去脂体重
function bodyBox(C, b, goal) {
  if (!b) return goal === 'recomp' && html`${sec('脂肪和肌肉', '还没记体脂率')}<div class="tip">${C.say('body.none', {}, 'x')}体重不动的时候，光看体重分不出脂肪和肌肉。称重时把体脂秤上的体脂率也填上，这里会拆开算。没有体脂秤也行，就看各个动作的重量涨没涨。</div><section class="pad"><a class="btn line" href="#/weigh">去填体脂率</a></section>`;
  const val = (v) => (C.mask ? MASK : f1(v)), move = (v, good) => (v == null ? '' : html`<small class="${ink(good)}">${C.mask ? '' : sg(v)}</small>`);
  const kind = b.dFat == null ? 'one' : b.dFat < -0.2 && b.dLean > 0.2 ? 'both' : b.dFat < -0.2 && b.dLean > -0.4 ? 'fat' : b.dLean > 0.2 && b.dFat < 0.4 ? 'lean' : b.dFat > 0.2 && b.dLean < 0.2 ? 'bad' : b.dLean < -0.4 ? 'lost' : 'flat';
  return html`${sec('脂肪和肌肉', b.n > 1 ? `${md(b.from)} 到 ${md(b.to)}，记了 ${b.n} 次` : `${md(b.to)} 记的`)}
<section class="three body">${cell('体脂率', `${val(b.pct)}%`)}${cell('脂肪 kg', html`${val(b.fat)}${move(b.dFat, -(b.dFat ?? 0))}`)}${cell('去脂体重 kg', html`${val(b.lean)}${move(b.dLean, b.dLean ?? 0)}`)}</section>
<p class="pad yl">${C.say(`body.${kind}`, {}, b.to)}</p><p class="pad dim small">去脂体重是肌肉、水和骨头加在一起，不等于肌肉量。家用体脂秤每天会飘，看一个月的方向，别看一天。</p>`;
}
export function position(C) {
  const p = C.pos, pr = C.s.profile, G = E.GOALS[pr.goal], short = pr.goal === 'cut', [title, name, rule] = POSITION[pr.goal], aim = G.dir ? pr.targetKg : null;
  const pts = C.m.weighs.map((w) => ({ d: w.d, v: w.kg })), bars = E.weeklyValues(pts.length ? [{ ...pts[0], o: pr.startKg }, ...pts.slice(1)] : []).slice(-26);
  const seen = [pr.startKg, ...pts.map((x) => x.v)], step = pts.length > 1 ? pts.at(-1).v - pts.at(-2).v : null;
  const good = G.dir ? ink(p.profit) : '', days = C.m.days.slice(-14), any = days.some((d) => d.gap != null), { band } = E.energy(pr, C.m.today.body, C.today);
  let sp = -1; bars.forEach((b, i) => { if (i && short && b.c - b.o > 0.3 && (sp < 0 || b.c - b.o > bars[sp].c - bars[sp].o)) sp = i; });
  return html`${head('持仓', title)}<main class="pos">
<section class="quote"><div><h2>${name}</h2><div class="big wt ${good || 'fl'}"><b>${C.mask ? '█.█' : sg(G.dir ? p.profit : p.now - pr.startKg)}</b><em>kg</em></div></div>
${stats([['开仓价', kg(C, pr.startKg)], ['现价', kg(C, p.now), ink(p.now - pr.startKg)], ['止盈价', aim ? kg(C, aim) : '--', aim ? 'yl' : ''], ['较上次', C.mask ? MASK : step == null ? '--' : sg(step), C.mask ? '' : ink(step || 0)], ['最高', kg(C, Math.max(...seen))], ['最低', kg(C, Math.min(...seen))], ['报价', `${pts.length} 次`], ['持仓', `${C.m.days.length} 天`]])}</section>
${aim && html`<section class="pad"><div class="prog"><i style="width:${(p.done * 100).toFixed(1)}%"></i></div><div class="split"><span>已完成 ${(p.done * 100).toFixed(1)}%${!p.reached && !C.mask && `，还差 ${f1(Math.abs(p.need))} kg`}</span><span class="dim">${p.reached ? C.say('pos.done') : p.weeks ? C.say('pos.eta', { weeks: p.weeks }) : pts.length > 7 ? C.say('pos.stuck') : '称满一周才能估算'}</span></div></section>`}
${pr.goal === 'recomp' && bodyBox(C, p.body, pr.goal)}
<section class="three bt">${cell('7 日均线', `${kg(C, p.avg)} kg`)}${cell('平均每周', p.perWeek == null ? '--' : `${sg(p.perWeek, 2)} kg`, ink(p.perWeek || 0))}${cell(C.say('pos.bmi', {}, 'x'), C.mask ? MASK : f1(p.bmi))}</section>
${pr.goal !== 'recomp' && bodyBox(C, p.body, pr.goal)}
${sec('体重周 K', rule)}
<section class="plot">${bars.length ? kchart(bars, { h: 236, min: 11, act: 'kg', hide: C.mask, label: '体重周 K 线', last: { v: p.now, up: p.now >= (bars.at(-2)?.c ?? pr.startKg) }, target: aim, targetText: C.mask || aim == null ? '止盈线' : `止盈 ${f1(aim)}`, notes: short && sp > 0 ? [{ i: sp, text: C.say('pos.rebound', {}, bars[sp].d), above: true, cls: 'tu' }] : [] }) : emptyBox('还没称过重，K 线画不出来')}</section>
<section class="pad"><a class="btn line" href="#/weigh">报价<small>称个体重</small></a></section>
${days.some((d) => d.prot != null) && html`${sec('每日蛋白质', `目标 ${C.m.today.protGoal} 克`)}<section class="plot">${protChart(days, { live: !C.demo && C.hour < 22 })}</section>`}
${microBox(C)}
${sec('每日热量缺口', `合理区间 ${band[0]} 到 ${band[1]}`)}
<section class="plot">${any ? gapChart(days, band, { live: !C.demo && C.hour < 22 }) : emptyBox('记一天饮食就有了')}</section>
<p class="pad yl">${C.say(E.canFast(pr, p.now, C.today) ? 'gap.fast' : 'gap.rule', { fuse: C.m.today.line }, 'x')}</p>${pr.fast52 && !E.canFast(pr, p.now, C.today) && html`<p class="pad dim small">${pr.goal === 'bulk' ? '增肌要多吃，5+2 不生效。' : 'BMI 低于 18.5 或未满 18 岁，5+2 已经自动停用。'}</p>`}</main>${ticker(C)}${nav('/pos')}`;
}

// 微量营养：单看一天说明不了什么，看一周平均到了推荐量的几成
function microBox(C) {
  const all = E.microWeek(C.s, C.m, C.demo ? C.today : undefined), on = all.filter((x) => x.ok), few = all.filter((x) => !x.ok); if (!all.some((x) => x.n)) return '';
  const row = ({ key, avg, need, pct, n }) => { const cap = key === 'na', v = avg >= 100 ? Math.round(avg) : f1(avg), good = need && (cap ? avg <= need : avg >= need); return html`<div class="bar mic"><span>${nutrient[key].name}<small>${n} 天</small></span><b>${need ? html`${v} / ${nuText(key, need)}<small>${cap ? (good ? '没超' : '超了') : `${Math.round(pct)}%`}</small>` : nuText(key, v)}</b>${need && html`<i class="tr"><i class="${cap && !good ? 'gb' : good ? 'rb' : 'lb'}" style="width:${Math.min(100, pct).toFixed(1)}%"></i></i>`}</div>`; };
  return html`${sec('微量营养', '近 7 天，每天平均')}<section class="pad">${on.map(row)}${few.length > 0 && html`<p class="dim small">写了不到 ${E.MICRO_DAYS} 天，先不下结论：${few.map((x) => `${nutrient[x.key].name} ${x.n} 天`).join('、')}。</p>`}
<p class="dim small">多半是估出来的，看个大概。${on[0]?.need || !on.length ? '推荐量按成年人算（2013 版），钠是别超过；怀孕、喂奶的不适用。' : '未满 18 岁的推荐量每个年龄段都不同，这里只列数字。'}</p></section>`;
}

// ---------- 交易 ----------
// 一笔里写了的营养，列成一行
export const nuBrief = (r) => { const l = [['碳水', r.nu?.carb], ['蛋白', r.prot], ['脂肪', r.nu?.lip]].filter(([, v]) => v != null).map(([n, v]) => `${n} ${v}`); return [l.length && `${l.join(' · ')} 克`, r.nu?.caf > 0 && `咖啡因 ${r.nu.caf} 毫克`].filter(Boolean).join(' · '); };
const band = (p, [lo, hi]) => (p < lo ? '偏少' : p > hi ? '偏多' : '合适');
// 碳水、蛋白、脂肪，咖啡因，其余收在“更多营养”里。哪样都没写的日子整块不出现
function nutBox(C, t) {
  const { nu = {}, nuN = {} } = t, mac = nu.carb != null || nu.lip != null, lack = t.prot == null ? 0 : Math.max(0, t.protGoal - t.prot), rest = NUTRIENTS.filter(({ key }) => !['carb', 'lip', 'caf'].includes(key));
  const note = (key, pct, b) => (nu[key] == null ? '没写' : t.macOn ? `${Math.round(pct * 100)}%，${band(pct, b)}` : `${nuN[key]}/${t.foods} 笔写了`), g = (v) => (v == null ? '--' : Math.round(v));
  const item = (cls, name, v, small) => html`<div><div class="lab"><i class="${cls}"></i>${name}</div><div class="val">${v}<small> 克</small></div><small class="dim">${small}</small></div>`;
  const part = [['mc', nu.carb * KCAL.carb], ['mp', (t.prot || 0) * KCAL.prot], ['ml', nu.lip * KCAL.lip]], all = part.reduce((a, [, v]) => a + v, 0);
  const off = t.macOn && [['mac.fatHigh', t.lipPct, t.lipPct / FAT_BAND[1]], ['mac.carbHigh', t.carbPct, t.carbPct / CARB_BAND[1]], ['mac.fatLow', t.lipPct, FAT_BAND[0] / t.lipPct], ['mac.carbLow', t.carbPct, CARB_BAND[0] / t.carbPct]].filter((x) => x[2] > 1).sort((a, b) => b[2] - a[2])[0];
  const say = lack && !(off && t.prot) ? C.say('prot.low', { prot: t.prot, lack }, t.d) : off ? C.say(off[0], { pct: Math.round(off[1] * 100) }, t.d) : t.macOn ? C.say('mac.ok', {}, t.d) : t.prot != null && !lack ? C.say('prot.ok', { prot: t.prot }, t.d) : '';
  const caf = nu.caf != null && E.caffeine(C.s, t), know = rest.filter(({ key }) => nu[key] != null), miss = rest.filter(({ key }) => nu[key] == null);
  return html`${mac ? html`<section class="pad nut">${t.macOn && all > 0 && html`<div class="macbar" aria-hidden="true">${part.map(([c, v]) => v > 0 && html`<i class="${c}" style="flex:${(v / all * 100).toFixed(1)}"></i>`)}</div>`}
<div class="three mac">${item('mc', '碳水', g(nu.carb), note('carb', t.carbPct, CARB_BAND))}${item('mp', '蛋白', g(t.prot), t.prot == null ? '没写' : lack ? `还差 ${lack}` : `够了，目标 ${t.protGoal}`)}${item('ml', '脂肪', g(nu.lip), note('lip', t.lipPct, FAT_BAND))}</div>${say && html`<p class="yl small">${say}</p>`}</section>` : t.prot != null && protLine(C, t)}
${caf && html`<section class="pad caf"><div class="split"><span>咖啡因 ${caf.total} / ${caf.limit} 毫克</span><span class="dim">${caf.last ? `最后一杯 ${caf.last}` : caf.total ? '没写几点喝的' : ''}</span></div>${(caf.over > 0 || caf.late) && html`<p class="yl small">${C.say(caf.over ? 'caf.over' : 'caf.late', { over: caf.over, t: caf.last }, t.d)}</p>`}</section>`}
${know.length > 0 && html`<details class="nufold pad" data-fold="more"${C.ui.fold?.more && raw(' open')}><summary>更多营养<small>写了 ${know.length} 样</small></summary><div class="nulist">${know.map(({ key, name }) => html`<div><span>${name}<small>${nuN[key]}/${t.foods} 笔</small></span><b>${nuText(key, nu[key] >= 100 ? Math.round(nu[key]) : nu[key])}</b></div>`)}</div>${miss.length > 0 && html`<p class="dim small">没写：${miss.map((x) => x.name).join('、')}。没写不等于没吃到。</p>`}</details>`}`;
}
// 营养的输入格，收起来，想填才展开。attr 给出每一格的属性
const NU_ORDER = ['carb', 'prot', 'lip', ...NUTRIENTS.map((n) => n.key).filter((k) => !['carb', 'lip'].includes(k))];
const nuFold = (C, id, r, attr, tail = '') => html`<details class="nufold wide" data-fold="${id}"${C.ui.fold?.[id] && raw(' open')}><summary>营养，可不填<small>${nuBrief(r)}${tail}</small></summary><div class="nugrid">${NU_ORDER.map((k) => html`<label>${k === 'prot' ? '蛋白质 克' : `${nutrient[k].name} ${{ g: '克', mg: '毫克', μg: '微克' }[nutrient[k].unit]}`}<input ${raw(attr(k))} type="number" value="${(k === 'prot' ? r.prot : r.nu?.[k]) ?? ''}" inputmode="decimal" step="any" min="0" max="${k === 'prot' ? 600 : nutrient[k].max}"></label>`)}</div></details>`;
// 只写了蛋白质的日子用这一条
const protLine = (C, t) => {
  const lack = Math.max(0, t.protGoal - t.prot);
  return html`<section class="pad prot"><div class="prog"><i style="width:${Math.min(100, t.prot / t.protGoal * 100).toFixed(1)}%"></i></div><div class="split"><span>蛋白质 ${t.prot} / ${t.protGoal} 克</span><span class="dim">${lack ? `还差 ${lack} 克` : '够了'}</span></div><p class="yl small">${C.say(lack ? 'prot.low' : 'prot.ok', { prot: t.prot, lack }, t.d)}</p></section>`;
};
// 点开一笔：饮食和有氧当场改，力量去看每一组，体重和睡眠去原来的页面改
// 当天这个动作做了什么，一样的几组并成一行
function setLines(C, list) {
  const m = new Map(), l = C.lift(list[0]?.lift);
  for (const r of list.slice().sort((a, b) => E.tradeHour(a.t) - E.tradeHour(b.t))) { const k = JSON.stringify([setText(r, l), paceText(r)]); m.set(k, (m.get(k) || 0) + 1); }
  return [...m].map(([k, n]) => { const [a, b] = JSON.parse(k); return html`<b>${C.mask && l?.bw ? '' : a}</b>${n > 1 && ` × ${n} 组`}${b && html`<small>${b}</small>`}`; });
}
function dealOps(C, r) {
  const del = html`<button type="button" class="btn line" data-act="del" data-id="${r.id}">撤单</button>`;
  if (r.k === 'set') return html`${setLines(C, C.s.recs.filter((x) => x.k === 'set' && x.d === r.d && x.lift === r.lift)).map((x) => html`<p class="setline">${x}</p>`)}<a class="btn line" href="#/lift/${r.lift}">看每一组</a>`;
  if (r.k === 'weight' || r.k === 'sleep') return html`<div class="two">${del}<a class="btn line" href="#/${r.k === 'sleep' ? 'night' : 'weigh'}">改一下</a></div>`;
  const food = r.k === 'food', num = (n, lab, v, extra) => html`<label>${lab}<input name="${n}" type="number" value="${v ?? ''}" ${raw(extra)}></label>`;
  return html`<form class="edit" data-form="edit-rec" data-id="${r.id}"><label class="wide">${food ? '吃了什么' : '项目'}<input name="name" maxlength="${food ? 30 : 16}" value="${r.name}" autocomplete="off" required></label>
${food ? num('kcal', '千卡', r.kcal, 'inputmode="numeric" min="0" max="9000" required') : num('min', '分钟', r.min, 'inputmode="numeric" min="1" max="1440" required')}<label>时间${r.timeUnknown && '，原来没写'}<input name="t" type="time" value="${r.t}" required></label>
${food ? nuFold(C, 'edit', r, (k) => `name="${k === 'prot' ? k : `nu-${k}`}"`) : html`${num('kcal', '千卡，空着就估', r.kcal, 'inputmode="numeric" min="0" max="9000"')}${num('km', '公里，可不填', r.km, 'inputmode="decimal" step="any" min="0.1" max="500"')}`}
${r.cl && html`<p class="dim wide">这笔来自云端。在这里改了或撤了，以后更新就不再动它。</p>`}<div class="two wide">${del}<button class="btn red">保存</button></div></form>`;
}
// 照模板写的月记里，这天的其他数据和说明。只看，不记账、不算分
function noteBox(C, d) {
  const list = (C.s.notes || []).filter((x) => x.d === d); if (!list.length) return '';
  let hid = 0; const body = (part) => (part === '训练' ? /体重|晨重|称重/ : /体重|晨重|称重|空腹|\d\s*(?:kg|公斤|斤)/i), ok = (part) => (s) => !C.mask || !body(part).test(s) || !++hid;
  const parts = list.map((x) => ({ ...x, data: x.data.filter(ok(x.part)), said: x.said.filter(ok(x.part)) })), n = parts.reduce((a, x) => a + x.data.length + x.said.length, 0);
  return html`<details class="nufold pad daynote" data-fold="note"${C.ui.fold?.note && raw(' open')}><summary>当天说明<small>${list.map((x) => x.part).join('、')}，${n + hid} 条</small></summary>
${parts.map((x) => (x.data.length + x.said.length > 0) && html`<h3>${x.part}</h3>${x.data.map((s) => html`<p>${s}</p>`)}${x.said.length > 0 && html`<ul>${x.said.map((s) => html`<li>${s}</li>`)}</ul>`}`)}
${hid > 0 && html`<p class="dim">有 ${hid} 条写到体重，打码时不显示。</p>`}</details>`;
}
// 额度从哪来：有手表活动量的日子写明白，好跟月记里 AI 报的数对
function burnNote(t) {
  const all = t.base + t.burn;
  const line = t.how === 'watch' ? (t.ball ? `这天消耗约 ${all}：静息 ${t.rest}，足球 ${t.ball}，手表活动 ${t.act}${t.apart ? '（不含这场球）打 75 折' : ' 扣掉这场球再打 75 折'}。` : `这天消耗约 ${all}：静息 ${t.rest}，加手表活动 ${t.act} 打 75 折。${t.burn ? '训练已经含在里面，单列成回款。' : ''}`)
    : t.how === 'part' ? `手表这天只记了 ${t.act}，${t.ball ? '没记全这场球' : '比训练还少，没戴全'}，没用它。消耗按平时估，约 ${all}。`
      : t.how === 'usual' ? `还没有这天的手表活动量，日常活动先按最近不训练那几天估。消耗约 ${all}。` : '';
  return line && html`<p class="pad dim small burnnote">${line}</p>`;
}
// 16+8：今天还能不能吃、守没守住
const clockAt = (h) => `${h}:00`, lasting = (h) => { const m = Math.max(1, Math.ceil(h * 60)); return m >= 60 ? `${Math.floor(m / 60)} 小时${m % 60 ? ` ${m % 60} 分` : ''}` : `${m} 分钟`; };
function winBox(C, t) {
  const w = t.win; if (!w) return '';
  const end = w.at + E.WIN.hours, now = t.d === C.today, need = t.aim ? t.fuse : t.line, short = t.intake < need, i = C.m.days.length;
  let n = 0; for (let k = i - 2; k >= 0 && C.m.days[k].win?.state === 'kept'; k--) n++;
  const open = now && (C.hour < w.at ? `还没开窗，${clockAt(w.at)} 开始吃，还有 ${lasting(w.at - C.hour)}。` : C.hour <= end ? `能吃，${clockAt(end)} 关窗，还剩 ${lasting(end - C.hour)}。` : short ? `关窗了，但今天还没吃够 ${need} 千卡。先去吃，这顿不算破窗。` : `今天关窗了，明天 ${clockAt(w.at)} 再开。`);
  const says = { broke: `${w.t} ${w.side === 'early' ? '开窗前就吃了' : '关窗后又吃了'}，没守住。${now ? '后面照常吃，别拿饿肚子来补。' : ''}`, kept: `都在 ${E.WIN.hours} 小时里吃的，守住了。`, excused: '关窗时还没吃够，后面补的那顿不扣分。', blank: `有 ${w.none} 笔没写几点吃的，看不出守没守住，不加不扣。`, low: '吃得太少，这天不看窗口。' }[w.state];
  return (open || says) && html`<section class="pad winbox"><div class="split"><span>16+8，${clockAt(w.at)} 到 ${clockAt(end)} 吃</span><span class="dim">${now && n > 1 && `连着守住 ${n} 天`}</span></div>${open && html`<p class="yl">${open}</p>`}${says && html`<p class="dim small">${says}</p>`}</section>`;
}
// 下单时间在窗口外的，先说清楚会怎样
function winNote(C) {
  const t = C.day, b = C.ui.buy, side = t.win && b.kcal > E.WIN.sip && E.winSide(t.win.at, E.tradeHour(b.t)); if (!side) return '';
  const [a, z] = [t.win.at, t.win.at + E.WIN.hours].map(clockAt), line = side === 'early' ? `16+8 ${a} 才开窗，这笔算没守住。真饿就吃，别硬扛。` : t.intake < t.line ? `16+8 ${z} 关窗了，但今天还没吃够 ${t.line} 千卡，这笔不算破窗，先吃。` : `16+8 ${z} 关窗了，这笔算没守住，会扣饮食分。真饿就吃，别硬扛。`;
  return html`<p class="pad dim small">${line}</p>`;
}
export function trade(C) {
  const t = C.day, left = leftNow(t), over = !t.aim && left < 0; // 断食日多吃了一点不骂，只提醒
  const low = ['fused', 'ask', 'hungry', 'fast'].includes(C.kind(t));
  const rows = [];
  for (const g of groupMoves(t)) {
    if (g.part === 'train' && g.rec) {
      const [r] = g.recs, set = r.k === 'set';
      rows.push({ id: r.id, t: r.t, side: '卖', cls: 'dn', name: set ? `${C.lift(r.lift).name} ${g.recs.length} 组` : `${r.name} ${r.min} 分钟${r.km ? `，${r.km} 公里` : ''}`, jab: C.say(g.label === 'pr' ? 'rec.pr' : 'rec.train', {}, r.id), kcal: Math.round(g.recs.reduce((a, x) => a + E.burnOf(x, t.body), 0)), pts: g.pts, rec: r });
    } else if (g.part === 'food' && g.rec) {
      const treat = ['fried', 'sweet', 'dessert', 'booze', 'feast'].includes(catOf(g.rec.name, C.s.foods));
      const key = low ? 'rec.food.low' : g.pts < 0 ? 'rec.food' : !g.rec.timeUnknown && E.tradeHour(g.rec.t) >= 21.5 ? 'rec.food.late' : treat ? 'rec.food.treat' : 'rec.food.good';
      const jab = C.say(key, { loss: g.pts <= -0.05 ? f1(-g.pts) : null, prot: g.rec.prot?.toString() }, g.rec.id);
      rows.push({ id: g.rec.id, t: g.rec.t, side: '买', cls: 'up', name: g.rec.name, jab, kcal: g.rec.kcal, pts: g.pts, rec: g.rec });
    } else if (g.part === 'weight') rows.push({ id: g.rec.id, t: g.rec.t, side: '价', name: `称重 ${C.mask ? `${MASK} kg` : weightText(g.rec)}`, jab: C.say(`rec.weight.${g.pts > 0.05 ? 'good' : g.pts < -0.05 ? 'bad' : 'flat'}`, {}, g.rec.id), pts: g.pts, rec: g.rec });
    else if (g.part === 'sleep') rows.push({ id: g.rec.id, t: g.rec.up, side: '夜', name: `睡眠 ${hrs(t.sleep)}`, jab: C.say(`rec.sleep.${C.sleepKind(t.sleep)}`, {}, g.rec.id), pts: g.pts, rec: g.rec });
    else if (g.label === 'win') rows.push({ t: '窗口', side: g.pts < 0 ? '罚' : '赏', cls: g.pts < 0 ? 'dn' : 'up', name: g.pts < 0 ? '窗口外吃了东西' : `守住 ${E.WIN.hours} 小时窗口`, jab: C.say(g.pts < 0 ? 'rec.win.bad' : 'rec.win.good', {}, t.d), pts: g.pts });
    else rows.push({ t: '收盘', side: '罚', name: g.label === 'fuse' ? '吃太少，熔断' : '旷练阴跌', jab: g.label === 'fuse' ? `全天才 ${t.intake} 千卡` : '连着三天没训练', pts: g.pts, cls: 'dn' });
    if (g.rec?.timeUnknown) rows.at(-1).t = '未报';
  }
  const jump = (p, a, b, cls) => html`<a class="btn ${cls}" href="#${p}">${a}<small>${b}</small></a>`;
  return html`${head('交易', dayBar(C))}<main>
<section class="quote"><div><h2 class="yl">${C.date === C.today ? '今日' : md(C.date)}可用热量</h2><div class="big ${over ? 'dn' : 'fl'}"><b>${left}</b><em>千卡</em></div></div>${over && html`<span class="stamp">嘴欠 ${-t.left}</span>`}</section>
<section class="three">${t.aim ? cell('断食日目标', `${t.aim.lo}–${t.aim.hi}`) : cell('当日额度', t.quota)}${t.aim ? cell('训练，不加额度', t.burn) : cell('训练回款', '+' + t.burn)}${cell('已买入', t.intake)}</section>
${burnNote(t)}${winBox(C, t)}${nutBox(C, t)}
<section class="pad"><a class="btn line notebtn" href="#/note">丢进来就记<small>一段话或一个文件，自动入账</small></a></section>
<section class="four">${jump('/buy', '买入', '吃了什么', 'red xl')}${jump('/sell', '卖出', '练了什么', 'green xl')}${jump('/night', '夜盘', '睡了多久', 'line')}${jump('/weigh', '报价', '称个体重', 'line')}</section>
${t.ask && askBox(C, t)}${underTip(C, t)}<a class="notelink bt" href="#/diet">以前每天吃了什么，翻饮食记录 ›</a>
<div class="row deal th"><span>时间</span><span>方向</span><span>当日成交</span><span>千卡</span><span>指数</span></div>
${rows.reverse().map((r) => html`<${raw(r.id ? 'button type="button"' : 'div')} class="row deal" data-act="open-row" data-id="${r.id}"${raw(r.id ? ` aria-expanded="${C.ui.open === r.id}"` : '')}><span class="dim">${r.t}</span><b class="${r.cls || ''}">${r.side}</b><span class="nm2">${r.name}<small>${r.jab}</small></span><span>${r.kcal}</span><span class="${r.pts == null ? '' : ink(r.pts)}">${r.pts == null ? '' : sg(r.pts)}</span></${raw(r.id ? 'button' : 'div')}>${r.id && C.ui.open === r.id && html`<div class="ops">${dealOps(C, r.rec)}</div>`}`)}
${!rows.length && emptyBox('这天一笔都没有。没记不等于没吃。')}${noteBox(C, C.date)}</main>${ticker(C)}${nav('/trade')}`;
}

// ---------- 买入 ----------
export function commonFoods(C) {
  const n = new Map(), from = E.addDays(C.today, -45);
  for (const r of C.s.recs) if (r.k === 'food' && r.d >= from) n.set(r.name, (n.get(r.name) || 0) + 1);
  const top = [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0]).filter((x) => findFood(x, C.s.foods));
  return [...new Set([...top, ...DEFAULT_COMMON])].slice(0, 6).map((x) => findFood(x, C.s.foods));
}
export function buy(C) {
  const b = C.ui.buy, ai = C.s.settings.ai;
  return html`${head('买入', dayBar(C), ['/trade', '交易'])}<main class="form">${backfill(C)}${noteLink}
<section class="pad find"><input type="search" id="q" data-in="q" value="${b.q}" placeholder="搜食物或拼音，如 zhaji" aria-label="搜食物" autocomplete="off" enterkeyhint="search"><button type="button" class="btn line" data-act="photo">拍照识别</button></section>
<div id="found">${foundList(C)}</div>
${sec('份量', '不用称重，估个大概')}<section class="pad">${seg('size', SIZES.map((n, i) => [i, n]), b.size)}</section>
<div id="ticket">${ticket(C)}</div></main>
<footer id="foot">${buyFoot(C)}</footer>
<input type="file" id="photo" accept="image/*" hidden aria-label="选一张食物照片">${!ai.key && raw('<!-- 未配置拍照识别 -->')}`;
}
export function foundList(C) {
  const b = C.ui.buy, q = b.q.trim(), list = q ? searchFoods(q, C.s.foods, 9) : commonFoods(C), same = list.some((f) => f.name === q);
  const chip = (f) => html`<button type="button" data-act="food" data-v="${f.name}" aria-pressed="${b.name === f.name}">${f.name}<small>${f.kcal[b.size]} 千卡</small></button>`;
  return html`${sec(q ? '搜到的' : '常吃', q ? '' : '点一下就选中')}<section class="pad chips">${list.map(chip)}${q && !same && html`<button type="button" class="new" data-act="food-new" aria-pressed="${b.name === q}">用「${q}」<small>热量自己估</small></button>`}</section>`;
}
export function ticket(C) {
  const b = C.ui.buy, c = C.buyLine(), eat = { prot: b.prot === '' ? null : b.prot, nu: b.nu };
  return html`<section class="pad bt"><div class="yl">委托：${b.name || '还没选'}${b.src === 'ai' && '（拍照估算，可以改）'}</div>
<div class="amount"><button type="button" data-act="kcal" data-v="-20" aria-label="减 20 千卡">−</button><input type="number" id="kcal" data-in="kcal" value="${b.kcal || ''}" placeholder="0" inputmode="numeric" min="0" max="9000" aria-label="热量，千卡"><span>千卡</span><button type="button" data-act="kcal" data-v="20" aria-label="加 20 千卡">+</button><input type="time" data-in="btime" value="${b.t}" aria-label="时间"></div>
${nuFold(C, 'buy', eat, (k) => `data-in="bnu" data-v="${k}"`, b.src === 'ai' && nuBrief(eat) && '，照片估的')}
<div id="after">${after(C, c)}</div></section>`;
}
export const after = (C, c) => {
  const t = C.day, { aim, back, left } = leftAfter(t, C.ui.buy.kcal), bad = !aim && left < 0;
  const [top, line] = aim ? (left < 0 ? [`比断食日目标多 ${-left} 千卡`, `饿了就吃，不用硬扛。吃够 ${t.line} 千卡就按普通的一天算。`] : ['断食日目标内', c]) : [bad ? `成交后透支 ${-left} 千卡` : back ? `吃够 ${t.line} 千卡，按普通的一天算` : '额度够', c];
  return html`<div class="three">${cell('当前可用', leftNow(t))}${cell('成交后剩余', left, bad ? 'dn' : '')}</div>${C.ui.buy.name && html`<div class="say ${bad ? 'gbg' : 'rbg'}"><small>${top}</small><b>${line}</b></div>${winNote(C)}`}`;
};
export const buyFoot = (C) => {
  const b = C.ui.buy, { aim, left } = leftAfter(C.day, b.kcal), over = !aim && left < 0;
  return html`<a class="btn line" href="#/trade">${C.say('btn.no')}</a><button type="button" class="btn red" data-act="buy"${(!b.name || !(b.kcal > 0)) && raw(' disabled')}>${C.say(over && b.name ? 'btn.over' : 'btn.ok', {}, b.name + b.size)}</button>`;
};

// ---------- 饮食记录 ----------
// 从新到旧，一天一段：吃了什么、多少热量、当天营养。点一天跳到那天的交易页
const slot = (r) => { if (!r.timeUnknown) return r.t; const h = E.tradeHour(r.t); return h < 10.5 ? '早上' : h < 14 ? '中午' : h < 17.5 ? '下午' : h < 21.5 ? '晚上' : '夜里'; };
export function diet(C) {
  const u = C.ui.diet, from = u.from && u.from < C.today ? u.from : C.today, by = new Map();
  for (const r of C.s.recs) if (r.k === 'food' && r.d <= from) by.set(r.d, [...(by.get(r.d) || []), r]);
  const days = [...by.keys()].sort().reverse(), show = days.slice(0, u.n);
  const tag = (t) => (t.under === 'forgot' ? '漏记' : t.fused ? '熔断' : t.fast ? '断食日' : t.left < 0 ? `超 ${-t.left}` : '');
  return html`${head('饮食记录', html`<button type="button" class="tag" data-act="cal" data-v="diet">选日期</button>`, ['/trade', '交易'])}<main>
${from !== C.today && html`<div class="tip">从 ${from} 往前看。<button type="button" class="lnk" data-act="diet-top">回到最新</button></div>`}
${show.map((d) => { const t = C.m.by.get(d), day = nuBrief({ prot: t.prot, nu: { carb: t.nu.carb == null ? null : Math.round(t.nu.carb), lip: t.nu.lip == null ? null : Math.round(t.nu.lip), caf: t.nu.caf } }), miss = by.get(d).filter((r) => r.prot == null || r.nu?.carb == null || r.nu.lip == null).length, part = (t.nu.carb != null || t.nu.lip != null) && miss; return html`<a class="dday" href="#/trade" data-act="goday" data-d="${d}"><b>${d.slice(0, 4) === C.today.slice(0, 4) ? md(d) : d} ${wk(d)}</b><span>${t.intake} 千卡${tag(t) && html`<small>${tag(t)}</small>`}</span><i>›</i>${day && html`<small class="wide">${day}${part > 0 && html`<br>${part} 笔没写全，实际更多`}</small>`}</a>
${by.get(d).slice().sort((a, b) => E.tradeHour(a.t) - E.tradeHour(b.t)).map((r) => html`<div class="row dmeal"><span class="dim">${slot(r)}</span><span class="nm2">${r.name}${nuBrief(r) && html`<small>${nuBrief(r)}</small>`}</span><span>${r.kcal}</span></div>`)}`; })}
${days.length > show.length && html`<section class="pad"><button type="button" class="btn line" data-act="diet-more">再往前看两周<small>还有 ${days.length - show.length} 天</small></button></section>`}
${!days.length && emptyBox('这之前没记过饮食。', '/note', '丢进来就记')}</main>${nav('/trade')}`;
}

// ---------- 卖出 ----------
// 最近常练的和自己加的排前面
export function sportsOf(C) {
  const all = new Map(), n = new Map(), from = E.addDays(C.today, -90), mine = C.s.sports || [];
  for (const x of [...mine, ...SPORTS]) if (!all.has(x.name)) all.set(x.name, x);
  for (const x of mine) n.set(x.name, 0.5);
  for (const r of C.s.recs) if (r.k === 'cardio' && r.d >= from) { if (!all.has(r.name)) all.set(r.name, { name: r.name, met: r.met }); n.set(r.name, (n.get(r.name) || 0) + 1); }
  return [...all.values()].sort((a, b) => (n.get(b.name) || 0) - (n.get(a.name) || 0));
}
export const sportNow = (C) => { const u = C.ui.sell, list = sportsOf(C); return u.own || list.find((x) => x.name === u.name) || list[0]; };
export function sell(C) {
  const u = C.ui.sell;
  return html`${head('卖出', dayBar(C), ['/trade', '交易'])}<main class="form">${backfill(C)}${noteLink}<section class="pad">${seg('sell-tab', [['lift', '按组练'], ['cardio', '按时间练']], u.tab)}</section>
${u.tab === 'lift' ? sellSets(C) : sellTime(C)}</main>${nav('/trade')}`;
}
// 名字很像、拿不准的动作，让人点一下
function likeBox(C) {
  const [g] = likeLifts(C.s); if (!g) return false;
  const ids = g.map((x) => x.lift.id).join(',');
  return html`<div class="ask"><b>${g.length === 2 ? '这两个' : `这 ${g.length} 个`}是同一个动作吗？</b><span>${g.map((x) => `${x.lift.name}（${x.n} 组）`).join('、')}</span><div class="two"><button type="button" class="btn line" data-act="join" data-v="${ids}">是，并到一起</button><button type="button" class="btn line" data-act="apart" data-v="${ids}">不是</button></div></div>`;
}
function sellSets(C) {
  const hs = C.s.lifts.map((l) => E.liftHistory(C.s, C.m, l.id)).sort((a, b) => (b.last?.d || '').localeCompare(a.last?.d || ''));
  const tags = [...new Set(hs.map((h) => tagOf(h.lift)))], on = tags.includes(C.ui.sell.tag) ? C.ui.sell.tag : '';
  return html`${likeBox(C)}<section class="pad"><a class="btn line" href="#/move">＋ 加动作<small>名字、记法、分类都能自己定</small></a></section>
${tags.length > 1 && html`<div class="pad tags">${['', ...tags].map((t) => html`<button type="button" data-act="sell-tag" data-v="${t}" aria-pressed="${t === on}">${t || '全部'}</button>`)}</div>`}
<div class="row stock th"><span>动作</span><span>最好一组</span><span>较上次</span></div>
${hs.filter((h) => !on || tagOf(h.lift) === on).map((h) => html`<a class="row stock" href="#/lift/${h.lift.id}"><span class="nm">${h.lift.name}<small>${h.last ? (h.idle ? `${h.idle} 天前` : '今天') : '未上市'}</small></span><span>${h.last ? topText(h.last.top, h.lift) : '--'}</span><span class="${ink(h.pct)}">${h.before ? pc(h.pct) : ''}</span></a>`)}`;
}
function sellTime(C) {
  const u = C.ui.sell, sport = sportNow(C), est = Math.round(E.burnOf({ k: 'cardio', met: sport.met, min: u.min || 0 }, C.day.body));
  return html`<section class="pad${u.own ? '' : ' chips four4'}">${u.own ? html`<button type="button" class="lnk" data-act="sport" data-v="${u.name}">‹ 选现成的项目</button>` : html`<button type="button" class="new" data-act="own-sport">＋ 自己写</button>${sportsOf(C).map((x) => html`<button type="button" data-act="sport" data-v="${x.name}" aria-pressed="${x.name === sport.name}">${x.name}</button>`)}`}</section>
<form class="pad cardio" data-form="cardio">${u.own && html`<label class="wide">项目名<input name="sport" maxlength="16" value="${u.own.name}" data-in="own-name" placeholder="如 滑板、搬砖、带娃" autocomplete="off" required></label><div class="wide"><div class="lab">有多累，用来估消耗</div>${seg('effort', EFFORT.map(([n, met]) => [met, n]), u.own.met)}</div>`}
<label>分钟<input name="min" type="number" inputmode="numeric" min="1" max="1440" value="${u.min}" data-in="min" required></label><label>时间<input name="t" type="time" value="${u.t}" data-in="stime" required></label><label>公里，可不填<input name="km" type="number" inputmode="decimal" step="any" min="0.1" max="500"></label><label>千卡，手表有就填<input name="kcal" type="number" inputmode="numeric" min="0" max="5000" placeholder="估算 ${est}" id="est"></label><button class="btn green">卖出 ${u.own ? '这一项' : sport.name}</button></form>
${!u.own && (C.s.sports || []).some((x) => x.name === sport.name) && html`<section class="pad"><button type="button" class="lnk" data-act="del-sport" data-v="${sport.name}">从列表里去掉「${sport.name}」，已记的不动</button></section>`}`;
}

// ---------- 加动作 ----------
const KIND_HINT = { kg: '记重量和次数，按估算的最大重量涨跌。', bw: '按体重算。可以加重，也可以记器械辅助。', reps: '只看单组最多做几次，负重可不填。', sec: '看单组坚持多久，负重可不填。', m: '看单组走多远，负重可不填。' };
export function moveOpts(C) {
  const u = C.ui.move;
  return html`<div><div class="lab">每组怎么记</div><div class="tags">${KINDS_OF_LIFT.map(([v, n]) => html`<button type="button" data-act="mv-kind" data-v="${v}" aria-pressed="${v === u.kind}">${n}</button>`)}</div><p class="dim">${KIND_HINT[u.kind]}</p></div>
<label class="tick"><input type="checkbox" data-in="mv-side"${u.side && raw(' checked')}> 左右分开做，记每侧的量</label>
<div><div class="lab">分类</div><div class="tags">${tagList(C).map((t) => html`<button type="button" data-act="mv-tag" data-v="${t}" aria-pressed="${t === u.tag}">${t}</button>`)}</div></div>`;
}
const MOST = 60; // 搜索结果最多列这么多
export function moveLib(C) {
  const u = C.ui.move, q = (u.q || '').trim(), hit = q ? searchMoves(q) : [], g = !q && MOVES.find((x) => x.tag === u.lib);
  const chips = (list) => list.map((x) => html`<button type="button" data-act="mv-lib" data-v="${x.name}" aria-pressed="${!!findLift(C.s.lifts, x.name)}">${x.name}</button>`);
  if (q) return html`<section class="pad"><div class="lab">${hit.length ? `搜到 ${hit.length} 个${hit.length > MOST ? `，先列 ${MOST} 个，多写几个字更准` : ''}` : '动作库里没有'}</div><div class="tags">${chips(hit.slice(0, MOST))}${!hit.some((x) => x.name === q) && html`<button type="button" class="new" data-act="mv-own" data-v="${q.slice(0, 16)}">自己加「${q.slice(0, 16)}」</button>`}</div></section>`;
  return html`<section class="pad"><div class="lab">按分类看</div><div class="tags">${MOVES.map((x) => html`<button type="button" data-act="mv-cat" data-v="${x.tag}" aria-pressed="${x === g}">${x.tag} ${x.list.length}</button>`)}</div></section>${g && html`<section class="pad"><div class="lab">${g.tag}</div><div class="tags">${chips(g.list)}</div></section>`}`;
}
export function moves(C) {
  const u = C.ui.move;
  return html`${head('加动作', '', ['/sell', '卖出'])}<main class="form">
${sec('动作库', `${MOVES.reduce((n, g) => n + g.list.length, 0)} 个，点一下就加到列表`)}
<section class="pad"><input type="search" data-in="mv-q" value="${u.q || ''}" placeholder="搜动作，如 哑铃 划船" aria-label="搜动作" autocomplete="off" enterkeyhint="search"></section>
<div id="mvlib">${moveLib(C)}</div>
${sec('自己加', '库里没有的写在这里')}
<form class="pad stack" data-form="add-lift"><label>动作名，随便起<input name="name" maxlength="16" value="${u.name}" data-in="mv-name" placeholder="如 沙袋扛走" autocomplete="off" required></label>
<div class="stack" id="mvopts">${moveOpts(C)}</div>
<label>想用别的分类，写在这里<input name="tag" maxlength="8" placeholder="如 格斗、康复训练" autocomplete="off"></label>
<button class="btn green">加上，去记一组</button></form></main>${nav('/trade')}`;
}

const RUNNING = /跑|冲刺|坡|走|骑|划|滑|雪橇/; // 这些计时、距离的动作，多给速度、坡度、间歇三格
// 个股周 K 带上每周成交量：有重量的是总公斤数，其他是总次数、秒数、米数
export function liftBars(C, h) {
  const l = h.lift, sum = {}; if (!l) return { bars: [], vol: '' };
  for (const r of C.s.recs) if (r.k === 'set' && r.lift === l.id) sum[r.d] = (sum[r.d] || 0) + (l.by ? r[l.by] || 0 : E.setLoad(r, l, C.m.by.get(r.d)?.body ?? C.s.profile.startKg) * r.reps);
  return { bars: E.weeklyValues(h.pts.map((p) => ({ ...p, vol: sum[p.d] }))).slice(-26), vol: `每周成交 ${l.by ? unitOf(l) : 'kg'}` };
}
const BEST = { reps: '单组最多', sec: '单组最久', m: '单组最远' };
export function lift(C, id) {
  const h = E.liftHistory(C.s, C.m, id), l = h.lift;
  if (!l) return html`${head('没有这个动作', '', ['/sell', '卖出'])}<main></main>${nav('/trade')}`;
  const mine = C.s.recs.filter((r) => r.k === 'set' && r.lift === id), sets = mine.filter((r) => r.d === C.date).sort((a, b) => E.tradeHour(a.t) - E.tradeHour(b.t));
  const { bars, vol: volName } = liftBars(C, h), kind = kindOfLift(l), hide = C.mask && !!l.bw, prev = mine.slice().sort((a, b) => (a.d + a.t < b.d + b.t ? 1 : -1))[0];
  const u = C.ui.set[id] || { kg: prev?.kg ?? (kind === 'kg' ? 20 : 0), n: prev?.[l.by] ?? { reps: 10, sec: 30, m: 20 }[l.by] ?? prev?.reps ?? 5, kmh: prev?.kmh, inc: prev?.inc, rest: prev?.rest };
  const run = (l.by === 'sec' || l.by === 'm') && (RUNNING.test(l.name) || mine.some(paceText)), how = (n, lab, v, extra) => html`<label>${lab}<input name="${n}" type="number" inputmode="decimal" step="any" ${raw(extra)} value="${v ?? ''}"></label>`;
  const first = h.pts[0], vol = (r) => Math.round(E.setLoad(r, l, C.day.body) * r.reps), big = h.last ? bigValue(l, h.last.v) : ['--', ''], unit = { reps: '次数', sec: '秒数', m: '米数' }[l.by] || '次数';
  const step = (f, d, name) => html`<button type="button" data-act="step" data-f="${f}" data-v="${d}" aria-label="${d < 0 ? '减' : '加'} ${Math.abs(d)} ${name}">${d < 0 ? '−' : '+'}</button>`;
  const by = l.by === 'sec' || l.by === 'm' ? 5 : 1;
  return html`${head(l.name, dayBar(C), ['/sell', '卖出'])}<main class="form">${backfill(C)}
<section class="quote"><div><h2 class="yl">${BEST[l.by] || '估算最大重量'}${!l.by && h.last && html`<small class="dim">　按 ${topText(h.last.top, l)} 换算</small>`}</h2><div class="big ${ink(h.chg) || 'fl'}"><b>${hide && h.last ? '██' : big[0]}</b>${l.by && h.last && html`<em>${big[1]}</em>`}${h.before && html`<span>${diffText(l, h.chg)}<br>${pc(h.pct)}</span>`}</div></div>${h.ath && html`<span class="stamp solid">历史新高</span>`}</section>
${h.last && html`<section class="three">${cell('发行价', liftVal(C, l, first.v))}${cell('上市以来', pc((h.last.v / first.v - 1) * 100), ink(h.last.v - first.v))}${cell(h.oldBest ? `前高 ${md(h.oldBest.d)}` : '前高', h.oldBest ? liftVal(C, l, h.oldBest.v) : '--')}${cell('上市日', md(first.d))}${cell('成交', `${h.pts.length} 天 ${mine.length} 组`)}${cell('上次', h.idle ? `${h.idle} 天前` : '今天')}</section>`}
${sec('周 K', h.last ? C.say(h.ath ? 'stock.ath' : h.idle >= 7 ? 'stock.idle' : 'stock.ok', { idle: h.idle }, id + C.today) : '')}
<section class="plot">${bars.length ? kchart(bars, { min: 11, act: 'lift', label: `${l.name}周 K`, digits: l.by ? 0 : 1, hide, last: h.last && { v: h.last.v, up: h.chg >= 0 }, sub: { name: volName, vol: true, fmt: eat, bars: bars.map((b) => b.vol || 0) } }) : emptyBox(mine.length ? '以前记的写法和现在的记法对不上，画不出来。在下面改一下记法。' : '还没上市。做一组，今天就能挂牌。')}</section>
<div class="row sets ${l.by ? 'by' : ''} th"><span>${dayName(C, C.date)}</span><span>${l.by ? '负重' : '重量'}</span><span>${l.side ? '每侧' : unit}</span>${!l.by && html`<span>成交量</span>`}<span></span></div>
${sets.map((r, i) => html`<div class="row sets ${l.by ? 'by' : ''}"><span class="dim">第 ${i + 1} 组</span><span>${loadText(r, l) || '--'}</span><span>${l.by || r.sec || r.m ? amountText(r) : r.reps}</span>${!l.by && html`<span>${hide ? '--' : `${vol(r)} kg`}</span>`}<button type="button" data-act="del" data-id="${r.id}" aria-label="删掉第 ${i + 1} 组">×</button>${paceText(r) && html`<small class="pace">${paceText(r)}</small>`}</div>`)}
${sets.length > 0 && html`<div class="row sets ${l.by ? 'by' : ''} sum"><span>合计 ${sets.length} 组</span><span></span><span>${l.by && valueText(l, sets.reduce((a, r) => a + (r[l.by] || 0), 0))}</span>${!l.by && html`<span>${hide ? '--' : `${sets.reduce((a, r) => a + vol(r), 0)} kg`}</span>`}<span></span></div>`}
${lastSets(C, l, mine)}${liftTools(C, l, mine.length)}</main>
<form class="foot setform" data-form="set" data-id="${id}"><label>${kind === 'kg' ? '重量 kg' : kind === 'bw' ? '加重，辅助填负数' : '负重 kg，可为 0'}<span class="step">${step('kg', -2.5, '公斤')}<input name="kg" type="number" inputmode="decimal" step="any" min="${kind === 'bw' ? -200 : 0}" max="700" value="${u.kg}" required>${step('kg', 2.5, '公斤')}</span></label><label>${l.side ? '每侧' : ''}${unit}<span class="step">${step('n', -by, unit)}<input name="n" type="number" inputmode="numeric" min="1" max="${{ sec: 36000, m: 100000 }[l.by] || 1000}" value="${u.n}" required>${step('n', by, unit)}</span></label><button class="btn green">卖出一组</button>${run && html`<div class="how">${how('kmh', '速度 km/h', u.kmh, 'min="0.5" max="45"')}${how('inc', '坡度 %', u.inc, 'min="0" max="40"')}${how('rest', '间歇 秒', u.rest, 'min="1" max="3600"')}</div>`}</form>`;
}
// 上一次练的每一组，练之前看一眼就知道该上多少。点“照这组”填到下面
function lastSets(C, l, mine) {
  const d = mine.reduce((a, r) => (r.d < C.date && r.d > a ? r.d : a), ''); if (!d) return '';
  const list = mine.filter((r) => r.d === d).sort((a, b) => E.tradeHour(a.t) - E.tradeHour(b.t));
  return html`${sec(`上次 ${md(d)}`, `${E.dayDiff(d, C.date)} 天前，${list.length} 组`)}
${list.map((r, i) => html`<div class="row sets last"><span class="dim">第 ${i + 1} 组</span><span>${setText(r, l)}</span><button type="button" data-act="same-set" data-id="${r.id}" aria-label="照第 ${i + 1} 组填">照这组</button>${paceText(r) && html`<small class="pace">${paceText(r)}</small>`}</div>`)}`;
}
function liftTools(C, l, count) {
  const kind = kindOfLift(l), kindName = (x) => KINDS_OF_LIFT.find(([v]) => v === kindOfLift(x))[1], near = (x) => (kindOfLift(x) === kind ? 0 : 1);
  const others = C.s.lifts.filter((x) => x.id !== l.id).sort((a, b) => near(a) - near(b));
  return html`<details class="manage"><summary>改名、改记法、分类、合并</summary>${l.alias?.length > 0 && html`<p class="pad dim">写这些名字也算它：${l.alias.join('、')}</p>`}
<form class="pad stack" data-form="edit-lift" data-id="${l.id}"><label>动作名<input name="name" maxlength="16" value="${l.name}" autocomplete="off" required></label>
<div class="two"><label>每组怎么记<select name="kind">${KINDS_OF_LIFT.map(([v, n]) => html`<option value="${v}"${v === kindOfLift(l) && raw(' selected')}>${n}</option>`)}</select></label><label>分类<input name="tag" maxlength="8" value="${tagOf(l)}" autocomplete="off"></label></div>
<label class="tick"><input type="checkbox" name="side"${l.side && raw(' checked')}> 左右分开做，记每侧的量</label><button class="btn line">保存</button></form>
${count > 0 && others.length > 0 && html`<form class="pad stack bt" data-form="merge-lift" data-id="${l.id}"><label>和另一个是同一个动作，把这里的 ${count} 组并过去<select name="to">${others.map((x) => html`<option value="${x.id}">${x.name}${near(x) ? `（${kindName(x)}）` : ''}</option>`)}</select></label><button class="btn line">合并</button></form>`}
${!count && html`<section class="pad"><button type="button" class="lnk" data-act="del-lift" data-id="${l.id}">从列表里去掉这个动作</button></section>`}</details>`;
}

// ---------- 夜盘 ----------
// 下午喝没喝咖啡因，当晚睡得差多少。只摆数字，不说是谁害的
function cafBox(C) {
  if (!C.hasCaf) return '';
  const x = E.cafSleep(C.s, C.m), gap = x.ok && Math.round((x.none.h - x.late.h) * 60);
  return html`${sec('咖啡因和睡眠', '近 4 周')}${x.ok ? html`<section class="three two2">${cell(`下午喝了，${x.late.n} 晚`, hrs(x.late.h))}${cell(`下午没喝，${x.none.n} 晚`, hrs(x.none.h))}</section>
<p class="pad dim small">${Math.abs(gap) < 10 ? '两边差不多。' : `下午两点以后喝了的，当晚平均${gap > 0 ? '少' : '多'}睡 ${Math.abs(gap)} 分钟。`}只是放在一起看，不等于就是咖啡因造成的。</p>` : html`<p class="pad dim small">下午两点以后喝了的和没喝的，各要 ${E.CAF_NIGHTS} 晚才好比，现在是 ${x.late.n} 晚和 ${x.none.n} 晚。</p>`}`;
}
export function night(C) {
  const t = C.day, r = C.s.recs.find((x) => x.k === 'sleep' && x.d === C.date), k = t.sleep == null ? 'none' : C.sleepKind(t.sleep), p = t.parts.sleep;
  const seven = Array.from({ length: 7 }, (_, i) => { const d = E.addDays(C.date, i - 6); return { d, h: C.m.by.get(d)?.sleep ?? null }; });
  const last = C.s.recs.filter((x) => x.k === 'sleep').sort((a, b) => (a.d < b.d ? 1 : -1))[0];
  return html`${head('夜盘', dayBar(C), ['/', '大盘'])}<main class="form">${backfill(C)}${noteLink}
<section class="quote"><div><h2 class="yl">${t.sleep == null ? '还没结算' : p > 0.05 ? '高开' : p < -0.05 ? '低开' : '平开'}</h2><div class="big ${ink(p) || 'fl'}"><b>${t.sleep == null ? '--' : sg(p)}</b><em>点</em></div></div>${stats([['睡眠', t.sleep == null ? '--' : hrs(t.sleep)], ['入睡', r?.timeUnknown ? '未报' : r?.bed ?? '--'], ['起床', r?.timeUnknown ? '未报' : r?.up ?? '--']], 'one')}</section>
<section class="pad"><div class="say ${k === 'bad' ? 'gbg' : k === 'good' ? 'rbg' : 'nbg'}"><b>${C.say('night.' + k, C.vars(t), C.date)}</b></div></section>
${sec('近 7 晚', '7 小时线以上高开')}<section class="plot">${nightChart(seven)}</section>
${cafBox(C)}
${sec('开盘规则', '')}<section class="pad rules"><div><span>7 小时以上</span><b class="up">高开</b><span>照常练，可以上重量</span></div><div><span>6 到 7 小时</span><b>平开</b><span>照常练，今晚早点睡</span></div><div><span>不到 6 小时</span><b class="dn">低开</b><span>减量，小心嘴馋</span></div></section>
<p class="pad dim">睡眠只影响开盘和提示，不改热量额度。</p></main>
<form class="foot nightform" data-form="night"><label>入睡<input type="time" name="bed" value="${r?.bed ?? last?.bed ?? '23:30'}" required></label><label>起床<input type="time" name="up" value="${r?.up ?? last?.up ?? '07:00'}" required></label><button class="btn red">${r ? '重新结算' : '结算'}</button></form>`;
}

// ---------- 报价 ----------
export function weigh(C) {
  const r = C.s.recs.find((x) => x.k === 'weight' && x.d === C.date), last = C.m.weighs.filter((w) => w.d < C.date).at(-1), base = r?.kg ?? last?.kg ?? C.s.profile.startKg;
  return html`${head('报价', dayBar(C), ['/trade', '交易'])}<main class="form">${backfill(C)}${noteLink}<form class="pad weighform" data-form="weigh"><label class="yl" for="kgin">体重，公斤</label>
<div class="amount"><button type="button" data-act="step" data-f="kg" data-v="-0.1" aria-label="减 0.1">−</button><input id="kgin" class="kgv" name="kg" type="number" inputmode="decimal" step="any" min="25" max="400" value="${base}" required><button type="button" data-act="step" data-f="kg" data-v="0.1" aria-label="加 0.1">+</button></div>
<p class="dim">${last ? `上次 ${md(last.d)}：${kg(C, last.kg)} kg` : `开仓价 ${kg(C, C.s.profile.startKg)} kg`}。早上起床、上完厕所、吃饭前称最准。</p>
<label class="split"><span>体脂率 %<small class="dim">体脂秤上有就填，没有空着</small></span><input name="fat" type="number" inputmode="decimal" step="any" min="3" max="70" value="${r?.fat ?? ''}" placeholder="${C.mask ? '' : C.m.weighs.findLast((w) => w.fat != null && w.d < C.date)?.fat ?? ''}"></label>
<label class="split">时间<input type="time" name="t" value="${r?.t ?? C.clock}" required></label><button class="btn red xl">${r ? '改成这个价' : '挂牌'}</button></form></main>${nav('/trade')}`;
}

// ---------- 龙虎榜 ----------
export function rank(C) {
  const me = { id: C.s.uid, seat: C.s.profile.name, idx: C.m.today.c, p7: E.pct7(C.m), d: C.today, me: true };
  const all = [...C.s.friends, me].sort((a, b) => b.p7 - a.p7), no = all.indexOf(me) + 1, L = E.topLists(C.s, C.m);
  const line = !C.s.friends.length ? 'rank.alone' : no === 1 ? 'rank.first' : no === all.length ? 'rank.last' : 'rank.mid';
  const bars = (list, cls) => { const max = list[0]?.kcal || 1; return list.length ? list.slice(0, 4).map((x) => html`<div class="bar"><span>${x.n}<small>${x.times} 次</small></span><b>${x.kcal} 千卡</b><i class="${cls}" style="width:${(x.kcal / max * 100).toFixed(1)}%"></i></div>`) : html`<p class="dim">近 7 天没有记录</p>`; };
  const eaten = L.buy[0], sold = L.sell.reduce((a, x) => a + x.kcal, 0);
  return html`${head('龙虎榜', `近 7 日，${C.say(line, { no: `${no} 名` }, C.today)}`)}<main>
<div class="row seat th"><span></span><span>好友席位</span><span>指数</span><span>近 7 日</span></div>
${all.map((f, i) => html`<button type="button" class="row seat ${f.me ? 'me' : ''}" data-act="${f.me ? '' : 'open-row'}" data-id="${f.id}"><b class="${i < 3 ? 'yl' : 'dim'}">${i + 1}</b><span class="nm2">${f.seat}<small>${f.me ? '我' : E.dayDiff(f.d, C.today) > 1 ? `${md(f.d)} 的成绩，催他更新` : ''}</small></span><span>${f1(f.idx)}</span><b class="${ink(f.p7)}">${pc(f.p7)}</b></button>${C.ui.open === f.id && !f.me && html`<div class="ops"><button type="button" class="btn line" data-act="del-friend" data-id="${f.id}">把他踢下榜</button></div>`}`)}
<form class="pad find" data-form="friend"><input name="code" placeholder="粘贴朋友发来的战绩码" aria-label="朋友的战绩码" autocomplete="off" required><button class="btn red">上榜</button></form>
<section class="pad"><button type="button" class="btn line" data-act="copy-code">复制我的战绩码，发给朋友</button><p class="dim">战绩码只含席位名、指数和涨跌幅，不含体重。榜单不联网，成绩变了要重新发码。</p></section>
${sec('我的买入榜', C.say('rank.buy'))}<section class="pad">${bars(L.buy, 'rb')}</section>
${sec('我的卖出榜', eaten && sold && sold < eaten.kcal ? C.say('rank.debt', { food: eaten.n }) : C.say('rank.sell'))}<section class="pad">${bars(L.sell, 'gb')}</section></main>${ticker(C)}${nav('/rank')}`;
}

// ---------- 战报 ----------
export function report(C, R) {
  const week = C.ui.rep === 'week', masked = C.s.settings.maskReport || C.mask, t = C.day;
  return html`${head('收盘战报', week ? '近 7 天' : dayBar(C))}<main><section class="pad">${seg('rep', [['day', '日报'], ['week', '周报']], C.ui.rep)}</section>
<section class="pad"><canvas id="card" width="1080" height="1440" role="img" aria-label="${R.alt}"></canvas></section>
<section class="three btns"><button type="button" class="btn line" data-act="mask" aria-pressed="${masked}">${masked ? '显示体重' : '体重打码'}</button><button type="button" class="btn line" data-act="copy-code">复制战绩码</button><button type="button" class="btn red" data-act="save-card">保存图片</button></section>
${!week && t.ask && askBox(C, t)}${!week && underTip(C, t)}</main>${nav('/report')}`;
}

// ---------- 开户 ----------
const goalPick = (on) => html`<div class="goals" role="group" aria-label="操盘目标"><div class="goal th"><span>目标</span><span>体重</span><span>脂肪</span><span>肌肉</span></div>${Object.entries(E.GOALS).map(([k, g]) => html`<button type="button" class="goal" data-act="goal" data-v="${k}" aria-pressed="${String(k === on)}"><b>${g.name}</b>${g.way.map((x) => html`<span class="${/涨/.test(x) ? 'up' : /降/.test(x) ? 'dn' : 'dim'}">${x}</span>`)}</button>`)}</div>`;
export function open(C) {
  const p = C.ui.form, edit = !!C.s.profile && !C.demo, w = E.GOALS[p.goal].weights, q = C.formPreview();
  const inp = (n, lab, extra) => html`<label>${lab}<input name="${n}" data-in="form" data-f="${n}" value="${p[n] ?? ''}" ${raw(extra)}></label>`;
  return html`${head(edit ? '账户资料' : '开户', edit ? '' : '第一次打开时填一次', edit && ['/me', '我的'])}<main class="form"><form data-form="open" class="open" novalidate>
${inApp}<section class="pad"><h2 id="hello" class="hello">${C.hello()}</h2><p class="dim">不用注册，数据只存在这台设备上。</p></section>
<section class="pad grid2">${inp('name', '席位名，战报和龙虎榜上显示', 'maxlength="14" class="wide" placeholder="如 炸鸡路营业部" autocomplete="off"')}
<label>性别，用来估算代谢<select name="sex" data-in="form" data-f="sex"><option value="m"${p.sex === 'm' && raw(' selected')}>男</option><option value="f"${p.sex === 'f' && raw(' selected')}>女</option></select></label>${inp('age', '年龄', 'type="number" inputmode="numeric" placeholder="28"')}
${inp('cm', '身高 cm', 'type="number" inputmode="decimal" step="any" placeholder="175"')}${inp('startKg', edit ? '开仓体重 kg' : '现在体重 kg', 'type="number" inputmode="decimal" step="any" placeholder="75"')}
${E.GOALS[p.goal].dir !== 0 && inp('targetKg', '止盈体重 kg', 'type="number" inputmode="decimal" step="any" placeholder="目标"')}
<label>平时活动量<select name="activity" data-in="form" data-f="activity">${[[1.2, '久坐为主'], [1.35, '经常走动'], [1.5, '体力工作']].map(([v, n]) => html`<option value="${v}"${Number(p.activity) === v && raw(' selected')}>${n}</option>`)}</select></label>
${edit && C.m.usual != null && html`<p class="dim small wide">月记里有手表活动量，额度按手表算。“平时活动量”只在踢球那天用。</p>`}${C.hasProt && edit && inp('prot', '每日蛋白质 克，不填按体重算', `type="number" inputmode="numeric" placeholder="${E.protGoal({ ...C.s.profile, prot: 0 }, C.m.today.body)}"`)}${C.hasCaf && edit && inp('caf', '咖啡因上限 毫克，不填按 400', 'type="number" inputmode="numeric" placeholder="400"')}</section>
${sec('操盘目标', '三样各往哪走，先看清再选')}<section class="pad">${goalPick(p.goal)}<p class="goalnote">${E.GOALS[p.goal].note}</p>
<div class="weights">${Object.entries(w).map(([k, v]) => html`<span>${E.PARTS[k]}</span><i><b style="width:${v / 50 * 100}%"></b></i><span>${v}%</span>`)}</div></section>
${p.goal !== 'bulk' && html`<button type="button" class="item bt" role="switch" aria-checked="${!!p.fast52}" data-act="fast52"><span>5+2 轻断食<small>每周两天少吃，另外五天吃够。不用就别开</small></span><i class="sw"></i></button>
${p.fast52 && html`<div class="tip">每周（周一到周日）最多两天，不能连着，每天不少于 900 千卡，这两天不熔断。另外五天按消耗吃，不再少吃。多出一天、连着两天、不到 900，照样熔断。<br>断食日别排在练力量或大强度运动那天。怀孕、有糖尿病、有过进食问题的别开，先问医生。</div>`}`}
<button type="button" class="item bt" role="switch" aria-checked="${!!p.win}" data-act="win168"><span>16+8 轻断食<small>每天只在 8 小时里吃，热量照样要吃够。不用就别开</small></span><i class="sw"></i></button>
${p.win && html`<section class="pad"><label>每天几点到几点吃<select name="winAt" data-in="form" data-f="winAt">${Array.from({ length: E.WIN.to - E.WIN.from + 1 }, (_, i) => E.WIN.from + i).map((h) => html`<option value="${h}"${Number(p.winAt) === h && raw(' selected')}>${h}:00 到 ${h + E.WIN.hours}:00</option>`)}</select></label></section><div class="tip">守住的那天，另加饮食满分的一成；窗口外吃了东西，扣两成，一天只扣一次。从打开这天算起，以前的不动。<br>水、黑咖啡、无糖茶不算。没写几点吃的那天，不加不扣。<br>别为了守窗饿着：吃得太少照样熔断，关窗时还没吃够的，补一顿不扣分。怀孕、有糖尿病、有过进食问题的别开，先问医生。</div>`}
<section class="pad heat bt"><b>毒舌强度</b>${seg('heat', HEAT.map((n, i) => [i, n]), C.ui.heat)}</section>
<section class="three bt" id="preview">${preview(q)}</section>
<p class="pad err" id="err" role="alert"></p>
<section class="pad stack">${C.ui.pending && !edit && html`<p class="yl">开户后一起导入 ${C.ui.pending.length} 条记录。<button type="button" class="lnk" data-act="pending-drop">取消导入</button></p>`}<button class="btn red xl">${edit ? '保存' : C.say('open.btn')}</button>${!edit && html`<a class="btn line" href="#/note">有以前的记录？丢文字或文件进来</a><button type="button" class="btn line" data-act="demo-on">先看看演示账户</button>`}</section></form></main>`;
}
export const preview = (q) => html`${cell('每日热量额度', q ? `${q.quota} 千卡` : '--')}${cell(q?.fast ? '熔断线，断食日是 900' : '熔断线，吃得比这少会扣分', q ? `${q.fuse} 千卡` : '--', 'yl')}`;

// ---------- 我的 ----------
// 改过代码再架给别人用的，把这里换成你自己那份源码的地址（AGPL 的要求）
const SOURCE = 'https://github.com/bigbiglin7-code/roushen';
export function me(C) {
  const s = C.s.settings, p = C.s.profile, sw = (act, on, t, d) => html`<button type="button" class="item" role="switch" aria-checked="${on}" data-act="${act}"><span>${t}<small>${d}</small></span><i class="sw"></i></button>`;
  const link = (h, t, d) => html`<a class="item" href="#${h}"><span>${t}<small>${d}</small></span><i>›</i></a>`, act = (a, t, d) => html`<button type="button" class="item" data-act="${a}"><span>${t}<small>${d}</small></span><i>›</i></button>`;
  return html`${head('我的', p.name, ['/', '大盘'])}<main>${C.demo && html`<div class="tip">现在看的是演示账户，改动不会保存。<button type="button" class="lnk" data-act="demo-off">退出演示</button></div>`}
${sec('账户', '')}${link('/open', '账户资料', `${E.GOALS[p.goal].name}，${C.m.today.aim ? `今天断食日，目标 ${E.FAST.min}–${E.FAST.max} 千卡` : `每日额度 ${C.m.today.quota} 千卡`}${E.canFast(p, C.m.today.body, C.today) ? '，5+2 开着' : ''}${C.m.today.win ? '，16+8 开着' : ''}`)}
<section class="pad heat"><b>毒舌强度</b>${seg('heat', HEAT.map((n, i) => [i, n]), s.heat)}</section>
${sec('录屏和截图', '')}${sw('mask-all', s.maskAll, '全程体重打码', '所有页面的体重都遮住，方便录屏')}${sw('clean', s.clean, '发平台去脏字', '界面和战报图都不带粗口，毒舌照旧')}${sw('demo-toggle', C.demo, '演示账户', '用编出来的 72 天数据，不动你的账本')}
${sec('数据', C.demo ? '' : `${C.s.recs.length} 条记录`)}${act('backup', '备份到文件', C.demo ? '演示账户不能备份' : s.lastBackup ? `上次备份 ${s.lastBackup}` : '还没备份过。换手机或清浏览器数据前，一定先备份')}
${!C.demo && link('/cloud', '云端文档', s.cloud.url ? `已接上${s.cloud.at ? `，上次更新 ${when(s.cloud.at)}` : ''}` : '可选。谷歌云盘里的月记改了，点一下就更新')}${link('/diet', '饮食记录', '每天吃了什么、多少热量和营养')}${link('/note', '丢进来就记', '一段话、Markdown、Word、表格，自动入账')}${link('/import', '苹果健康和恢复备份', '也能下载表格模板')}${link('/ai', '拍照识别', s.ai.key ? `已开启：${s.ai.model}` : '可选，要用自己的 AI 密钥')}
${sec('装到手机桌面', '')}${globalThis.isSecureContext ? html`<p class="pad dim">iPhone：用 Safari 打开，点分享按钮，选“添加到主屏幕”。安卓：用 Chrome 打开，点菜单里的“安装应用”。装好以后断网也能用。iPhone 上只在浏览器里开、隔几天不用，系统可能会清掉数据，所以建议装到桌面。</p>` : html`<p class="pad dim">现在用的是电脑临时开给手机的地址：电脑关了就打不开，也不能离线、不能装到桌面。以后换成正式链接，这里记的账不会自动过去，要先备份到文件，再到新地址导入。</p>`}
${sec('热量怎么算', '')}<p class="pad dim">额度按常用的 Mifflin-St Jeor 公式估算，再按目标加减，最低不会低于熔断线。${C.m.days.some((x) => x.how) && '月记里写了手表活动量的日子，消耗按静息加手表活动的 75% 算；足球用净消耗，不打折，也不重复算。'}食物热量是大概值。${C.hasProt && '写了蛋白质的日子，蛋白质占饮食分的三成；没写的照旧打分。肾不好的，蛋白质吃多少先问医生。'}${C.hasNu && '碳水和脂肪都写全的日子，各占一成：碳水占热量 35% 到 60%、脂肪占 20% 到 35% 就拿满。微量营养和咖啡因不打分。'}这些只供参考，不能当医疗建议；怀孕、有慢性病或有过进食问题的人，先问医生。</p>
${sec('开源', 'AGPL-3.0')}<a class="item" href="${SOURCE}" target="_blank" rel="noopener noreferrer"><span>源码<small>在 GitHub 上，能看、能改、能自己架一份</small></span><i>›</i></a>
<section class="pad"><button type="button" class="lnk dn2" data-act="wipe">销户，清空这台设备上的全部数据</button></section></main>${nav('')}`;
}

// ---------- 导入 ----------
const RECORD_LABEL = { weight: '体重', sleep: '睡眠', food: '饮食', set: '力量组', cardio: '运动' };
const SOURCE_LABEL = { apple: '苹果健康', notes: '月记 / 文本', table: '表格', json: 'JSON', chat: '文字' };
const importAlert = (s) => s && html`<p class="pad yl" role="alert">${s}</p>`;
const importIcons = {
  apple: 'M3 11C-1 4 7 1 12 6C17 1 25 4 21 11L12 21Z M2 12H8L10 9L13 15L15 12H22',
  custom: 'M3 5H10L12 7H21V20H3Z M12 10V17M9 14L12 17L15 14',
  paste: 'M9 4H5V21H19V4H15 M9 3H15V7H9Z M9 12H15M9 16H14',
};
const importEntry = (mode, title, subtitle) => html`<${raw(mode === 'paste' ? 'a href="#/note"' : 'button type="button" data-act="pick"')} class="imp-entry" data-v="${mode}">
<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="${importIcons[mode]}"/></svg>
<span>${title}<small>${subtitle}</small></span><span aria-hidden="true">›</span></${raw(mode === 'paste' ? 'a' : 'button')}>`;

function importHome(C) {
  return html`${sec('官方数据', 'ZIP / XML')}
${importEntry('apple', '导入苹果健康', '体重、睡眠、饮食、体能训练')}
<input type="file" id="imp-apple" hidden accept=".zip,.xml,application/zip,application/xml,text/xml" aria-label="选择苹果健康导出包">
<p class="pad dim">在 iPhone「健康」里点头像，选择「导出所有健康数据」。直接选压缩包，无需解压。</p>
${sec('自定义数据', '可一次选多份记录')}
${importEntry('custom', '选择云盘或本机文件', 'MD、TXT、CSV、TSV、XLSX、JSON、ZIP')}
<input type="file" id="imp-custom" multiple hidden accept=".md,.markdown,.txt,.csv,.tsv,.xlsx,.json,.zip,text/markdown,text/plain,text/csv,application/json,application/zip,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="选择自定义文件">
${importEntry('paste', '打字或粘贴文字', '随口说的、其他 AI 里的、月记正文都行')}
<p class="pad dim">在系统「文件」里选云盘的饮食睡眠、训练月记。找不到云盘时，可先下载文件或直接粘贴正文。</p>
<div class="pad imp-tools"><span class="dim">表格列名可自行匹配</span><button class="lnk" type="button" data-act="template">下载表格模板</button></div>
${sec('恢复备份', '仅肉身证券备份')}
<button class="item" type="button" data-act="pick" data-v="restore"${C.demo && raw(' disabled')}><span>选择备份文件<small>${C.demo ? '请先退出演示账户' : '确认后会替换本机资料和全部记录'}</small></span><i>›</i></button>
<input type="file" id="imp-restore" hidden accept=".json,application/json" aria-label="选择备份文件">`;
}

function pasteForm(C) {
  const u = C.ui.imp;
  return html`<form data-form="imp-paste" class="pad stack">
<textarea class="codebox" id="paste" data-in="imp-text" name="body" rows="8" autocomplete="off" spellcheck="false" aria-label="要记的内容" placeholder="打字、说话转文字或粘贴，比如：&#10;昨晚12点睡7点起，体重70.5&#10;早上两个包子一杯豆浆，中午牛肉面&#10;农夫行走24kg 40米4组，平板支撑1分钟3组&#10;晚上快走40分钟">${u.text}</textarea>
<button class="btn red xl">${C.s.profile ? '自动记账' : '读一下'}</button>
<div class="${globalThis.navigator?.clipboard?.readText ? 'two' : 'stack'}">${globalThis.navigator?.clipboard?.readText && html`<button type="button" class="btn line" data-act="note-read">从剪贴板粘贴</button>`}<button type="button" class="btn line" data-act="pick" data-v="auto">选文件</button></div>
<input type="file" id="imp-auto" multiple hidden aria-label="选择要记的文件">
<p class="dim">${C.s.profile ? '认出来就直接入账，记错了能改，也能整批撤回。' : '先读给你看，开户后一起入账。'}没写日期的，算${C.date === C.today ? '今天' : ` ${md(C.date)}`}的。</p>
<p class="dim">文件可以是 Markdown、Word、Excel、TXT、苹果健康压缩包，一次能选好几份。选文件时可以从 iCloud、谷歌云盘等云盘里挑；电脑上直接拖进来。</p>
<p class="dim">在本机按规则识别，不联网，也不是 AI。没写热量的按食物库估，会标“估”。</p></form>
${C.ui.last && html`<div class="pad imp-tools"><span class="dim">${C.ui.last.n ? `上一批记了 ${C.ui.last.n} 条` : '上一批只补了营养或换了旧写法'}</span><button type="button" class="lnk" data-act="imp-undo">撤回上一批</button></div>`}
${sec('从其他 AI 搬过来', '')}
<button type="button" class="item" data-act="note-ask"><span>复制一段话，发给你的 AI<small>它会把聊过的记录排成好认的格式，再贴回上面</small></span><i>›</i></button>
<a class="item" href="#/import"><span>苹果健康怎么导出、恢复备份<small>还有表格模板</small></span><i>›</i></a>`;
}

function columnForm(C) {
  const u = C.ui.imp, { i, roles, err } = u.mapping, source = u.sources[i], { head } = source.table;
  return html`<form data-form="imp-map">
<section class="pad stack"><h2>${source.name}</h2><p class="dim">左边是原表列名。选好日期和要导入的列，其余设为「忽略」。表头或数值可注明斤、磅和分钟。</p>
${importAlert(err || source.error)}
${head.map((label, j) => html`<label class="imp-col"><span>${label || `第 ${j + 1} 列`}</span>
<select data-in="imp-field" data-i="${j}">${Object.entries(FIELDS).map(([value, title]) => html`<option value="${value}"${roles[j] === value && raw(' selected')}>${title}</option>`)}</select></label>`)}
</section><div class="imp-actions"><button type="button" class="btn line" data-act="imp-map-back">返回</button><button class="btn red">就这么记</button></div></form>`;
}

// 导入的力量组还没挂到动作上，记法先看自己已有的，再看记录里带的
const liftOf = (C, r) => (r.lift ? C.lift(r.lift) : findLift(C.s.lifts, r.liftName) || { ...r, name: r.liftName });
// 一模一样的几组并成一行
function rowGroups(C, list) {
  const out = [], at = new Map();
  for (const e of list) {
    const l = e.r.k === 'set' && liftOf(C, e.r), k = l && [e.source, e.r.d, e.r.t, l.name, setText(e.r, l), paceText(e.r), e.checked, e.reason].join('|');
    if (k && at.has(k)) { at.get(k).push(e); continue; }
    const g = [e]; out.push(g); if (k) at.set(k, g);
  }
  return out;
}
function recText(C, r) {
  if (r.k === 'weight') return ['体重', C.mask ? MASK : weightText(r)];
  if (r.k === 'sleep') return ['睡眠', hrs(E.sleepHours(r))];
  if (r.k === 'food') return [r.name, `${r.kcal} 千卡`];
  if (r.k === 'set') { const l = liftOf(C, r); return [l.name, setText(r, l)]; }
  return [r.name, `${r.min} 分钟`];
}
function importRow(C, group) {
  const [{ r, checked, reason, source, est }] = group, id = group.map((e) => e.id).join(','), src = C.ui.imp.sources[source], [name, value] = recText(C, r);
  const small = html`<small>${src.chat ? dayName(C, r.d) : r.d}${r.timeUnknown ? (src.chat ? '' : ' · 时刻未报') : r.t && ` · ${r.t}`}${r.k === 'sleep' && E.bedKnown(r) && ` · ${r.bed} 到 ${r.up}`}</small>
${C.ui.imp.sources.length > 1 && html`<small>${src.topic || SOURCE_LABEL[src.kind]} · 第 ${source + 1} 份</small>`}`, box = reason || (checked ? '✓' : '＋');
  // 随手写的饭，热量当场就能改
  if (r.k === 'food' && src.chat) return html`<div class="imp-row imp-food${reason || !checked ? ' off' : ''}"><button type="button" class="imp-check" data-act="imp-row" data-v="${id}" aria-pressed="${checked && !reason}" aria-label="${name}"${reason && raw(' disabled')}>${box}</button><span>${name}${small}</span>
<label><input type="number" inputmode="numeric" min="0" max="9000" value="${r.kcal}" data-in="imp-kcal" data-v="${id}" aria-label="${name}的热量"${reason && raw(' disabled')}><span>千卡${est ? '，估' : ''}</span></label></div>`;
  return html`<button class="imp-row" type="button" data-act="imp-row" data-v="${id}" aria-pressed="${checked && !reason}"${reason && raw(' disabled')}>
<span class="imp-check">${box}</span><span>${name}${small}${r.k === 'set' && paceText(r) && html`<small>${paceText(r)}</small>`}</span>
<span>${value}${group.length > 1 && html`<small>${group.length} 组</small>`}${r.prot != null && html`<small>蛋白 ${r.prot} 克</small>`}${r.k === 'cardio' && html`<small>${r.km ? `${r.km} 公里 · ` : ''}${r.kcal == null ? '按项目估算' : `${r.kcal} 千卡`}</small>`}</span></button>`;
}
// 认出是吃的但估不出热量：点一档补上
const ASK_SIZES = [['少', 300], ['一般', 600], ['多', 1000]];
const askRows = (C) => { const all = C.ui.imp.sources.flatMap((s, i) => (s.asks || []).map((a, j) => ({ a, i, j }))); return all.length > 0 && html`${sec(`${all.length} 样估不出热量`, '点一档，点完还能改')}
${all.map(({ a, i, j }) => html`<div class="pad imp-ask"><span>${a.name}<small>${dayName(C, a.d)}</small></span><div class="tags">${ASK_SIZES.map(([n, v]) => html`<button type="button" data-act="imp-ask" data-i="${i}" data-j="${j}" data-v="${v}">${n} ${v}</button>`)}<button type="button" data-act="imp-ask" data-i="${i}" data-j="${j}" data-v="0">不记</button></div></div>`)}`; };
const missRows = (C) => { const all = C.ui.imp.sources.flatMap((s) => s.miss || []); return all.length > 0 && html`${sec(`${all.length} 句没记上`, html`<button type="button" class="lnk" data-act="imp-fix">改一改再记</button>`)}
${all.slice(0, 40).map((x) => html`<div class="pad imp-miss"><span>${x.text}</span><small>${x.why}</small></div>`)}`; };

const pager = (act, page, pages) => pages > 1 && html`<div class="imp-pages"><button type="button" data-act="${act}" data-v="${page - 1}"${!page && raw(' disabled')}>‹ 上一页</button><span>${page + 1} / ${pages}</span><button type="button" data-act="${act}" data-v="${page + 1}"${page + 1 === pages && raw(' disabled')}>下一页 ›</button></div>`;

// 对不上的地方：默认保留已有的，点一行轮换处理方式
const CLASH = [['keep', '保留已有的'], ['file', '换成文件的'], ['both', '两边都记']];
const CLASH_LABEL = { food: '饮食', weight: '体重', sleep: '睡眠', gym: '力量训练' };
function clashText(C, k, list) {
  const [r] = list;
  if (r.k === 'food' && list.length < 3) return list.map((x) => `${x.name} ${x.kcal} 千卡`).join('；');
  if (r.k === 'food') return `${list.length} 笔，共 ${list.reduce((n, x) => n + x.kcal, 0)} 千卡`;
  if (r.k === 'weight') return C.mask ? MASK : weightText(r);
  if (r.k === 'sleep') return `${hrs(list.reduce((n, x) => n + E.sleepHours(x), 0))}${E.bedKnown(r) ? `，${r.bed} 到 ${r.up}` : ''}`;
  if (k === 'gym' && r.k === 'cardio') return `整节 ${list.reduce((n, x) => n + x.min, 0)} 分钟`;
  if (r.k === 'cardio') return list.map((x) => `${x.min} 分钟${x.kcal == null ? '' : `，${x.kcal} 千卡`}`).join('；');
  const m = new Map(); for (const r of list) { const k = [setText(r, liftOf(C, r)), paceText(r)].filter(Boolean).join('，'); m.set(k, (m.get(k) || 0) + 1); }
  return m.size > 3 ? `${list.length} 组` : [...m].map(([k, n]) => `${k}，${n} 组`).join('；');
}
function clashBox(C, clashes) {
  const { cloud } = C.ui.imp, chat = !cloud && C.ui.imp.sources.every((s) => s.chat), names = CLASH.map(([v, n]) => [v, v !== 'file' ? n : cloud ? '换成云端的' : chat ? '换成新写的' : n]);
  const list = clashes.slice().sort((a, b) => b.d.localeCompare(a.d)), size = 8, pages = Math.ceil(list.length / size), page = Math.min(C.ui.imp.clashPage, pages - 1), on = cloud ? (list.every((c) => c.choice === list[0].choice) ? list[0].choice : '') : Object.keys(C.ui.imp.choices).length ? '' : C.ui.imp.fallback;
  return html`<div class="sec" id="imp-clashes"><h2 class="yl">${list.length} 处和已有的记录对不上</h2></div>
<div class="pad stack"><p class="dim">同一天的同一项，两边写得不一样。都记进去可能算重，所以先保留已有的。点一行可以单独改，马上生效。</p>${seg('imp-clash-all', names, on)}</div>
${list.slice(page * size, (page + 1) * size).map((c) => html`<button class="imp-row imp-clash" type="button" data-act="imp-clash" data-v="${c.id}">
<span>${CLASH_LABEL[c.k] || c.name}<small>${c.d}</small><small>已有：${clashText(C, c.k, c.had)}</small><small>${cloud ? '云端' : chat ? '新写' : '文件'}：${clashText(C, c.k, c.has)}</small></span>
<span class="${c.choice === 'keep' ? '' : 'yl'}">${names.find(([v]) => v === c.choice)[1]} ›</span></button>`)}
${pager('imp-clash-page', page, pages)}
<p class="pad dim">${cloud ? '选好了会记住，两边都没再变就不重复问。' : chat ? '饮食只比同一顿，没写到的几顿不动。' : '换成文件的，会去掉那天已有但文件里没有的。'}体重、睡眠每天只留一条，选两边都记时仍保留已有的。</p>`;
}

// 一段话识别出来的结果，条数少，一屏看完
function notePreview(C, plan) {
  const { entries, recs, clashes } = plan, size = 30, rows = rowGroups(C, entries.slice().sort((a, b) => b.r.d.localeCompare(a.r.d) || (a.r.t || '').localeCompare(b.r.t || '')));
  const pages = Math.ceil(rows.length / size), page = Math.min(C.ui.imp.page, Math.max(0, pages - 1)), est = entries.filter((e) => e.take && e.est).length;
  return html`${bookedTop(C, plan, est > 0 && `其中 ${est} 条是估的`)}
${askRows(C)}${clashes.length > 0 && clashBox(C, clashes)}
${rows.length > 0 && html`<div id="imp-rows">${sec('认出来的', C.ui.imp.batch ? '点 ✓ 去掉，热量能直接改' : '点 ✓ 可以不记')}${rows.slice(page * size, (page + 1) * size).map((g) => importRow(C, g))}${pager('imp-page', page, pages)}</div>`}
${missRows(C)}
${badFiles(C)}${bookedEnd(C, recs.length, 'imp-paste', '返回修改')}`;
}
// 两种结果页共用的头和尾：已经入账的给撤回，还没开户的去开户
const spanOf = (recs) => { const l = [...new Set(recs.map((r) => r.d))].sort(); return !l.length ? '' : l.length === 1 ? md(l[0]) : `${md(l[0])} 到 ${md(l.at(-1))}，${l.length} 天`; };
const kindsOf = (recs) => { const n = {}; for (const r of recs) n[r.k] = (n[r.k] || 0) + 1; return Object.entries(RECORD_LABEL).filter(([k]) => n[k]).map(([k, name]) => `${name} ${n[k]}`).join(' · '); };
function bookedTop(C, { recs, entries }, note) {
  const on = !!C.ui.imp.batch;
  return html`<section class="pad stack"><div class="imp-stat" role="status"><span><b class="up">${recs.length}</b> 条${on ? '已入账' : '待入账'}</span><small>${note}</small></div>
${recs.length ? html`<p class="dim">${spanOf(recs)}　${kindsOf(recs)}</p>` : entries.length > 0 && html`<p class="yl">没有新的要记，读到的都已经在账本里，或者和已有的对不上。</p>`}
${on && recs.length > 0 && html`<button type="button" class="btn line" data-act="imp-done" data-v="card">生成${new Set(recs.map((r) => r.d)).size > 1 ? '最后一天的' : ''}战报图</button>`}
${on && recs.some((r) => r.k === 'set') && likeLifts(C.s).length > 0 && html`<a class="lnk" href="#/sell">有几个动作名字很像，去看看是不是同一个 ›</a>`}</section>`;
}
// 没有新增、但换过旧餐名的，也要能撤回
const bookedEnd = (C, n, back, label, b = C.ui.imp.batch) => (b
  ? html`<div class="imp-actions"><button type="button" class="btn line" data-act="${n || b.gone.length ? 'imp-undo' : 'imp-no'}">${n || b.gone.length ? '撤回' : '再丢一份'}</button><button type="button" class="btn red" data-act="imp-done">好了，去看盘</button></div>`
  : html`<div class="imp-actions"><button type="button" class="btn line" data-act="${back}">${label}</button><button type="button" class="btn red" data-act="imp-ok"${!n && raw(' disabled')}>去开户 · ${n} 条</button></div>`);
const badFiles = (C) => { const l = C.ui.imp.sources.filter((s) => s.error && !s.table); return l.length > 0 && html`${sec(`${l.length} 份文件没读出来`, '')}${l.slice(0, 40).map((s) => html`<div class="pad imp-miss"><span>${s.name}</span><small>${s.error}</small></div>`)}`; };

// 照模板写的月记里写偏的行。复制给 AI，让它照模板改
const lostRows = (s) => (s.bad || []).map((n, k) => [n, s.lines?.[k] || '']).filter(([n]) => !s.issues?.some((x) => x.n === n && x.lost));
function formatBox(C) {
  const list = C.ui.imp.sources.filter((s) => s.issues?.length), all = list.flatMap((s) => s.issues), lost = all.filter((x) => x.lost).length;
  const rows = (gone) => list.map((s) => { const l = s.issues.filter((x) => x.lost === gone); return l.length > 0 && html`<div class="pad imp-miss"><span>${s.name}</span>${l.slice(0, 20).map((x) => html`<small>第 ${x.n} 行：${C.mask && /体重|晨重/.test(x.text) ? '写到体重，打码时不显示' : x.text.slice(0, 60)}</small><small class="yl">${x.why}</small>`)}${l.length > 20 && html`<small>还有 ${l.length - 20} 行，复制的时候都带上。</small>`}</div>`; });
  return all.length > 0 && html`${sec('没按模板写的', lost ? `${lost} 行的数没记上` : '数都读到了')}
${rows(true)}${all.length > lost && html`<details class="manage"><summary>${all.length - lost} 行只是写法不标准，数都读到了</summary>${rows(false)}</details>`}
<section class="pad stack"><button type="button" class="btn line" data-act="fix-copy">复制，发给记录的 AI 去改</button><p class="dim">里面写了是哪几行、怎么改，还带着模板。AI 改完，再读一次就好。</p></section>`;
}
const notesRead = (C) => { const n = new Set(C.ui.imp.sources.flatMap((s) => (s.notes || []).map((x) => x.d))).size; return n > 0 && html`<p class="dim">${n} 天的说明也读了，收在交易页每天的最下面。</p>`; };

const paceNote = (n) => n > 0 && html`<p class="dim">${n} 组训练补上了速度、坡度或间歇，指数没动。</p>`;
// 以前导入过的同一条：换了新写法的，和补上营养的，分开说
function renewed({ renew }) {
  const l = [...renew], named = l.filter(([a, b]) => a.name !== b.name || a.t !== b.t).length, more = l.filter(([a, b]) => moreOf(a, b)?.length), sets = more.filter(([a]) => a.k === 'set').length, full = more.length - sets;
  return html`${named > 0 && html`<p class="dim">认出 ${named} 笔以前导入过的饮食，餐名和时间换成了新写法，热量没动。</p>`}${full > 0 && html`<p class="dim">${full} 笔以前的饮食补上了营养，那些天的饮食分跟着重算。</p>`}${paceNote(sets)}`;
}

// ---------- 云端更新的结果 ----------
// 热量没变、营养数字变了的，只列变了的那几样
const nuDiff = (a, b) => { const l = [['蛋白', a.prot, b.prot, ' 克'], ...NUTRIENTS.map(({ key, name, unit }) => [name, a.nu?.[key], b.nu?.[key], { g: ' 克', mg: ' 毫克', μg: ' 微克' }[unit]])].filter(([, x, y]) => x !== y && y != null); return l.length > 0 && l.slice(0, 3).map(([n, x, y, k], i) => html`${i > 0 && raw('<br>')}${n} ${x ?? '没写'}<br>改成 ${y}${k}`); };
const ROWS = 40; // 每一类最多列这么多，再多就只说条数
function cloudPreview(C, plan) {
  const u = C.ui.imp, { added, changed, removed, filled, met, clashes } = plan, known = C.s.settings.cloud.choices, by = (f) => (a, b) => f(b).d.localeCompare(f(a).d) || (f(a).t || '').localeCompare(f(b).t || '');
  const old = clashes.filter((c) => known[c.id] && !u.choices[c.id]), asked = clashes.filter((c) => !old.includes(c)), mine = plan.entries.filter((e) => e.mine);
  const rows = (list, on) => rowGroups(C, list.slice().sort(by((e) => e.r))).slice(0, ROWS).map((g) => { const [{ r }] = g, [name, value] = recText(C, r); return html`<button class="imp-row" type="button" data-act="cloud-pass" data-v="${plan.key(r)}" data-n="${g.length}" aria-pressed="${on}"><span class="imp-check">${on ? '✓' : '＋'}</span><span>${name}<small>${dayName(C, r.d)}${!r.timeUnknown && r.t && ` · ${r.t}`}</small>${r.k === 'set' && paceText(r) && html`<small>${paceText(r)}</small>`}</span><span>${value}${g.length > 1 && html`<small>${g.length} 组</small>`}${r.prot != null && html`<small>蛋白 ${r.prot} 克</small>`}</span></button>`; });
  const line = (r, value, note) => html`<div class="imp-row plain"><span>${recText(C, r)[0]}<small>${dayName(C, r.d)}${note}</small></span><span>${value}</span></div>`, more = (l) => l.length > ROWS && html`<p class="pad dim">还有 ${l.length - ROWS} 条，没全列出来。</p>`;
  const diff = (a, b) => { const x = recText(C, a), y = recText(C, b); return x[1] !== y[1] ? html`<s>${x[1]}</s><br>${y[1]}` : b.k === 'set' && paceText(a) !== paceText(b) ? html`${y[1]}<small><s>${paceText(a)}</s></small><small>${paceText(b)}</small>` : nuDiff(a, b) || y[1]; };
  const total = added.length + changed.length + removed.length, pairs = [...filled.map((x) => [x.from, x.e.r]), ...met.map((e) => [e.old, e.r])], extra = pairs.filter((x) => moreOf(...x)?.length).map((x) => x[1]), paced = extra.filter((r) => r.k === 'set'), sets = paced.length, full = extra.length - sets, bad = u.sources.filter((s) => s.error || lostRows(s).length || s.miss?.length || s.asks?.length);
  const named = filled.filter((x) => x.named).length, late = pairs.filter(([a, b]) => a.name === b.name && !moreOf(a, b)?.length && (a.timeUnknown && !b.timeUnknown || a.km == null && b.km != null)).length;
  const off = u.sources.reduce((k, x) => k + (x.issues?.length || 0), 0);
  return html`<section class="pad stack"><div class="imp-stat" role="status"><span>${!total && off ? html`<b class="yl">${off}</b> 行没按模板写` : html`<b class="up">${total}</b> 处更新${u.batch ? '，已入账' : ''}`}</span><small>读了 ${u.sources.length} 份文件</small></div>
<p class="dim">${total ? [[added, '新增'], [changed, '改了'], [removed, '删了']].filter(([l]) => l.length).map(([l, n]) => `${n} ${l.length} 条`).join(' · ') : full || sets || late || named ? '吃了什么、练了什么都没变。' : '云端没有新的改动。'}</p>
${met.length > 0 && html`<p class="dim">认出 ${met.length} 条以前记过的，往后跟着云端走。</p>`}${full > 0 && html`<p class="dim">${full} 笔补上了营养（蛋白、碳水、脂肪、咖啡因这些），热量没动。写全了的日子，饮食分跟着重算。</p>`}${paceNote(sets)}${named > 0 && html`<p class="dim">${named} 笔饮食只是名字换了写法，热量没变。</p>`}${late > 0 && html`<p class="dim">${late} 条补上了时间或距离，数没变。</p>`}${notesRead(C)}</section>
${plan.kept.length > 0 && html`${sec('像被整份盖掉了', '旧记录先留着，没删')}${plan.kept.map((x) => html`<div class="pad imp-miss"><span>${x.name}</span><small class="yl">比上次少了 ${x.days} 天、${x.n} 条。多半是写月记的 AI 只写了新的一天，把前面的盖掉了。</small></div>`)}
<section class="pad stack"><p class="dim">用电脑打开谷歌云盘，右键这份文件，点「文件信息」→「管理版本」，找到盖掉之前的那版，先点「永久保留」才能下载。把前面的日子补回去，再更新一次。</p><button type="button" class="btn line" data-act="cloud-gone">是我自己删的，这里也去掉</button></section>`}
${formatBox(C)}
${asked.length > 0 && clashBox(C, asked)}
${changed.length > 0 && html`${sec('改了的', '云端改了数字，这里跟着改')}${changed.slice().sort(by((x) => x.e.r)).slice(0, ROWS).map(({ e, from }) => line(e.r, diff(from, e.r), recText(C, from)[0] !== recText(C, e.r)[0] && html`<small>原来是 ${recText(C, from)[0]}</small>`))}${more(changed)}`}
${removed.length > 0 && html`${sec('删了的', '云端已经没有了')}${removed.slice().sort(by((x) => x)).slice(0, ROWS).map((r) => line(r, recText(C, r)[1]))}${more(removed)}`}
${sets > 0 && html`${sec('补上的', '速度、坡度、间歇')}${rowGroups(C, paced.map((r) => ({ r })).sort(by((e) => e.r))).slice(0, ROWS).map((g) => line(g[0].r, `${recText(C, g[0].r)[1]}${g.length > 1 ? ` × ${g.length} 组` : ''}`, html`<small>${paceText(g[0].r)}</small>`))}`}
${added.length > 0 && html`<div id="imp-rows">${sec('新增的', '点 ✓ 去掉，以后也不再记')}${rows(added, true)}${more(added)}</div>`}
${old.length > 0 && html`<details class="manage"><summary>${old.length} 处对不上，按你上次选的处理</summary>${clashBox(C, old)}</details>`}
${mine.length > 0 && html`<details class="manage"><summary>${mine.length} 条你改过或去掉了，没跟云端</summary><p class="pad dim">点一条，重新按云端的记。</p>${rows(mine, false)}</details>`}
${bad.length > 0 && html`<details class="manage"><summary>${bad.reduce((n, s) => n + (s.error ? 1 : lostRows(s).length + (s.miss?.length || 0) + (s.asks?.length || 0)), 0)} 处没读到，看看是哪几行</summary>
${bad.map((s) => html`<div class="pad imp-miss"><span>${s.name}</span>${s.error && html`<small>${s.error}</small>`}${lostRows(s).slice(0, 40).map(([n, l]) => html`<small>第 ${n} 行：${l.slice(0, 80)}</small>`)}${(s.miss || []).slice(0, 40).map((x) => html`<small>${x.text}：${x.why}</small>`)}${(s.asks || []).map((x) => html`<small>${x.name}：估不出热量，在云端写上就能读</small>`)}</div>`)}</details>`}
<div class="imp-actions"><button type="button" class="btn line" data-act="imp-undo">撤回</button><button type="button" class="btn red" data-act="imp-done">好了，去看盘</button></div>`;
}

function importPreview(C, plan) {
  const u = C.ui.imp, { sources } = u, { entries, recs, counts, clashes, clash, skipped, overlap, outside } = plan;
  const sorted = entries.slice().sort((a, b) => b.r.d.localeCompare(a.r.d) || (a.r.t || '').localeCompare(b.r.t || ''));
  const size = 8, rows = rowGroups(C, sorted), pages = Math.ceil(rows.length / size), page = Math.min(u.page, Math.max(0, pages - 1));
  const total = sources.reduce((n, s) => n + s.recs.length, 0), excluded = total - recs.length - outside - skipped - overlap - clash - plan.invalid;
  return html`${bookedTop(C, plan, `共读到 ${total} 条`)}<section class="pad stack">
${seg('span', [['90', '近 90 天'], ['365', '近 1 年'], ['all', '全部'], ['custom', '自选日期']], u.span)}
${u.span === 'custom' && html`<div class="imp-range"><label>开始日期<input type="date" data-range="from" min="1990-01-01" max="${C.today}" value="${u.from}"></label>
<label>结束日期<input type="date" data-range="to" min="1990-01-01" max="${C.today}" value="${u.to}"></label></div>`}
${Object.keys(counts).length ? html`<div class="imp-kinds" aria-label="选择要导入的类型">${Object.entries(RECORD_LABEL).filter(([k]) => counts[k]).map(([k, name]) => html`<button type="button" aria-pressed="${!u.omit.includes(k)}" data-act="imp-kind" data-v="${k}">${name} ${counts[k]}</button>`)}</div>`
  : total > 0 && html`<p class="yl">${u.span === 'custom' && u.from > u.to ? '开始日期不能晚于结束日期。' : '范围内没有记录。可以选「全部」，未来日期不会入账。'}</p>`}
${(skipped + overlap + clash + outside + excluded > 0) && html`<p class="dim">${[[skipped, '已记'], [overlap, '重叠'], [clash, '对不上，没记'], [outside, '范围外'], [excluded, '未选']].filter(([n]) => n).map(([n, title]) => `${title} ${n} 条`).join(' · ')}</p>`}
${renewed(plan)}${notesRead(C)}
${(overlap + skipped > 0) && html`<p class="dim">保留本机已有记录。同日体重、睡眠只记一次，餐次和全天合计、力量组和整节力量训练不重复入账。</p>`}
</section>
${formatBox(C)}
${askRows(C)}${clashes.length > 0 && clashBox(C, clashes)}
${sec(`数据来源 · ${sources.length} 份`, html`<button class="lnk" type="button" data-act="pick" data-v="add">＋ 再选文件</button>`)}
<input type="file" id="imp-add" multiple hidden accept=".md,.markdown,.txt,.csv,.tsv,.xlsx,.json,.zip,.xml" aria-label="继续添加苹果健康或自定义文件">
${sources.map((s, i) => html`<div class="pad imp-source">
<div><span>${s.name}</span>${s.table && html`<button type="button" class="lnk" data-act="imp-map" data-v="${i}">调整列名</button>`}
${sources.length > 1 && html`<button class="lnk dim" type="button" data-act="imp-remove" data-v="${i}" aria-label="从预览移除第 ${i + 1} 份文件">移除</button>`}</div>
${s.kind && html`<p class="dim">${s.topic || SOURCE_LABEL[s.kind]} · ${s.recs.length} 条</p>`}
${s.error && html`<p class="yl">${s.error}</p>`}
${s.invalid > 0 && html`<p class="yl">跳过 ${s.invalid} 条异常数据。</p>`}
${s.inBed > 0 && html`<p class="dim">其中 ${s.inBed} 晚只有卧床记录，时长按卧床时间估算。</p>`}
${lostRows(s).length > 0 && html`<details><summary class="yl">${lostRows(s).length} 行没记上，点开看是哪几行</summary>${lostRows(s).slice(0, 40).map(([n, l]) => html`<p class="dim">第 ${n} 行${l && `：${l.slice(0, 80)}`}</p>`)}${lostRows(s).length > 40 && html`<p class="dim">还有 ${lostRows(s).length - 40} 行。</p>`}</details>`}
</div>`)}
${sorted.length > 0 && html`<div id="imp-rows">
${sec('记录明细', '点一行可取消或重新选中')}
${sources.some((s) => s.kind !== 'apple') && html`<p class="pad dim">缺少时刻的记录用默认时间排序。睡眠按起床日记，凌晨 4 点前的饮食和运动算前一天。</p>`}
${rows.slice(page * size, (page + 1) * size).map((g) => importRow(C, g))}
${pager('imp-page', page, pages)}</div>`}
${missRows(C)}${bookedEnd(C, recs.length, 'imp-no', '取消')}`;
}

export function importer(C, plan) {
  const u = C.ui.imp;
  const title = u.cloud ? '云端更新' : u.mapping ? '匹配表格列' : plan ? (u.batch ? '记好了' : '看看对不对') : u.paste ? '丢进来就记' : '导入和恢复';
  const body = u.busy ? html`<div class="empty" role="status"><p>${u.busy}</p><div class="prog"><i id="ip" style="width:0%"></i></div></div>`
    : u.mapping ? columnForm(C) : plan ? (u.cloud ? cloudPreview : u.sources.every((s) => s.chat) ? notePreview : importPreview)(C, plan) : u.paste ? pasteForm(C) : importHome(C);
  return html`${head(title, u.paste && !plan && !u.busy && !u.mapping ? dayBar(C) : u.cloud ? '只读，不改云端' : '仅在本机处理', !C.s.profile ? ['/open', '开户'] : u.cloud ? ['/', '大盘'] : u.paste ? ['/trade', '交易'] : ['/me', '我的'])}
<main class="form imports">${C.demo && html`<p class="pad yl">演示账户 · 仅供试用，退出后不保留。</p>`}${importAlert(u.err)}${body}</main>`;
}

// ---------- 云端文档设置 ----------
const shot = (rows) => html`<div class="shot">${rows.map(([a, b, on]) => html`<div class="${on ? 'on' : ''}"><span>${a}</span><b>${b}</b></div>`)}</div>`;
const stepBox = (n, title, body) => html`<li><h3><i>${n}</i>${title}</h3>${body}</li>`;
export function cloud(C) {
  const c = C.s.settings.cloud, u = C.ui.cloud, ids = folderIds(u.folders);
  const form = html`<label>网址，以 /exec 结尾<input name="url" value="${u.url}" data-in="cloud-url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" autocapitalize="off" spellcheck="false" required></label><button class="btn red xl"${u.busy && raw(' disabled')}>${u.busy ? '正在试读' : '接上，试读一次'}</button>${u.err && html`<p class="yl" role="alert">${u.err}</p>`}`;
  return html`${head('云端文档', c.url ? '已接上' : '可选', ['/me', '我的'])}<main class="form cloud">
${c.url && html`<section class="pad stack"><p>${c.at ? `上次更新 ${when(c.at)}` : '接上了，还没读过'}</p><button type="button" class="btn red xl" data-act="cloud-go"${C.ui.cloudBusy && raw(' disabled')}>${C.ui.cloudBusy ? '正在读云端' : '更新'}</button>
<p class="dim">以云端为准：云端改了、删了的，这里跟着改、跟着删，更新完会列出来，能整批撤回。手动记的和手动改过的不动，对不上才问你。</p><p class="dim">只有点“更新”才联网。连谷歌要开代理，连不上不影响已有的记录。</p>
<button type="button" class="btn line" data-act="cloud-off">断开，记录留着</button></section>`}
${!c.url && html`<section class="pad stack"><p>月记放在谷歌云盘，改完点一下“更新”，这里就跟着变。</p><p class="dim">要在电脑上设一次，大约五分钟。用你自己的谷歌账号，月记直接从你的云盘读到这台设备，不经过别人。手机连谷歌要开代理。</p></section>`}
${sec('记录模板', '可选')}<section class="pad stack"><p class="dim">让 AI 帮你记月记的，把模板发给它，每次照同一个格式写。照模板写的，点“更新”时会检查格式，写偏的行列出来。没用模板的照旧读。</p><button type="button" class="btn line" data-act="tpl-copy">复制记录模板</button><details class="tpl"><summary class="dim">看看模板写了什么</summary><pre class="codebox">${TEMPLATE_TEXT}</pre></details></section>
<${raw(c.url ? 'details class="manage"' : 'div')}>${c.url && html`<summary>换文件夹，或者重新设一遍</summary>`}<ol class="steps">
${stepBox(1, '复制文件夹的链接', html`<p class="dim">在谷歌云盘里右键放月记的文件夹，选“分享”里的“复制链接”，贴到下面。可以贴几个，一行一个。不用改分享权限。</p>
<textarea class="codebox" rows="3" data-in="cloud-folders" aria-label="文件夹链接" placeholder="https://drive.google.com/drive/folders/…" autocomplete="off" spellcheck="false">${u.folders}</textarea>
<label class="tick"><input type="checkbox" data-in="cloud-docs"${u.docs && raw(' checked')}> 里面有谷歌文档，不只是 .md 文件</label>`)}
${stepBox(2, '复制脚本', html`<div id="cloud-script">${cloudScript(C)}</div>`)}
${stepBox(3, '新建一个脚本，整段粘贴', html`<p class="dim">打开 <a class="lnk" href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer">script.google.com</a>，用放月记的那个谷歌账号登录。把里面原有的几行全删掉，粘贴，点保存。</p>`)}
${stepBox(4, '部署', html`<p class="dim">点右上角“部署”，选“新建部署”，点“选择类型”旁边的齿轮，按下面这样选，再点“部署”。</p>${shot([['选择类型', 'Web 应用'], ['执行身份', '我'], ['有访问权限的人员', '任何人', 1]])}<p class="dim">一定要选“任何人”，不能选“拥有 Google 账号的任何用户”，不然读不到。</p>`)}
${stepBox(5, '授权', html`<p class="dim">点“授予访问权限”，选你的账号。接着会弹出“Google 尚未验证此应用”。因为脚本是你自己刚建的，这是正常的。</p>${shot([['先点', '高级'], ['再点', '转至（你的脚本名）'], ['最后点', '允许', 1]])}<p class="dim">谷歌会说它能查看你云盘里的所有文件，权限只能这么给。脚本实际只读第 1 步那几个文件夹，代码就那么几行，可以自己看。</p>`)}
${stepBox(6, '把网址贴回来', html`<p class="dim">部署完会给一个“Web 应用”网址，复制过来。</p><form class="stack" data-form="cloud">${form}</form><p class="dim">拿到这个网址的人就能看到你的月记，当密码保管，别截图发出去。它只存在这台设备上，不进备份文件。不想用了，在脚本的“管理部署”里归档，网址就作废。</p>`)}
</ol></${raw(c.url ? 'details' : 'div')}></main>`;
}
export function cloudScript(C) {
  const u = C.ui.cloud, ids = folderIds(u.folders);
  return html`<p class="${ids.length || !u.folders.trim() ? 'dim' : 'yl'}">${ids.length ? `认出 ${ids.length} 个文件夹，脚本已经填好。` : u.folders.trim() ? '没认出文件夹链接。要的是文件夹的，不是某一份文件的。' : '先贴上文件夹的链接，脚本会自动填好。'}</p>
<button type="button" class="btn line" data-act="cloud-copy"${!ids.length && raw(' disabled')}>复制脚本</button>${ids.length > 0 && html`<details><summary class="dim">看看脚本写了什么</summary><pre class="codebox">${scriptFor(ids, u.docs)}</pre></details>`}`;
}

// ---------- 拍照识别设置 ----------
export function ai(C, KINDS) {
  const a = C.ui.ai, k = KINDS[a.kind] || KINDS.custom;
  return html`${head('拍照识别', '可选', ['/me', '我的'])}<main class="form"><form data-form="ai" class="pad stack">
<label>用哪家<select name="kind" data-in="ai-kind">${Object.entries(KINDS).map(([id, x]) => html`<option value="${id}"${id === a.kind && raw(' selected')}>${x.name}</option>`)}</select></label>
<label>接口地址<input name="base" value="${a.base}" placeholder="https://…/v1" autocomplete="off" autocapitalize="off" spellcheck="false"${k.base && raw(' readonly')}></label>
<label>模型名，要能看图<input name="model" value="${a.model}" placeholder="${k.hint}" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>
<label>API 密钥<input name="key" type="password" value="${a.key}" autocomplete="off" required></label>
<p class="dim">照片会直接从你的手机发给你选的这家服务商，按它的价格收费。密钥只存在这台设备上，不会进备份文件，也不会发给别人。</p>
<button class="btn red xl">保存</button>${C.s.settings.ai.key && html`<button type="button" class="btn line" data-act="ai-off">关掉，删除密钥</button>`}</form></main>`;
}
export { FOODS, catOf };
