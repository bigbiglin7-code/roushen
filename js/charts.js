import { html, raw, f1, md, sg } from './ui.js';
import { ma, burnOf } from './engine.js';
const W = 366, n1 = (v) => +v.toFixed(1);
const width = (s, size = 12) => [...s].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? size : size * 0.56), 0);

// 右边留一条给价格刻度，图画在左边 PW 宽里。有副图的都用同一套高度，切换时下面不跳
const AX = 40, PW = W - AX, TOP = 14, MAIN = 186, SUB = [222, 278], FULL = 280;
const poly = (vals, x, y) => { let d = ''; vals.forEach((v, i) => { if (v != null) d += `${d ? 'L' : 'M'}${n1(x(i))} ${n1(y(v))}`; }); return d; };
// 右边带底色的价格牌
const tagAt = (y, text, cls) => html`<path d="M${PW + 1} ${n1(y - 7.5)}h${AX - 1}v15h-${AX - 1}Z" class="${cls}"/><text x="${W - 3}" y="${n1(y + 4)}" text-anchor="end" class="tagt">${text}</text>`;
// 十字光标：横竖两条线，右边标价格，底下标日期
export function crossMark({ x, y, price, date, top, main, bottom }) {
  const w = date ? width(date, 11) + 8 : 0, cx = Math.max(w / 2, Math.min(PW - w / 2, x));
  return html`<path d="M${n1(x)} ${top}V${bottom}${y == null ? '' : `M0 ${n1(y)}H${PW}`}" class="cross"/>${price != null && y != null && tagAt(y, price, 'tagx')}${date && html`<path d="M${n1(cx - w / 2)} ${main + 3}h${n1(w)}v15h-${n1(w)}Z" class="tagx"/><text x="${n1(cx)}" y="${main + 14}" text-anchor="middle" class="tagt">${date}</text>`}`;
}

// 副图：成交量是柱子，指标是线，MACD 两样都有。zero 是柱子的底
function subPane(sub, { x, bw, bars, hide }) {
  const [s0, s1] = SUB, all = [...(sub.lines || []).flatMap((l) => l.v), ...(sub.bars || [])].filter((v) => v != null);
  let hi = Math.max(...all, sub.zero ? 0 : -Infinity), lo = sub.vol ? 0 : Math.min(...all, sub.zero ? 0 : Infinity);
  if (!(hi > lo)) hi = lo + 1;
  const y = (v) => s1 - (v - lo) / (hi - lo) * (s1 - s0), p = { up: '', dn: '' };
  sub.bars?.forEach((v, i) => { if (!v) return; const l = n1(x(i) - bw / 2), y0 = n1(y(0)), y1 = n1(y(v)); p[(sub.vol ? bars[i].c >= bars[i].o : v > 0) ? 'up' : 'dn'] += `M${l} ${y0}V${Math.abs(y1 - y0) < 1 ? y0 - 1 : y1}h${bw}V${y0}Z`; });
  return html`<path d="M0 ${s0}H${PW}M0 ${s1}H${PW}${sub.zero ? `M0 ${n1(y(0))}H${PW}` : ''}" class="grid"/><path d="${p.up}" class="${sub.vol ? 'ku kub' : 'vu'}"/><path d="${p.dn}" class="kdb"/>
${(sub.lines || []).map((l) => html`<path d="${poly(l.v, x, y)}" class="${l.cls}"/>`)}
<text x="0" y="${s0 - 6}" class="axt subname">${sub.name}</text>${!hide && html`<text x="${W - 3}" y="${s0 + 9}" text-anchor="end" class="axt">${sub.fmt ? sub.fmt(hi) : hi.toFixed(1)}</text>${lo < 0 && html`<text x="${W - 3}" y="${s1}" text-anchor="end" class="axt">${lo.toFixed(1)}</text>`}`}`;
}

