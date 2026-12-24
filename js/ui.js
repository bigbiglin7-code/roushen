// 模板和格式化。html`` 默认转义，用户输入和导入的文字不会变成标签。
import { weekday } from './engine.js';
class Raw { constructor(s) { this.s = s; } }
export const raw = (s) => new Raw(s);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const out = (v) => (v == null || v === false || v === true ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(out).join('') : esc(v));
// 属性里的 true / false 要原样写出来（aria-pressed="true"）；正文里的则表示“不显示”
export const html = (st, ...v) => raw(st.reduce((a, s, i) => a + (typeof v[i - 1] === 'boolean' && /="$/.test(st[i - 1]) ? v[i - 1] : out(v[i - 1])) + s));
export const toStr = out;

const fix = (v, n) => { const s = v.toFixed(n); return Number(s) === 0 ? (0).toFixed(n) : s; }; // 不出现 -0.0
export const f1 = (v) => fix(v, 1);
export const sg = (v, n = 1) => { const s = fix(v, n); return Number(s) > 0 ? '+' + s : s; };
export const pc = (v) => sg(v, 2) + '%';
export const ink = (v) => (Math.abs(v) < 0.005 ? '' : v > 0 ? 'up' : 'dn');
export const hrs = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`; };
export const hrsCn = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} 小时${m % 60 ? ` ${m % 60} 分` : ''}`; };
export const md = (d) => d.slice(5);
export const wk = (d) => '周' + '日一二三四五六'[weekday(d)];
export const when = (ms) => { const t = new Date(ms), p = (n) => String(n).padStart(2, '0'), at = `${p(t.getHours())}:${p(t.getMinutes())}`; return t.toDateString() === new Date().toDateString() ? at : `${p(t.getMonth() + 1)}-${p(t.getDate())} ${at}`; };
export const MASK = '██.█';

// ---------- 动作的单位 ----------
export const KINDS_OF_LIFT = [['kg', '重量×次数'], ['bw', '自重'], ['reps', '只计次数'], ['sec', '计时'], ['m', '距离']];
export const kindOfLift = (l) => l?.by || (l?.bw ? 'bw' : 'kg');
export const unitOf = (l) => ({ reps: '次', sec: '秒', m: '米' })[l?.by] || 'kg';
export const secs = (s) => { const n = Math.round(s); return n < 60 ? `${n} 秒` : `${Math.floor(n / 60)} 分${n % 60 ? ` ${n % 60} 秒` : '钟'}`; };
export const valueText = (l, v) => (l?.by === 'sec' ? secs(v) : l?.by ? `${Math.round(v)} ${unitOf(l)}` : `${f1(v)} kg`);
export const loadText = (r, l) => (r.kg < 0 ? `辅助 ${-r.kg} kg` : l?.bw ? (r.kg ? `自重+${r.kg}` : '自重') : r.kg || !(l?.by || r.sec || r.m) ? `${r.kg} kg` : '');
export const amountText = (r, l) => (l?.side ? '每侧 ' : '') + (r.sec ? secs(r.sec) : r.m ? `${r.m} 米` : `${r.reps} 次`);
// 速度、坡度、间歇，写了哪样说哪样
export const paceText = (r) => [r.kmh && `${r.kmh} km/h`, r.inc != null && `坡度 ${r.inc}%`, r.rest && `间歇 ${secs(r.rest)}`].filter(Boolean).join(' · ');
export const setText = (r, l) => [loadText(r, l), amountText(r, l)].filter(Boolean).join(' × ');
export const weightText = (r) => `${r.kg} kg${r.fat == null ? '' : `，体脂 ${r.fat}%`}`;
// 列表里用：当天最好一组实际做了多少，不是换算出来的重量
export const topText = (r, l) => {
  const kg = r.kg < 0 ? `辅助${-r.kg}kg` : l?.bw ? (r.kg ? `+${r.kg}kg` : '自重') : r.kg ? `${r.kg}kg` : '';
  return r.sec || r.m || !kg ? [kg, amountText(r)].filter(Boolean).join(' ') : `${kg}×${r.reps}`;
};
export const diffText = (l, v) => `${sg(v, l?.by ? 0 : 1)} ${unitOf(l)}`;
// 大字用：[数字, 单位]
export const bigValue = (l, v) => (l?.by === 'sec' && v >= 60 ? [`${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`, '分'] : [l?.by ? String(Math.round(v)) : f1(v), unitOf(l)]);
