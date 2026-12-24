// 改过文件后运行 npm run stamp：按内容更新 sw.js 里的版本号，已安装的手机才会收到新版；再把要上传的文件整理到 publish 文件夹。
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
export const FILES = ['index.html', 'manifest.webmanifest', 'css/app.css', ...['ai', 'app', 'card', 'charts', 'cloud', 'demo', 'engine', 'foods', 'importers', 'import-table', 'import-notes', 'import-chat', 'nutrition', 'pages', 'roast', 'share', 'store', 'template', 'ui', 'zip'].map((n) => `js/${n}.js`), 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];
export function stamp() { const h = createHash('sha256'); for (const f of FILES) h.update(readFileSync(new URL(f, import.meta.url))); return h.digest('hex').slice(0, 10); }
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const p = new URL('sw.js', import.meta.url), s = readFileSync(p, 'utf8');
  writeFileSync(p, s.replace(/const V = '.*?';/, `const V = '${stamp()}';`).replace(/const FILES = \[.*?\];/s, `const FILES = ${JSON.stringify(['./', ...FILES.map((f) => './' + f)])};`));
  const out = new URL('publish/', import.meta.url); rmSync(out, { recursive: true, force: true });
  for (const f of ['sw.js', ...FILES]) cpSync(new URL(f, import.meta.url), new URL(f, out), { recursive: true });
  console.log('版本', stamp(), '，要上传的文件在 publish 文件夹');
}
