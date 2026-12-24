// 丢一个文件或一段话进来，自动读、自动入账、随时撤回。内容全部是编造的。
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import * as I from '../js/importers.js';
import * as S from '../js/store.js';

const today = '2026-12-22';
function zip(files, name) {
  const parts = [], dir = []; let at = 0;
  for (const [file, body] of Object.entries(files)) {
    const n = Buffer.from(file), raw = Buffer.from(body), z = deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, z); dir.push(c, n); at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new File([Buffer.concat([...parts, d, e])], name);
}
const line = (r) => `${r.d.slice(5)} ${{ food: () => `${r.name} ${r.kcal}`, weight: () => `体重 ${r.kg}`, sleep: () => `睡 ${r.bed ? `${r.bed}-${r.up}` : r.h}`, cardio: () => `${r.name} ${r.min}分`, set: () => `${r.liftName} ${r.kg}kg ${r.sec ? r.sec + '秒' : r.m ? r.m + '米' : r.reps + '次'}` }[r.k]()}`;
const lines = (r) => { const m = new Map(); for (const x of r.recs) m.set(line(x), (m.get(line(x)) || 0) + 1); return [...m].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).sort(); };
const file = (name, body) => I.readFile(new File([body], name), null, { today });
const same = (r, want) => assert.deepEqual(lines(r), want.slice().sort());

test('随手写的 Markdown：不用配列名，文件名里的日期算数', async () => {
  const r = await file('2026-12-18.md', '早上吃了两个包子一杯豆浆，中午牛肉面\n昨晚1点睡的，8点起\n平板支撑1分钟3组\n体重71.3');
  same(r, ['12-18 包子×2 460', '12-18 豆浆 90', '12-18 牛肉面 620', '12-18 平板支撑 0kg 60秒 ×3', '12-18 体重 71.3', '12-18 睡 01:00-08:00']);
  same(await file('笔记.md', '今天午餐牛肉面 600 千卡'), ['12-22 牛肉面 600']);
});

test('笔记软件的日记：最前面的属性、双链、图片、待办都不碍事', async () => {
  const r = await file('daily.md', `---
created: 2026-12-20T08:11:00
tags:
  - 健康
weight: 70.2
sleep: 7.2h
date: 2026-12-20
---
<< [[2026-12-19]] | [[2026-12-21]] >>

> [!note] 今日饮食
> - 08:10 希腊酸奶 + 蓝莓 210kcal
> - 12:40 [巨无霸套餐](https://example.com/item/123) 1080kcal

![[IMG_1234.jpg]]

## 训练 #workout
| 动作 | 重量 | 次数 | 组数 |
| --- | --- | --- | --- |
| 高翻 | 50kg | 3 | 5 |

- [ ] 明天拉伸 20 分钟
- [x] 骑车 12 公里 35 分钟`);
  same(r, ['12-20 体重 70.2', '12-20 睡 7.2', '12-20 希腊酸奶、蓝莓 210', '12-20 巨无霸套餐 1080', '12-20 高翻 50kg 3次 ×5', '12-20 骑车 35分']);
  assert.deepEqual(r.miss.map((x) => x.text), ['明天拉伸 20 分钟']);
});

test('一个月一份：“3 日（周一）”这种标题跟着文件名的年月，里面的“今天”“昨晚”是那天', async () => {
  const r = await file('2026年11月.md', '# 11月\n\n## 3日（周一）\n体重 72.3\n早：豆浆油条 450\n睡：23:30-7:00\n\n## 4日（周二）\n今天练了滑板 40 分钟\n午餐 鳗鱼饭 850 大卡\n昨晚 1 点才睡，8 点半起');
  same(r, ['11-03 体重 72.3', '11-03 豆浆油条 450', '11-03 睡 23:30-07:00', '11-04 滑板 40分', '11-04 鳗鱼饭 850', '11-04 睡 01:00-08:30']);
  assert.deepEqual(r.miss, []);
});

test('一天一行的宽表格：早餐、训练这类列里写的话也要读', async () => {
  const md = '# 本周\n\n| 日期 | 体重 | 睡眠 | 早餐 | 晚餐 | 训练 |\n|---|---|---|---|---|---|\n| 12/18 | 71.2 | 7.5h | 鸡蛋牛奶 300 | 沙拉 350 | 深蹲 100kg 5x5 |\n| 12/19 | 71.0 | 6h | 400 | - | 跑步 30分钟 |';
  const want = ['12-18 体重 71.2', '12-18 睡 7.5', '12-18 鸡蛋牛奶 300', '12-18 沙拉 350', '12-18 深蹲 100kg 5次 ×5', '12-19 体重 71', '12-19 睡 6', '12-19 早餐 400', '12-19 跑步 30分'];
  same(await file('周.md', md), want);
  same(await file('周.csv', md.split('\n').slice(2).filter((l) => !l.includes('--')).map((l) => l.replace(/^\| | \|$/g, '').replace(/ \| /g, ',')).join('\n')), want);
});