// 通用 K 线：红色空心涨，绿色实心跌
export function kchart(bars, { h = 252, min = 20, lines = [], target, targetText, notes = [], label = '', act = '', digits = 1, hide = false, sub = null, last = null, tick = (b) => md(b.d) } = {}) {
  const n = bars.length, step = PW / Math.max(n, min), bw = Math.max(2, Math.min(16, Math.round(step * 0.68))), H = sub ? MAIN : h - 24, all = sub ? FULL : h;
  let hi = Math.max(...bars.map((b) => b.h)), lo = Math.min(...bars.map((b) => b.l));
  const top3 = bars.findIndex((b) => b.h === hi), low3 = bars.findIndex((b) => b.l === lo), peak = hi, floor = lo;
  if (target != null) { hi = Math.max(hi, target); lo = Math.min(lo, target); }
  for (const l of lines) for (const v of l.v) if (v != null) { hi = Math.max(hi, v); lo = Math.min(lo, v); }
  const pad = Math.max((hi - lo) * 0.07, digits ? 0.2 : 1); hi += pad; lo -= pad;
  const y = (v) => n1(TOP + (hi - v) / (hi - lo) * (H - TOP)), x = (i) => i * step + step / 2;
  const p = { up: '', upWick: '', dn: '', dnWick: '' };
  bars.forEach((b, i) => {
    const m = n1(x(i)), l = n1(m - bw / 2), k = b.c >= b.o ? 'up' : 'dn', t = y(Math.max(b.o, b.c)), u = Math.max(y(Math.min(b.o, b.c)), t + 1);
    p[k] += `M${l} ${t}h${bw}V${n1(u)}h-${bw}Z`;
    p[k + 'Wick'] += `M${m} ${y(b.h)}V${t}M${m} ${n1(u)}V${y(b.l)}`;
  });
  const rows = [0, 1, 2, 3, 4].map((i) => ({ v: hi - (hi - lo) * i / 4, y: n1(TOP + (H - TOP) * i / 4) })), price = last && last.v <= hi && last.v >= lo ? last : null;
  // 最高、最低那根旁边写价格，小横线指过去；撞上已有的说明就不写
  const mark = (i, v, up) => { const left = x(i) > PW / 2, s = left ? -1 : 1, mx = x(i); return html`<path d="M${n1(mx)} ${y(v)}h${s * 12}" class="lead"/><text x="${n1(mx + s * 14)}" y="${n1(y(v) + (up ? 3 : 5))}" text-anchor="${left ? 'end' : 'start'}" class="halo tx">${v.toFixed(digits)}</text>`; };
  const same = (v) => price && v.toFixed(digits) === price.v.toFixed(digits); // 右边价格牌已经写着的，不再写一遍
  const ticks = n < 9 ? [0, n - 1] : [0, Math.floor((n - 1) / 2), n - 1], seen = [...new Set(ticks)];
  return html`<svg class="chart" viewBox="0 0 ${W} ${all}" role="img" aria-label="${label}" data-chart="${act}" data-n="${n}" data-step="${step}" data-top="${TOP}" data-main="${H}" data-bottom="${sub ? SUB[1] : H}"${!hide && raw(` data-hi="${hi}" data-lo="${lo}" data-digits="${digits}"`)}>
<path d="${rows.map((r) => `M0 ${r.y}H${PW}`).join('')}" class="grid"/><path d="M${PW} ${TOP}V${sub ? SUB[1] : H}" class="grid"/>
${lines.map((l) => html`<path d="${poly(l.v, x, y)}" class="${l.cls}"/>`)}
<path d="${p.upWick}" class="ku"/><path d="${p.up}" class="ku kub"/><path d="${p.dnWick}" class="kd"/><path d="${p.dn}" class="kdb"/>
${!hide && n > 2 && html`${!same(peak) && mark(top3, peak, true)}${low3 !== top3 && !same(floor) && !notes.some((q) => q.i === low3 && !q.above) && mark(low3, floor, false)}`}
${target != null && html`<path d="M0 ${y(target)}H${PW}" class="target"/><text x="0" y="${y(target) - 6}" class="yl halo">${targetText}</text>`}
${notes.map((q) => { const w = width(q.text) / 2, tx = Math.max(w, Math.min(PW - w, x(q.i))); return html`<text x="${n1(tx)}" y="${q.above ? y(bars[q.i].h) - 8 : Math.min(H - 4, y(bars[q.i].l) + 18)}" text-anchor="middle" class="halo ${q.cls || 'yl'}">${q.text}</text>`; })}
${price && !hide && html`<path d="M0 ${y(price.v)}H${PW}" class="${price.up ? 'pu' : 'pd'}"/>`}
<g class="ax">${!hide && rows.map((r, i) => (price && Math.abs(r.y - y(price.v)) < 12 ? '' : html`<text x="${W - 3}" y="${i === 0 ? r.y + 8 : i === 4 ? r.y : r.y + 4}" text-anchor="end">${r.v.toFixed(digits)}</text>`))}
${seen.map((i) => html`<text x="${n1(i === 0 ? 0 : i === n - 1 && n >= min ? PW : x(i))}" y="${H + 14}" text-anchor="${i === 0 ? 'start' : i === n - 1 && n >= min ? 'end' : 'middle'}">${i === n - 1 && bars[i].end && n > 1 ? tick({ ...bars[i], d: bars[i].end }) : tick(bars[i])}</text>`)}</g>
${price && !hide && tagAt(y(price.v), price.v.toFixed(digits), price.up ? 'tagu' : 'tagd')}
${sub && subPane(sub, { x, bw, bars, hide })}<g class="cr"></g></svg>`;
}

