// 最小的 zip 读取：只读目录，按需流式解压单个文件。苹果健康导出包可能有好几百 MB，不能整个读进内存。
export async function zipEntries(blob) {
  const tail = Math.min(blob.size, 65557 + 20), base = blob.size - tail;
  const v = new DataView(await blob.slice(base).arrayBuffer());
  let e = -1;
  for (let i = v.byteLength - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('这不是完整的 zip 压缩包');
  let size = v.getUint32(e + 12, true), off = v.getUint32(e + 16, true);
  if ((off === 0xffffffff || size === 0xffffffff) && e >= 20 && v.getUint32(e - 20, true) === 0x07064b50) {
    const at = Number(v.getBigUint64(e - 12, true)), z = new DataView(await blob.slice(at, at + 56).arrayBuffer());
    size = Number(z.getBigUint64(40, true)); off = Number(z.getBigUint64(48, true));
  }
  if (off + size > blob.size || size > 24 * 1024 * 1024) throw new Error('压缩包目录异常或文件过多，请先解压再选文件');
  const buf = await blob.slice(off, off + size).arrayBuffer(), d = new DataView(buf), out = [];
  for (let p = 0; p + 46 <= d.byteLength && d.getUint32(p, true) === 0x02014b50;) {
    const n = d.getUint16(p + 28, true), x = d.getUint16(p + 30, true), c = d.getUint16(p + 32, true);
    const it = { name: new TextDecoder().decode(new Uint8Array(buf, p + 46, n)), method: d.getUint16(p + 10, true), packed: d.getUint32(p + 20, true), size: d.getUint32(p + 24, true), at: d.getUint32(p + 42, true) };
    for (let q = p + 46 + n, end = q + x; q + 4 <= end;) { // zip64 的大小放在附加字段里
      const id = d.getUint16(q, true), len = d.getUint16(q + 2, true);
      if (id === 1) {
        let k = q + 4;
        for (const f of ['size', 'packed', 'at']) if (it[f] === 0xffffffff) { it[f] = Number(d.getBigUint64(k, true)); k += 8; }
      }
      q += 4 + len;
    }
    out.push(it);
    p += 46 + n + x + c;
  }
  return out;
}

export async function zipStream(blob, entry) {
  const h = new DataView(await blob.slice(entry.at, entry.at + 30).arrayBuffer());
  const from = entry.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), part = blob.slice(from, from + entry.packed);
  if (entry.method === 0) return part.stream();
  if (entry.method !== 8) throw new Error('这个压缩包的格式不支持，换系统自带的压缩再试');
  if (typeof DecompressionStream === 'undefined') throw new Error('浏览器版本太旧，解不开压缩包。请升级系统，或先在电脑上解压再导入里面的 xml 文件');
  return part.stream().pipeThrough(new DecompressionStream('deflate-raw'));
}
// 文本和表格需要完整读入，按解压后的实际大小限流。苹果健康 XML 仍单独流式读取。
export async function zipBytes(blob, entry, limit = 32 * 1024 * 1024) {
  const error = '压缩包中的表格或文本过大，请拆分后再导入';
  if (entry.size > limit) throw new Error(error);
  const reader = (await zipStream(blob, entry)).getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); throw new Error(error); }
    parts.push(value);
  }
  if (size !== entry.size) throw new Error('压缩包内容不完整，请重新下载');
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { bytes.set(part, at); at += part.length; }
  return bytes;
}
export const zipText = async (blob, entry) => new TextDecoder().decode(await zipBytes(blob, entry));
