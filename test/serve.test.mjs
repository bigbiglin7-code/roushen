import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

test('本地服务器只发程序文件，别的图片和文档一律 404', async (t) => {
  const port = 20000 + process.pid % 20000, dir = new URL('../node_modules/.cache/serve-test/', import.meta.url);
  mkdirSync(dir, { recursive: true }); writeFileSync(new URL('private.png', dir), 'x');
  const p = spawn(process.execPath, [fileURLToPath(new URL('../serve.mjs', import.meta.url))], { env: { ...process.env, PORT: String(port) } });
  t.after(() => { p.kill(); rmSync(dir, { recursive: true, force: true }); });
  await new Promise((ok, no) => { p.stdout.once('data', ok); p.once('error', no); p.once('exit', no); });
  const get = async (u) => (await fetch(`http://127.0.0.1:${port}/${u}`)).status;
  for (const u of ['', 'index.html', 'js/app.js', 'css/app.css', 'sw.js', 'manifest.webmanifest']) assert.equal(await get(u), 200, u);
  for (const u of ['node_modules/.cache/serve-test/private.png', 'serve.mjs', 'AGENTS.md', 'publish/index.html', '..%2f..%2findex.html']) assert.equal(await get(u), 404, u);
});