// 自选里的小走势线
export function spark(vals) {
  if (vals.length < 2) return html`<span class="spark"></span>`;
  const hi = Math.max(...vals), lo = Math.min(...vals), d = poly(vals, (i) => 1 + i / (vals.length - 1) * 56, (v) => (hi > lo ? 22 - (v - lo) / (hi - lo) * 20 : 12)), diff = vals.at(-1) - vals[0];
  return html`<svg class="spark ${Math.abs(diff) < 0.005 ? '' : diff > 0 ? 'up' : 'dn'}" viewBox="0 0 58 24" aria-hidden="true"><path d="${d}L57 24L1 24Z"/><path d="${d}"/></svg>`;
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

// 分时：昨收放正中间，上下对称，左边写点数、右边写百分比。黄线是均价，按时间平均
export function intraday(day, names) {
  const x0 = Math.min(7, Math.floor(day.path[0]?.h ?? 7)), x1 = Math.max(22, Math.ceil(day.path.at(-1)?.h ?? 22));
  const R = Math.max(0.8, ...[day.o, ...day.path.map((p) => p.v)].map((v) => Math.abs(v - day.prev))) * 1.28, hi = day.prev + R, lo = day.prev - R;
  const x = (h) => n1((h - x0) / (x1 - x0) * PW), y = (v) => n1(TOP + (hi - v) / (hi - lo) * (MAIN - TOP)), yp = y(day.prev);
  const slept = day.path[0]?.part === 'sleep', start = slept ? day.o : day.prev, up = day.c >= day.prev;
  let line = `M0 ${y(start)}`;
  day.path.forEach((e, i) => { if (!(i === 0 && slept)) line += `H${x(e.h)}V${y(e.v)}`; });
  const stop = day.live != null ? Math.min(Math.max(day.live, day.path.at(-1)?.h ?? x0), x1) : x1, end = x(stop);
  const avg = []; let sum = 0, at = x0, v = start, k = slept ? 1 : 0;
  for (let h = x0 + 0.25; h <= stop + 1e-6; h += 0.25) {
    while (k < day.path.length && day.path[k].h <= h) { sum += v * Math.max(0, day.path[k].h - at); at = Math.max(at, day.path[k].h); v = day.path[k].v; k++; }
    sum += v * (h - at); at = h; avg.push([h, sum / (h - x0)]);
  }
  const eat = day.path.filter((e) => e.rec?.k === 'food').map((e) => ({ h: e.h, kcal: e.rec.kcal })), did = groupMoves(day).filter((e) => e.part === 'train' && e.rec).map((e) => ({ h: e.h, kcal: e.recs.reduce((a, r) => a + burnOf(r, day.body), 0) }));
  const most = Math.max(1, ...eat.map((r) => r.kcal), ...did.map((r) => r.kcal)), [s0, s1] = SUB;
  const vol = (list) => list.map((r) => `M${n1(Math.min(Math.max(0, x(r.h) - 3), PW - 6))} ${s1}v${-Math.max(2, r.kcal / most * (s1 - s0 - 4)).toFixed(1)}h6V${s1}Z`).join('');
  // 标注：影响最大的几笔，放不下的就不放。先把左边三个价格的位置占住
  const boxes = [[0, TOP, 44, TOP + 13], [0, yp - 14, 44, yp + 1], [0, MAIN - 13, 44, MAIN]], tags = [];
  for (const g of groupMoves(day).filter((e) => Math.abs(e.pts) >= 0.25).sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts)).slice(0, 5)) {
    const t = `${names(g)} ${sg(g.pts)}`, w = width(t), good = g.pts > 0, cx = Math.max(w / 2, Math.min(PW - w / 2, x((g.h + g.h2) / 2)));
    for (const dy of good ? [-8, -24, -40, 20, 36] : [18, 34, 50, -10, -26]) {
      const ty = y(g.v) + dy, b = [cx - w / 2 - 3, ty - 12, cx + w / 2 + 3, ty + 4];
      if (ty < TOP + 11 || ty > MAIN - 3 || boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) || crosses(b)) continue;
      boxes.push(b); tags.push(html`<text x="${n1(cx)}" y="${n1(ty)}" text-anchor="middle" class="halo ${good ? 'tu' : 'td'}">${t}</text>`); break;
    }
  }
  function crosses(b) { // 文字压在走势线上就换个位置
    let px = 0, pv = y(start);
    for (const e of [...day.path, { h: x1, v: day.c }]) {
      const ex = x(e.h), ev = y(e.v);
      if (pv > b[1] && pv < b[3] && b[0] < ex && b[2] > px) return true;
      if (ex > b[0] && ex < b[2] && Math.max(pv, ev) > b[1] && Math.min(pv, ev) < b[3]) return true;
      px = ex; pv = ev;
    }
    return false;
  }
  const ticks = [0, 1, 2, 3, 4].map((i) => x0 + (x1 - x0) * i / 4), clock = (h) => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const pct = (v) => `${sg((v / day.prev - 1) * 100, 2)}%`, yc = y(day.c), side = [[hi, TOP + 9, 'tu'], [day.prev, yp + 4, ''], [lo, MAIN, 'td']];
  return html`<svg class="chart" viewBox="0 0 ${W} ${FULL}" role="img" aria-label="当天指数走势，从 ${f1(day.prev)} 到 ${f1(day.c)}" data-chart="day" data-x0="${x0}" data-x1="${x1}" data-top="${TOP}" data-main="${MAIN}" data-bottom="${s1}" data-hi="${hi}" data-lo="${lo}" data-digits="1">
<path d="${[0, 1, 2, 3, 4].map((i) => `M0 ${n1(TOP + (MAIN - TOP) * i / 4)}H${PW}`).join('')}${[1, 2, 3, 4].map((i) => `M${n1(PW * i / 4)} ${TOP}V${MAIN}M${n1(PW * i / 4)} ${s0}V${s1}`).join('')}M0 ${s0}H${PW}M0 ${s1}H${PW}" class="grid"/>
<path d="${line}H${end}V${yp}H0Z" class="${up ? 'fu' : 'fd'}"/>
<path d="M0 ${yp}H${PW}" class="prev"/><path d="${poly(avg.map((q) => q[1]), (i) => x(avg[i][0]), y)}" class="avg"/><path d="${line}H${end}" class="line"/><circle cx="${end}" cy="${yc}" r="2.5" class="${up ? 'vu' : 'kdb'}"/>
<path d="${vol(eat)}" class="vu"/><path d="${vol(did)}" class="kdb"/>
<g class="ax">${side.map(([v, ty, c], i) => html`<text x="0" y="${i === 1 ? yp - 4 : ty}" class="halo ${c}">${f1(v)}</text>${Math.abs(ty - 4 - yc) >= 12 && html`<text x="${W - 3}" y="${ty}" text-anchor="end" class="${c}">${pct(v)}</text>`}`)}
${ticks.map((h, i) => html`<text x="${n1(x(h))}" y="${MAIN + 14}" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${clock(h)}</text>`)}<text x="${W - 3}" y="${s0 + 9}" text-anchor="end">${eat.length + did.length ? Math.round(most) : ''}</text></g>
<text x="0" y="${s0 - 6}" class="axt">成交 千卡　<tspan class="tu">■</tspan> 吃 ${day.intake}　<tspan class="td">■</tspan> 练 ${day.burn}</text>
${tags}${tagAt(yc, pct(day.c), up ? 'tagu' : 'tagd')}<g class="cr"></g></svg>`;
}

