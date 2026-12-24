import { html, raw, f1, md, sg } from './ui.js';
import { ma, burnOf } from './engine.js';
const W = 366, n1 = (v) => +v.toFixed(1);
const width = (s, size = 12) => [...s].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? size : size * 0.56), 0);

// 通用 K 线：红色空心涨，绿色实心跌
export function kchart(bars, { h = 252, top = 28, bottom = 24, min = 20, mas = false, target, targetText, notes = [], label = '', act = '', digits = 1, hide = false } = {}) {
  const n = bars.length, step = W / Math.max(n, min), bw = Math.max(3, Math.min(18, Math.floor(step * 0.7))), H = h - bottom;
  let hi = Math.max(...bars.map((b) => b.h)), lo = Math.min(...bars.map((b) => b.l));
  if (target != null) { hi = Math.max(hi, target); lo = Math.min(lo, target); }
  const pad = Math.max((hi - lo) * 0.06, digits ? 0.2 : 1); hi += pad; lo -= pad;
  const y = (v) => n1(top + (hi - v) / (hi - lo) * (H - top)), xOf = (i) => n1(i * step + (step - bw) / 2);
  const p = { up: '', upWick: '', dn: '', dnWick: '' };
  bars.forEach((b, i) => {
    const x = xOf(i), m = n1(x + bw / 2), k = b.c >= b.o ? 'up' : 'dn', t = y(Math.max(b.o, b.c)), u = Math.max(y(Math.min(b.o, b.c)), t + 1);
    p[k] += `M${x} ${t}h${bw}V${n1(u)}h-${bw}Z`;
    p[k + 'Wick'] += `M${m} ${y(b.h)}V${t}M${m} ${n1(u)}V${y(b.l)}`;
  });
  const line = (k) => { let d = ''; bars.forEach((_, i) => { const v = ma(bars, k, i); if (v != null && v <= hi && v >= lo) d += `${d ? 'L' : 'M'}${n1(xOf(i) + bw / 2)} ${y(v)}`; }); return d; };
  const mid = n > 8 ? bars[Math.floor((n - 1) / 2)] : null;
  return html`<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="${label}" data-chart="${act}" data-n="${n}" data-step="${step}">
<path d="M0 ${top}H${W}M0 ${n1((top + H) / 2)}H${W}M0 ${H}H${W}" class="grid"/>
<path d="${p.upWick}" class="ku"/><path d="${p.up}" class="ku kub"/><path d="${p.dnWick}" class="kd"/><path d="${p.dn}" class="kdb"/>
${mas && raw(`<path d="${line(5)}" class="ma5"/><path d="${line(10)}" class="ma10"/>`)}
${target != null && html`<path d="M0 ${y(target)}H${W}" class="target"/><text x="0" y="${y(target) - 6}" class="yl">${targetText}</text>`}
${notes.map((q) => { const i = q.i, w = width(q.text) / 2, x = Math.max(w, Math.min(W - w, xOf(i) + bw / 2)); return html`<text x="${n1(x)}" y="${q.above ? y(bars[i].h) - 8 : Math.min(H - 4, y(bars[i].l) + 18)}" text-anchor="middle" class="${q.cls || 'yl'}">${q.text}</text>`; })}
<g class="ax">${!hide && html`<text x="${W}" y="${top - 5}" text-anchor="end">${hi.toFixed(digits)}</text>${!(target != null && H - y(target) < 22) && html`<text x="${W}" y="${H - 5}" text-anchor="end">${lo.toFixed(digits)}</text>`}`}
<text x="0" y="${h - 8}">${md(bars[0].d)}</text>${mid && html`<text x="${n1(xOf(bars.indexOf(mid)) + bw / 2)}" y="${h - 8}" text-anchor="middle">${md(mid.d)}</text>`}${n > 1 && html`<text x="${n >= min ? W : n1(xOf(n - 1) + bw)}" y="${h - 8}" text-anchor="end">${md(bars[n - 1].end || bars[n - 1].d)}</text>`}</g>
<path class="cross" d=""/></svg>`;
}

export function groupMoves(day) { // 一段连续训练里，同一个动作的几组并成一笔，超级组交替着做也不会拆散
  const out = [], key = (e) => (e.part === 'train' && e.rec ? (e.rec.k === 'set' ? e.rec.lift : e.rec.id) : null);
  for (const e of day.path) {
    let same = null;
    if (key(e)) for (let i = out.length - 1; i >= 0 && key(out[i]); i--) if (key(out[i]) === key(e)) same = out[i];
    if (same) { same.pts += e.pts; same.v = e.v; same.h2 = e.h; same.recs.push(e.rec); if (e.label === 'pr') same.label = 'pr'; } else out.push({ ...e, h2: e.h, recs: e.rec ? [e.rec] : [] });
  }
  return out;
}

