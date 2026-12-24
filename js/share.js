// 战绩码：不联网也能比。只含席位名、指数、近 7 日涨跌和日期，不含体重。
import { cleanFriend } from './store.js';
const sum = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 46656; return h.toString(36).padStart(3, '0'); };
export function encode({ id, seat, idx, p7, d }) {
  const b = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([id, seat, +idx.toFixed(1), +p7.toFixed(2), d])))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `RS1.${b}.${sum(b)}`;
}
export function decode(str) {
  const m = String(str).match(/RS1\.([\w-]+)\.([0-9a-z]{3})/);
  if (!m) throw new Error('没找到战绩码，让朋友整段复制再发一次');
  if (sum(m[1]) !== m[2]) throw new Error('战绩码不完整，可能少复制了几个字');
  let a; try { a = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); } catch { a = []; }
  const f = cleanFriend({ id: a[0], seat: a[1], idx: a[2], p7: a[3], d: a[4] });
  if (!f) throw new Error('战绩码里的内容不对');
  return f;
}