// 五日：最近五天的分时接在一起，跟第一天的昨收比
export function fiveDay(days) {
  const n = days.length, step = PW / 5, base = days[0].prev, clampH = (h) => Math.max(0, Math.min(1, (h - 6) / 18)), x = (i, h) => i * step + clampH(h) * step;
  const R = Math.max(0.8, ...days.flatMap((d) => [d.o, d.h, d.l]).map((v) => Math.abs(v - base))) * 1.1, hi = base + R, lo = base - R, y = (v) => n1(TOP + (hi - v) / (hi - lo) * (MAIN - TOP));
  const end = days.at(-1).c, up = end >= base, yc = y(end), yp = y(base), [s0, s1] = SUB, pct = (v) => `${sg((v / base - 1) * 100, 2)}%`;
  let line = '', eat = '', did = ''; const most = Math.max(1, ...days.flatMap((d) => [d.intake, d.burn]));
  days.forEach((d, i) => {
    const slept = d.path[0]?.part === 'sleep'; line += `${line ? 'L' : 'M'}${n1(i * step)} ${y(slept ? d.o : d.prev)}`;
    d.path.forEach((e, k) => { if (!(k === 0 && slept)) line += `H${n1(x(i, e.h))}V${y(e.v)}`; }); line += `H${n1((i + 1) * step)}`;
    const bar = (v, dx) => (v > 0 ? `M${n1(i * step + step / 2 + dx)} ${s1}v${-Math.max(1, v / most * (s1 - s0 - 4)).toFixed(1)}h12V${s1}Z` : ''); eat += bar(d.intake, -14); did += bar(d.burn, 2);
  });
  const side = [[hi, TOP + 9, 'tu'], [base, yp + 4, ''], [lo, MAIN, 'td']];
  return html`<svg class="chart" viewBox="0 0 ${W} ${FULL}" role="img" aria-label="近 ${n} 天走势，从 ${f1(base)} 到 ${f1(end)}" data-chart="five" data-n="${n}" data-step="${step}" data-top="${TOP}" data-main="${MAIN}" data-bottom="${s1}" data-hi="${hi}" data-lo="${lo}" data-digits="1">
<path d="${[0, 1, 2, 3, 4].map((i) => `M0 ${n1(TOP + (MAIN - TOP) * i / 4)}H${PW}`).join('')}${[1, 2, 3, 4, 5].map((i) => `M${n1(step * i)} ${TOP}V${MAIN}M${n1(step * i)} ${s0}V${s1}`).join('')}M0 ${s0}H${PW}M0 ${s1}H${PW}" class="grid"/>
<path d="${line}V${yp}H0Z" class="${up ? 'fu' : 'fd'}"/><path d="M0 ${yp}H${PW}" class="prev"/><path d="${line}" class="line"/><circle cx="${n1(n * step)}" cy="${yc}" r="2.5" class="${up ? 'vu' : 'kdb'}"/>
<path d="${eat}" class="vu"/><path d="${did}" class="kdb"/>
<g class="ax">${side.map(([v, ty, c], i) => html`<text x="0" y="${i === 1 ? yp - 4 : ty}" class="halo ${c}">${f1(v)}</text>${Math.abs(ty - 4 - yc) >= 12 && html`<text x="${W - 3}" y="${ty}" text-anchor="end" class="${c}">${pct(v)}</text>`}`)}
${days.map((d, i) => html`<text x="${n1(i * step + step / 2)}" y="${MAIN + 14}" text-anchor="middle">${md(d.d)}</text>`)}<text x="${W - 3}" y="${s0 + 9}" text-anchor="end">${most > 1 ? Math.round(most) : ''}</text></g>
<text x="0" y="${s0 - 6}" class="axt">成交 千卡　<tspan class="tu">■</tspan> 吃　<tspan class="td">■</tspan> 练</text>${tagAt(yc, pct(end), up ? 'tagu' : 'tagd')}<g class="cr"></g></svg>`;
}