test('英文记录：合计不会被当成又吃了一顿', async () => {
  const r = await file('log.md', '# Daily Log — 2026-12-21\n\n**Weight:** 70.1 kg\n**Sleep:** 7h 20m (23:40 – 07:00)\n\n## Meals\n- Breakfast: Oatmeal — 320 kcal\n- Dinner: Grilled salmon, rice — 700 kcal\n- Total: 1020 kcal\n\n## Workout\n- Squat: 100 kg × 5 × 5');
  same(r, ['12-21 体重 70.1', '12-21 睡 23:40-07:00', '12-21 Oatmeal 320', '12-21 Grilled salmon、rice 700', '12-21 深蹲 100kg 5次 ×5']);
});

test('Word 文档：段落、标题、表格都读得到', async () => {
  const p = (s, h) => `<w:p w:rsidR="1">${h ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' : ''}<w:r><w:t xml:space="preserve">${s}</w:t></w:r></w:p>`, cell = (s) => `<w:tc><w:tcPr/>${p(s)}</w:tc>`;
  const doc = `<w:document><w:body>${p('2026年12月20日', 1)}${p('体重 70.5')}<w:tbl><w:tr>${['餐次', '食物', '热量'].map(cell).join('')}</w:tr><w:tr w:rsidR="2">${['午餐', '牛肉面 &amp; 蛋', '620'].map(cell).join('')}</w:tr></w:tbl><w:p/>${p('深蹲 100kg 5次 3组')}</w:body></w:document>`;
  const r = await I.readFile(zip({ '[Content_Types].xml': '<x/>', 'word/document.xml': doc }, '记录.docx'), null, { today });
  same(r, ['12-20 体重 70.5', '12-20 牛肉面、蛋 620', '12-20 深蹲 100kg 5次 ×3']);
});

test('日记里的闲话、开会、花销都不会被记成吃的或练的', async () => {
  const r = await file('2026-12-20.md', '训练：深蹲 100kg 5次 5组\n感受：隔壁 3 个人在吵，状态 8 分\n\n## 心情\n今天开了 3 个会，见了 2 个朋友\n\n## 工作\n10:00 开会 1 小时\n14:00 写代码 3 小时\n\n## 饮食\n午饭 35 元 黄焖鸡 800千卡，晚饭 48 块 麻辣烫 700千卡');
  same(r, ['12-20 深蹲 100kg 5次 ×5', '12-20 黄焖鸡 800', '12-20 麻辣烫 700']);
});

test('读不了的文件说清楚怎么办，坏的一份不影响别的', async () => {
  for (const [name, body, want] of [['a.pdf', '%PDF-1.7', /PDF/], ['b.jpg', 'x', /图片/], ['c.md', '  \n', /空的/], ['周报.md', '# 周报\n完成 3 个需求，修复 12 个 bug', /没/]]) await assert.rejects(file(name, body), want);
  const list = await I.readInputs([new File(['%PDF-1.7'], 'a.pdf'), new File(['午餐牛肉面 600千卡'], '2026-12-20.md')], { today, mode: 'auto' });
  assert.deepEqual(list.map((s) => [!!s.error, s.recs.length]), [[true, 0], [false, 1]]);
});

test('入账、改选择、撤回：改一处就整批重记，不会越改越多', () => {
  const old = S.cleanRec({ d: today, t: '12:30', k: 'food', name: '牛肉面', kcal: 600 }), s0 = { ...S.emptyState(), recs: [old] };
  const src = [{ kind: 'chat', chat: true, recs: [{ d: today, t: '12:30', k: 'food', name: '牛肉面', kcal: 700 }, { d: today, t: '07:30', k: 'weight', kg: 70 }, { d: today, t: '18:30', k: 'set', liftName: '沙袋扛走', kg: 30, reps: 1, m: 20, by: 'm' }] }];
  const show = (s) => s.recs.map((r) => r.k + (r.kcal ?? r.kg)).sort();
  let { next, batch } = S.bookBatch(s0, src, {});
  assert.deepEqual(show(next), ['food600', 'set30', 'weight70']); assert.equal(next.lifts.length, s0.lifts.length + 1);
  ({ next, batch } = S.bookBatch(next, src, { fallback: 'file' }, batch));
  assert.deepEqual(show(next), ['food700', 'set30', 'weight70']); assert.equal(next.lifts.length, s0.lifts.length + 1);
  ({ next, batch } = S.bookBatch(next, src, { fallback: 'both', excluded: ['0-1'] }, batch));
  assert.deepEqual(show(next), ['food600', 'food700', 'set30']);
  const back = S.unbatch(next, batch);
  assert.deepEqual(back.recs, [old]); assert.deepEqual(back.lifts, s0.lifts); assert.deepEqual(s0.recs, [old]);
  // 入账以后又记了别的，撤回这一批不动它
  const later = S.cleanRec({ d: today, t: '20:00', k: 'food', name: '苹果', kcal: 90 });
  assert.deepEqual(show(S.unbatch({ ...next, recs: [...next.recs, later] }, batch)), ['food600', 'food90']);
});

test('同一份文件丢两遍，第二遍一条都不多记', async () => {
  const src = [{ ...await file('2026-12-18.md', '午餐牛肉面 620千卡\n深蹲 100kg 5次 5组\n跑步30分钟\n体重71'), name: 'a' }];
  const once = S.bookBatch(S.emptyState(), src, {}), twice = S.bookBatch(once.next, src, {});
  assert.equal(once.plan.recs.length, 8); assert.equal(twice.plan.recs.length, 0); assert.equal(twice.next.recs.length, 8);
});
