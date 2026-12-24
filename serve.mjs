// 本地使用：node serve.mjs；加 --open 自动开浏览器，加 --lan 让同一个 Wi-Fi 下的手机也能打开
import http from 'node:http';
import { exec } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { FILES } from './stamp.mjs';
const root = path.dirname(fileURLToPath(import.meta.url)), port = Number(process.env.PORT) || 8790, lan = process.argv.includes('--lan');
const open = () => { if (process.argv.includes('--open')) exec(`${process.platform === 'win32' ? 'start ""' : process.platform === 'darwin' ? 'open' : 'xdg-open'} http://localhost:${port}`); };
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
// 手机能用的地址；169.254 开头的是没连上网的网卡，手机打不开，不列
const ips = Object.values(os.networkInterfaces()).flat().filter((l) => l.family === 'IPv4' && !l.internal && !l.address.startsWith('169.254.')).map((l) => l.address);
const phone = () => console.log(ips.length ? `\n手机连同一个 Wi-Fi，在浏览器里输入（http:// 也要输）：\n${ips.map((i) => `    http://${i}:${port}`).join('\n')}\n` : '\n这台电脑没有连上网络，手机暂时打不开。\n');
const seen = new Set(ips.concat('127.0.0.1'));
// 只发程序自己的文件。文件夹里别的东西（比如本机预览的截图）不能让同一个 Wi-Fi 下的人看到
const allowed = new Set([...FILES, 'sw.js']);
http.createServer(async (q, r) => {
  const from = q.socket.remoteAddress ?? '';
  if (!seen.has(from)) { seen.add(from); console.log(`有设备连上了：${from}`); }
  try {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, p.endsWith('/') ? p + 'index.html' : p), type = TYPE[path.extname(f)];
    if (!type || !allowed.has(path.relative(root, f).split(path.sep).join('/'))) throw 0;
    const body = await readFile(f);
    r.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }); r.end(body);
  } catch { r.writeHead(404); r.end('not found'); }
}).on('error', async (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  const ok = lan && ips.length && await fetch(`http://${ips[0]}:${port}/`, { signal: AbortSignal.timeout(2000) }).then((x) => x.ok, () => false);
  console.log(`端口 ${port} 已经在用，多半是之前开的窗口还没关，直接打开。`);
  if (ok) phone(); else if (lan) console.log('但之前那个手机连不上。先关掉它，再重新双击启动。');
  open();
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`肉身证券已开盘：http://localhost:${port}`);
  if (lan) phone();
  console.log('关掉这个窗口就停止。'); open();
});