// 近 14 天热量缺口
export function gapChart(days, band, { live = false } = {}) {
  const n = days.length, top = 18, base = 103, v = days.map((d) => d.gap ?? 0), hi = Math.max(band[1] + 150, ...v), lo = Math.min(0, band[0], ...v), y = (k) => n1(top + (hi - k) / (hi - lo) * (base - top)), step = W / 14;
  // 比合理区间还低就是吃多了；但只要没超额度（额度被熔断线垫高、到了目标体重），不算超
  const kind = (d) => (d.fused || d.ask ? 'g-stop' : d.gap >= band[0] && d.gap <= band[1] ? 'g-ok' : d.gap < band[0] ? (d.left < 0 ? 'g-over' : 'g-ok') : 'g-low');
  const tag = new Set([n - 1, v.indexOf(Math.max(...v)), v.indexOf(Math.min(...v))]);
  return html`<svg class="chart" viewBox="0 0 ${W} 132" role="img" aria-label="近 ${n} 天热量缺口" data-chart="gap" data-n="${n}" data-step="${step}">
<path d="M0 ${y(band[1])}H${W}V${y(band[0])}H0Z" fill="#2E1011"/><path d="M0 ${y(0)}H${W}" stroke="#5A5A5A"/>
${days.map((d, i) => d.gap != null && html`<path d="M${n1(i * step + 5)} ${y(0)}V${y(d.gap)}h16V${y(0)}Z" class="${live && i === n - 1 ? 'g-live' : kind(d)}"/>`)}
${days.map((d, i) => d.gap != null && tag.has(i) && html`<text x="${n1(Math.max(14, Math.min(W - 14, i * step + 13)))}" y="${d.gap >= 0 ? y(d.gap) - 4 : y(d.gap) + 12}" text-anchor="middle" class="${kind(d) === 'g-stop' ? 'yl' : 'tx'}">${Math.round(d.gap)}</text>`)}
<g class="ax"><text x="0" y="130">${md(days[0].d)}</text><text x="${n1(n * step - 4)}" y="130" text-anchor="end">今天</text></g><g class="cr"></g></svg>`;
}

