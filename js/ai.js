// 拍照估热量：可选功能。照片从浏览器直接发给用户自己选的服务商，密钥只在本机。
// 预设的几家都用预检请求确认过允许网页直连（2026-12-22）。
import { cleanNu, KCAL } from './nutrition.js';
export const KINDS = {
  qwen: { name: '通义千问（阿里云百炼）', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', hint: '控制台里选一个能看图的模型，复制它的名字' },
  doubao: { name: '豆包（火山方舟）', base: 'https://ark.cn-beijing.volces.com/api/v3', hint: '控制台里能看图的模型名或接入点 ID' },
  kimi: { name: 'Kimi（月之暗面）', base: 'https://api.moonshot.cn/v1', hint: '控制台里能看图的模型名' },
  silicon: { name: '硅基流动', base: 'https://api.siliconflow.cn/v1', hint: '模型广场里带“视觉”标签的模型名' },
  openai: { name: 'OpenAI', base: 'https://api.openai.com/v1', hint: '能看图的模型名' },
  claude: { name: 'Claude（Anthropic）', base: 'https://api.anthropic.com/v1', hint: 'claude-opus-5-6', api: 'anthropic' },
  custom: { name: '其他，兼容 OpenAI 格式的接口', base: '', hint: '能看图的模型名' },
};
const PROMPT = '估算照片里这份食物的总热量，按能看到的全部份量算，带汤汁和酱料。只输出一行 JSON，不要别的字：{"name":"不超过 12 个字的中文菜名","kcal":整数千卡,"carb":碳水克数,"prot":蛋白质克数,"fat":脂肪克数,"caffeine":咖啡因毫克数}。多样食物就起一个概括的名字，热量和营养都加总。估不出的那一项写 null，不含咖啡因写 0。照片里没有食物就输出 {"name":"","kcal":0}。';

export function parseReply(text) {
  for (const m of String(text ?? '').matchAll(/\{[^{}]*\}/g)) {
    let o; try { o = JSON.parse(m[0]); } catch { continue; }
    const kcal = Math.round(Number(o.kcal)), name = String(o.name ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 16);
    if (!('kcal' in o)) continue;
    if (!name || !(kcal > 0)) throw new Error('照片里没认出食物，换个角度再拍，或者手动记');
    if (kcal > 6000) throw new Error('它估的热量离谱，手动记吧');
    // 三样换算回热量，跟它自己报的差太多就是瞎编的，不要
    const g = (v) => (typeof v === 'number' && v >= 0 && v <= 1500 ? Math.round(v) : null), [carb, prot, lip] = [g(o.carb), g(o.prot), g(o.fat)], sum = carb * KCAL.carb + prot * KCAL.prot + lip * KCAL.lip;
    const fits = [carb, prot, lip].every((v) => v != null) && sum > kcal * 0.6 && sum < kcal * 1.4, nu = cleanNu({ ...(fits && { carb, lip }), ...(o.caffeine > 0 && { caf: g(o.caffeine) }) });
    return { name, kcal, ...(fits && { prot }), ...(nu && { nu }) };
  }
  throw new Error('AI 没按格式回答，换个模型或再试一次');
}
export function request(cfg, data) {
  const url = cfg.base.replace(/\/+$/, '');
  if (KINDS[cfg.kind]?.api === 'anthropic') return {
    url: `${url}/messages`,
    headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: { model: cfg.model, max_tokens: 4000, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: PROMPT }] }] },
    read: (r) => { if (r.stop_reason === 'refusal') throw new Error('这张照片它不肯认，手动记吧'); return (r.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(''); },
  };
  return {
    url: `${url}/chat/completions`,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.key}` },
    body: { model: cfg.model, messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${data}` } }, { type: 'text', text: PROMPT }] }] },
    read: (r) => { const c = r.choices?.[0]?.message?.content; return Array.isArray(c) ? c.map((x) => x.text || '').join('') : c; },
  };
}
const WHY = { 400: '服务商说请求不对，多半是这个模型不能看图', 401: '密钥不对，去设置里重填', 403: '密钥没有权限用这个模型', 404: '模型名或接口地址不对', 413: '照片太大', 429: '太频繁或额度用完了，去服务商那里看看' };

export async function recognize(file, cfg, send = fetch) {
  const q = request(cfg, await shrink(file));
  let r;
  try { r = await send(q.url, { method: 'POST', headers: q.headers, body: JSON.stringify(q.body), signal: AbortSignal.timeout(60000), referrerPolicy: 'no-referrer' }); } catch (e) { throw new Error(e?.name === 'TimeoutError' ? '等了一分钟没回话，再试一次' : '连不上服务商，检查网络和接口地址'); }
  if (!r.ok) throw new Error(WHY[r.status] || `服务商出错了（${r.status}），晚点再试`);
  let j; try { j = await r.json(); } catch { throw new Error('服务商回的内容读不懂，检查接口地址'); }
  return parseReply(q.read(j));
}
// 缩到 1024 像素再发：省钱，也顺带去掉照片里的定位信息
async function shrink(file) {
  let img; try { img = await createImageBitmap(file); } catch { throw new Error('这张照片打不开，换一张'); }
  const k = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82).split(',')[1];
}
