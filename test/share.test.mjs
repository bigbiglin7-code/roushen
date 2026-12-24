import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { encode, decode } from '../js/share.js';
import { parseReply, request } from '../js/ai.js';
import { html, toStr } from '../js/ui.js';
import { FILES, stamp } from '../stamp.mjs';

test('战绩码：夹在聊天文字里也能读，中文席位名不乱', () => {
  const me = { id: 'abc123', seat: '炸鸡路营业部🍗', idx: 1192.13, p7: -1.984, d: '2026-12-22' }, c = encode(me);
  assert.deepEqual(decode(`老周：【肉身证券】快来看 ${c} 不服来战`), { ...me, idx: 1192.1, p7: -1.98 });
  assert.throws(() => decode(c.slice(0, -6) + c.slice(-4)), /不完整|没找到/);
  assert.throws(() => decode('你好'), /没找到/);
});
test('拍照识别：回答里夹杂文字也能取出结果，认不出就报错', () => {
  assert.deepEqual(parseReply('好的：```json\n{"name":"牛肉面","kcal":"620"}\n```'), { name: '牛肉面', kcal: 620 });
  assert.throws(() => parseReply('{"name":"","kcal":0}'), /没认出/);
  assert.throws(() => parseReply('我看不到图片'), /没按格式/);
  const a = request({ kind: 'claude', base: 'https://api.anthropic.com/v1', model: 'm', key: 'k' }, 'AAA'), b = request({ kind: 'custom', base: 'https://x.com/v1/', model: 'm', key: 'k' }, 'AAA');
  assert.equal(a.url, 'https://api.anthropic.com/v1/messages'); assert.equal(a.headers['x-api-key'], 'k');
  assert.equal(b.url, 'https://x.com/v1/chat/completions'); assert.equal(b.headers.authorization, 'Bearer k');
  assert.equal(b.read({ choices: [{ message: { content: 'hi' } }] }), 'hi');
});
test('用户输入不会变成网页标签', () => {
  assert.equal(toStr(html`<b title="${'"><img onerror=1>'}">${'<script>'}</b>`), '<b title="&quot;&gt;&lt;img onerror=1&gt;">&lt;script&gt;</b>');
  assert.equal(toStr(html`<i aria-pressed="${true}" aria-checked="${false}">${false}${null}${true && 'x'}</i>`), '<i aria-pressed="true" aria-checked="false">x</i>');
});
test('离线缓存的文件清单齐全，版本号和内容对得上', () => {
  for (const f of FILES) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
  const src = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8') + readFileSync(new URL('../js/pages.js', import.meta.url), 'utf8') + readFileSync(new URL('../js/importers.js', import.meta.url), 'utf8');
  for (const m of src.matchAll(/from '\.\/([\w]+\.js)'/g)) assert.ok(FILES.includes('js/' + m[1]), m[1]);
  assert.ok(readFileSync(new URL('../sw.js', import.meta.url), 'utf8').includes(`'${stamp()}'`), '改过文件后要先运行 npm run stamp');
});