// 近 14 天蛋白质，黄线是目标
export function protChart(days, { live = false } = {}) {
  const n = days.length, top = 18, base = 103, goal = days[n - 1].protGoal, v = days.map((d) => d.prot ?? 0), hi = Math.max(goal * 1.15, ...v), y = (g) => n1(base - g / hi * (base - top)), step = W / 14, max = v.indexOf(Math.max(...v));
  return html`<svg class="chart" viewBox="0 0 ${W} 132" role="img" aria-label="近 ${n} 天蛋白质，目标 ${goal} 克" data-chart="prot" data-n="${n}" data-step="${step}">
${days.map((d, i) => d.prot > 0 && html`<path d="M${n1(i * step + 5)} ${base}V${y(d.prot)}h16V${base}Z" class="${live && i === n - 1 ? 'g-live' : d.prot >= d.protGoal ? 'g-ok' : 'g-low'}"/>`)}
<path d="M0 ${y(goal)}H${W}" class="target"/><path d="M0 ${base}H${W}" stroke="#3A3A3A"/>
${days.map((d, i) => { if (!(d.prot > 0) || i !== max && i !== n - 1) return ''; const ty = y(d.prot) - 4, l = y(goal); return html`<text x="${n1(Math.max(14, Math.min(W - 14, i * step + 13)))}" y="${n1(ty > l - 3 && ty - 10 < l + 3 ? l - 4 : ty)}" text-anchor="middle" class="tx">${d.prot}</text>`; })}
<g class="ax"><text x="0" y="130">${md(days[0].d)}</text><text x="${n1(n * step - 4)}" y="130" text-anchor="end">今天</text></g><g class="cr"></g></svg>`;
}

export function nightChart(list) {
  const base = 118, max = Math.max(9, ...list.map((x) => x.h || 0)), y = (h) => n1(base - h / max * 96), step = W / 7;
  return html`<svg class="chart" viewBox="0 0 ${W} 140" role="img" aria-label="近 7 晚睡眠时长">
${list.map((x, i) => x.h && html`<path d="M${n1(i * step + 13)} ${base}V${y(x.h)}h26V${base}Z" class="${x.h >= 7 ? 'g-ok' : x.h < 6 ? 'g-over' : 'g-low'}"/>`)}
<path d="M0 ${y(7)}H${W}" class="target"/>
${list.map((x, i) => { // 数字和 7 小时线撞上时抬到线上面；6 小时 59 分写 6.9，不进位成 7.0
    const ty = x.h ? y(x.h) - 4 : base - 4, l = y(7); return html`<text x="${n1(i * step + 26)}" y="${n1(ty > l - 3 && ty - 10 < l + 3 ? l - 4 : ty)}" text-anchor="middle" class="tx">${x.h ? (Math.floor(x.h * 10 + 1e-6) / 10).toFixed(1) : '没记'}</text><text x="${n1(i * step + 26)}" y="134" text-anchor="middle" class="axt">${md(x.d)}</text>`;
  })}
<path d="M0 ${base}H${W}" stroke="#3A3A3A"/></svg>`;
}
