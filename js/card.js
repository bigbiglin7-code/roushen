// 战报图：页面上看到的就是存出来的那张，1080×1440，适合小红书和抖音图文。
const CN = '"Noto Sans SC","PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei",sans-serif';
const NUM = `"Roboto Condensed","Avenir Next Condensed","DIN Alternate",sans-serif-condensed,"Bahnschrift","Arial Narrow",${CN}`;
const W = 1080, H = 1440, P = 56;

export function wrap(g, text, max) {
  const cut = (w) => {
    const lines = [];
    for (const para of text.split('\n')) {
      let cur = '';
      for (const tk of para.match(/[A-Za-z0-9.,+\-%:]+ ?|./gu) || []) {
        if (cur && g.measureText(cur + tk.trimEnd()).width > w && !/^[，。！？、；：”）》]/.test(tk)) { lines.push(cur.trimEnd()); cur = tk === ' ' ? '' : tk; } else cur += tk;
      }
      lines.push(cur.trimEnd());
    }
    return lines;
  };
  const n = cut(max).length;
  let best = cut(max);
  for (let w = max; w > max * 0.7; w -= max * 0.04) { const l = cut(w); if (l.length > n) break; best = l; if ([...l.at(-1)].length > 3) break; } // 末行别只剩一两个字
  return best;
}

export function drawCard(cv, d) {
  const g = cv.getContext('2d'), tone = d.up ? '#C21F24' : '#0B7044', inner = W - 2 * P;
  const font = (w, s, f = CN) => { g.font = `${f === NUM ? 'condensed ' : ''}${w} ${s}px ${f}`; };
  const put = (s, x, y, color, align = 'left') => { g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
  g.textBaseline = 'alphabetic';
  let size = 76; font(900, size);
  while (size > 50 && d.title.split('\n').some((l) => g.measureText(l).width > inner)) font(900, size -= 2);
  const title = wrap(g, d.title, inner), tl = Math.round(size * 1.34);
  font(400, 38); const body = wrap(g, d.body, inner);
  font(700, 44); const last = wrap(g, d.last, inner);
  const lower = 48 + title.length * tl + 22 + body.length * 58 + 20 + last.length * 62 + 34 + 128 + 74, split = H - lower;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = tone; g.fillRect(0, 0, W, split); g.fillRect(0, H - 8, W, 8);
  font(900, 42); put('肉身证券', P, 84, '#fff');
  font(500, 38); put(d.date, W - P, 84, '#fff', 'right');
  font(700, 250, NUM); let ps = 250; while (g.measureText(d.pct).width > inner) font(700, ps -= 6, NUM);
  put(d.pct, P - 6, 318, '#fff');
  font(500, 44); put(d.close, P, 398, '#fff');
  font(900, 42); const rt = `评级：${d.rating}`, rw = g.measureText(rt).width + 44;
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(W - P - rw, 346, rw, 72); put(rt, W - P - rw / 2, 397, '#fff', 'center');
  plot(g, d, P, 452, inner, split - 452 - 30);
  let y = split + 48 + size * 0.98;
  font(900, size); for (const l of title) { put(l, P, y, '#fff'); y += tl; }
  y += 22 - size * 0.98 + 40; font(400, 38); for (const l of body) { put(l, P, y, '#C8C8C8'); y += 58; }
  y += 22; font(700, 44); for (const l of last) { put(l, P, y, '#F2D74E'); y += 62; }
  const sy = H - 202; g.fillStyle = '#4A1818'; g.fillRect(P, sy - 10, inner, 3);
  d.stats.forEach(([k, v], i) => { const x = P + i * inner / 4; font(400, 32); put(k, x, sy + 44, '#A8A8A8'); let s = 46; font(500, s, NUM); while (g.measureText(v).width > inner / 4 - 12) font(500, s -= 2, NUM); put(v, x, sy + 98, '#EDEDED'); });
  font(400, 30); put(d.seat, P, H - 36, '#A8A8A8'); put('纯属娱乐，不构成投资建议', W - P, H - 36, '#A8A8A8', 'right');
}

function plot(g, d, x, y, w, h) {
  if (h < 40) return;
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 7; g.lineJoin = 'round';
  if (d.bars) {
    const hi = Math.max(...d.bars.map((b) => b.h)), lo = Math.min(...d.bars.map((b) => b.l)), Y = (v) => y + 10 + (hi - v) / (hi - lo || 1) * (h - 64), step = w / Math.max(7, d.bars.length);
    d.bars.forEach((b, i) => {
      const m = x + (i + 0.5) * step, t = Y(Math.max(b.o, b.c)), u = Math.max(Y(Math.min(b.o, b.c)), t + 6), up = b.c >= b.o;
      g.beginPath(); g.moveTo(m, Y(b.h)); g.lineTo(m, t); g.moveTo(m, u); g.lineTo(m, Y(b.l)); g.stroke();
      if (up) g.strokeRect(m - 34, t, 68, u - t); else g.fillRect(m - 37, t, 74, u - t);
      g.font = `400 28px ${CN}`; g.textAlign = 'center'; g.fillText(b.d.slice(5), m, y + h - 6);
    });
    return;
  }
  const p = d.path, x0 = Math.min(7, p[0][0]), x1 = Math.max(22, p.at(-1)[0]), vs = p.map((e) => e[1]), hi = Math.max(...vs), lo = Math.min(...vs);
  const X = (v) => x + (v - x0) / (x1 - x0) * w, Y = (v) => (hi === lo ? y + h / 2 : y + 8 + (hi - v) / (hi - lo) * (h - 20));
  g.beginPath(); g.moveTo(x, Y(p[0][1]));
  let cur = Y(p[0][1]);
  for (const [t, v] of p.slice(1)) { g.lineTo(X(t), cur); cur = Y(v); g.lineTo(X(t), cur); }
  g.lineTo(x + w, cur); g.stroke();
}