export function intraday(day, names) {
  const top = 18, base = 190, x0 = Math.min(7, Math.floor(day.path[0]?.h ?? 7)), x1 = Math.max(22, Math.ceil(day.path.at(-1)?.h ?? 22));
  const vals = [day.prev, day.o, ...day.path.map((p) => p.v)];
  let hi = Math.max(...vals), lo = Math.min(...vals); const pad = Math.max((hi - lo) * 0.14, 0.8); hi += pad; lo -= pad;
  const x = (h) => n1((h - x0) / (x1 - x0) * W), y = (v) => n1(top + (hi - v) / (hi - lo) * (base - top)), yp = y(day.prev);
  let line = `M0 ${y(day.path[0]?.part === 'sleep' ? day.o : day.prev)}`;
  day.path.forEach((e, i) => { if (!(i === 0 && e.part === 'sleep')) line += `H${x(e.h)}V${y(e.v)}`; });
  const end = day.live != null ? x(Math.min(Math.max(day.live, day.path.at(-1)?.h ?? x0), x1)) : W;
  const vol = (list, k) => list.map((r) => `M${n1(Math.min(Math.max(0, x(r.h) - 4), W - 8))} 250v${-Math.max(3, Math.min(36, r.kcal / 700 * 34)).toFixed(1)}h8V250Z`).join('');
  // 标注：影响最大的几笔，放不下的就不放
  const boxes = [], tags = [];
  for (const g of groupMoves(day).filter((e) => Math.abs(e.pts) >= 0.25).sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts)).slice(0, 5)) {
    const t = `${names(g)} ${sg(g.pts)}`, w = width(t), up = g.pts > 0, cx = Math.max(w / 2, Math.min(W - w / 2, x((g.h + g.h2) / 2)));
    for (const dy of up ? [-8, -24, -40, 20, 36] : [18, 34, 50, -10, -26]) {
      const ty = y(g.v) + dy, b = [cx - w / 2 - 3, ty - 12, cx + w / 2 + 3, ty + 4];
      if (ty < 12 || ty > base - 3 || boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) || crosses(b)) continue;
      boxes.push(b); tags.push(html`<text x="${n1(cx)}" y="${n1(ty)}" text-anchor="middle" class="${up ? 'tu' : 'td'}">${t}</text>`); break;
    }
  }
  function crosses(b) { // 文字压在走势线上就换个位置
    let px = 0, pv = y(day.path[0]?.part === 'sleep' ? day.o : day.prev);
    for (const e of [...day.path, { h: x1, v: day.c }]) {
      const ex = x(e.h), ev = y(e.v);
      if (pv > b[1] && pv < b[3] && b[0] < ex && b[2] > px) return true;
      if (ex > b[0] && ex < b[2] && Math.max(pv, ev) > b[1] && Math.min(pv, ev) < b[3]) return true;
      px = ex; pv = ev;
    }
    return false;
  }
  const ticks = [0, 1, 2, 3, 4].map((i) => x0 + (x1 - x0) * i / 4), clock = (h) => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  return html`<svg class="chart" viewBox="0 0 ${W} 252" role="img" aria-label="当天指数走势，从 ${f1(day.prev)} 到 ${f1(day.c)}" data-chart="day" data-x0="${x0}" data-x1="${x1}">
<path d="M0 ${top}H${W}M0 ${(top + base) / 2}H${W}M0 ${base}H${W}M91.5 ${top}V${base}M183 ${top}V${base}M274.5 ${top}V${base}" class="grid"/>
<path d="${line}H${end}V${yp}H0Z" fill="${day.c >= day.prev ? '#FF4A4A' : '#1FD07A'}" fill-opacity=".13"/>
<path d="M0 ${yp}H${W}" class="prev"/><path d="${line}H${end}" class="line"/>
<path d="${vol(day.path.filter((e) => e.rec?.k === 'food').map((e) => ({ h: e.h, kcal: e.rec.kcal })))}" fill="#FF4A4A"/>
<path d="${vol(groupMoves(day).filter((e) => e.part === 'train' && e.rec).map((e) => ({ h: e.h, kcal: e.recs.reduce((a, r) => a + burnOf(r, day.body), 0) })))}" fill="#1FD07A"/>
${tags}<g class="ax">${ticks.map((h, i) => html`<text x="${n1(x(h))}" y="${base + 15}" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${clock(h)}</text>`)}</g>
<path class="cross" d=""/></svg>`;
}

// 近 14 天热量缺口
export function gapChart(days, band, { live = false } = {}) {
  const n = days.length, top = 18, base = 103, v = days.map((d) => d.gap ?? 0), hi = Math.max(band[1] + 150, ...v), lo = Math.min(0, band[0], ...v), y = (k) => n1(top + (hi - k) / (hi - lo) * (base - top)), step = W / 14;
  // 比合理区间还低就是吃多了；但只要没超额度（额度被熔断线垫高、到了目标体重），不算超
  const kind = (d) => (d.fused || d.ask ? 'g-stop' : d.gap >= band[0] && d.gap <= band[1] ? 'g-ok' : d.gap < band[0] ? (d.left < 0 ? 'g-over' : 'g-ok') : 'g-low');
  const tag = new Set([n - 1, v.indexOf(Math.max(...v)), v.indexOf(Math.min(...v))]);
  return html`<svg class="chart" viewBox="0 0 ${W} 132" role="img" aria-label="近 ${n} 天热量缺口" data-chart="gap" data-n="${n}" data-step="${step}">
<path d="M0 ${y(band[1])}H${W}V${y(band[0])}H0Z" fill="#2E1011"/><path d="M0 ${y(0)}H${W}" stroke="#6B2A2A"/>
${days.map((d, i) => d.gap != null && html`<path d="M${n1(i * step + 5)} ${y(0)}V${y(d.gap)}h16V${y(0)}Z" class="${live && i === n - 1 ? 'g-live' : kind(d)}"/>`)}
${days.map((d, i) => d.gap != null && tag.has(i) && html`<text x="${n1(Math.max(14, Math.min(W - 14, i * step + 13)))}" y="${d.gap >= 0 ? y(d.gap) - 4 : y(d.gap) + 12}" text-anchor="middle" class="${kind(d) === 'g-stop' ? 'yl' : 'tx'}">${Math.round(d.gap)}</text>`)}
<g class="ax"><text x="0" y="130">${md(days[0].d)}</text><text x="${n1(n * step - 4)}" y="130" text-anchor="end">今天</text></g><path class="cross" d=""/></svg>`;
}

// 近 14 天蛋白质，黄线是目标
export function protChart(days, { live = false } = {}) {
  const n = days.length, top = 18, base = 103, goal = days[n - 1].protGoal, v = days.map((d) => d.prot ?? 0), hi = Math.max(goal * 1.15, ...v), y = (g) => n1(base - g / hi * (base - top)), step = W / 14, max = v.indexOf(Math.max(...v));
  return html`<svg class="chart" viewBox="0 0 ${W} 132" role="img" aria-label="近 ${n} 天蛋白质，目标 ${goal} 克" data-chart="prot" data-n="${n}" data-step="${step}">
${days.map((d, i) => d.prot > 0 && html`<path d="M${n1(i * step + 5)} ${base}V${y(d.prot)}h16V${base}Z" class="${live && i === n - 1 ? 'g-live' : d.prot >= d.protGoal ? 'g-ok' : 'g-low'}"/>`)}
<path d="M0 ${y(goal)}H${W}" class="target"/><path d="M0 ${base}H${W}" stroke="#4A1818"/>
${days.map((d, i) => { if (!(d.prot > 0) || i !== max && i !== n - 1) return ''; const ty = y(d.prot) - 4, l = y(goal); return html`<text x="${n1(Math.max(14, Math.min(W - 14, i * step + 13)))}" y="${n1(ty > l - 3 && ty - 10 < l + 3 ? l - 4 : ty)}" text-anchor="middle" class="tx">${d.prot}</text>`; })}
<g class="ax"><text x="0" y="130">${md(days[0].d)}</text><text x="${n1(n * step - 4)}" y="130" text-anchor="end">今天</text></g><path class="cross" d=""/></svg>`;
}

export function nightChart(list) {
  const base = 118, max = Math.max(9, ...list.map((x) => x.h || 0)), y = (h) => n1(base - h / max * 96), step = W / 7;
  return html`<svg class="chart" viewBox="0 0 ${W} 140" role="img" aria-label="近 7 晚睡眠时长">
${list.map((x, i) => x.h && html`<path d="M${n1(i * step + 13)} ${base}V${y(x.h)}h26V${base}Z" class="${x.h >= 7 ? 'g-ok' : x.h < 6 ? 'g-over' : 'g-low'}"/>`)}
<path d="M0 ${y(7)}H${W}" class="target"/>
${list.map((x, i) => { // 数字和 7 小时线撞上时抬到线上面；6 小时 59 分写 6.9，不进位成 7.0
    const ty = x.h ? y(x.h) - 4 : base - 4, l = y(7); return html`<text x="${n1(i * step + 26)}" y="${n1(ty > l - 3 && ty - 10 < l + 3 ? l - 4 : ty)}" text-anchor="middle" class="tx">${x.h ? (Math.floor(x.h * 10 + 1e-6) / 10).toFixed(1) : '没记'}</text><text x="${n1(i * step + 26)}" y="134" text-anchor="middle" class="axt">${md(x.d)}</text>`;
  })}
<path d="M0 ${base}H${W}" stroke="#4A1818"/></svg>`;
}
