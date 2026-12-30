import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/store.js';
import { fromNotes } from '../js/import-notes.js';
import { readPaste } from '../js/importers.js';
import { TEMPLATE_TEXT, MARK, isTemplate, fromTemplate, fixText } from '../js/template.js';

const TODAY = '2026-12-24';
const [GYM, FOOD] = [...TEMPLATE_TEXT.matchAll(/```\n([\s\S]*?)```/g)].map((m) => m[1]);
const LIFT = '| 动作 | 重量 | 组×次 | 备注 |\n|---|---|---|---|\n', MEAL = '| 餐次 | 时间 | 内容 | 热量 | 蛋白 | 脂肪 | 碳水 | 备注 |\n|---|---|---|---:|---:|---:|---:|---|\n';
const gym = (body, first = '类型：上肢推｜时间：19:00–20:10') => fromTemplate(`# 训练记录 · 2026 年 12 月\n> ${MARK}\n\n## 2026-12-18（周五）\n${first}\n\n${body}`, TODAY);
const food = (body, first = '日型：断食日｜体重：未报｜体脂：未报｜活动：未报｜步数：未报') => fromTemplate(`# 饮食与睡眠记录 · 2026 年 12 月\n> ${MARK}\n\n## 饮食\n\n### 2026-12-18（周五）\n${first}\n\n${body}`, TODAY);
const why = (r) => r.issues.map((x) => x.why).join('\n');

test('模板自己的例子一条不差读得回来，也挑不出毛病', () => {
  const g = readPaste(GYM, { today: TODAY }), f = readPaste(FOOD, { today: TODAY });
  assert.equal(g.kind, 'notes'); assert.deepEqual([g.issues, g.bad, f.issues, f.bad], [[], [], [], []]);
  const sets = g.recs.filter((r) => r.k === 'set'); assert.equal(sets.length, 18); assert.ok(sets.every((r) => r.t === '19:00'));
  assert.deepEqual(sets.filter((r) => r.liftName === '双杠臂屈伸').map((r) => [r.kg, r.reps, r.bw]), [[-15, 10, true], [-15, 10, true]]);
  assert.equal(sets.filter((r) => r.side).length, 3);
  const { sec, kmh, inc, rest } = sets.at(-1); assert.deepEqual([sec, kmh, inc, rest], [20, 10, 6, 40]);
  const [ball, hiit] = g.recs.filter((r) => r.k === 'cardio');
  assert.deepEqual([ball.name, ball.t, ball.min, ball.kcal, ball.km], ['足球', '20:00', 78, 900, 6]); assert.deepEqual([hiit.name, hiit.min, hiit.kcal, hiit.km], ['HIIT', 30, 250, 3.2]);
  assert.deepEqual(f.recs.map((r) => r.kcal ?? r.kg ?? Math.round(r.h * 60)), [70.5, 380, 650, 425]);
  assert.equal(f.recs[1].nu.caf, 150); assert.equal(f.recs[1].t, '08:20'); assert.ok(f.recs[2].timeUnknown);
});
test('说明只给人看，里面的重量和热量不入账', () => {
  const r = gym(`${LIFT}| 实力推 | 40 kg | 3×5 | |\n\n### 说明\n- 上次 37.5 kg 3×5\n- 下次 42.5 kg 5×5`);
  assert.deepEqual(r.recs.map((x) => x.kg), [40, 40, 40]); assert.deepEqual(r.issues, []);
  assert.deepEqual(r.notes[0].said, ['上次 37.5 kg 3×5', '下次 42.5 kg 5×5']);
});
test('没报的不猜，列在没记上里，不算格式不对', () => {
  const r = gym(`${LIFT}| 面拉 | 未报 | 3×15 | |\n| 悬垂举腿 | 自重 | 未报 | 做了 4 组 |`);
  assert.equal(r.recs.length, 0); assert.equal(r.bad.length, 2); assert.deepEqual(r.issues, []);
  const f = food(`${MEAL}| 晚餐 | 19:00 | 煎饼 2 张 | 未报 | 未报 | 未报 | 未报 | |\n| 全天合计 | | | 900 | 60 | 20 | 80 | |`);
  assert.equal(f.recs.length, 0); assert.equal(f.bad.length, 1); assert.deepEqual(f.issues, []);
});
test('带数字的行要么入账，要么说清楚哪里不对', () => {
  const r = gym(`${LIFT}| 实力推 | 40/42.5 kg | 3×5 | |\n| 划船 | 20 kg | 3×8–10 | |\n| 卧推 | 50 kg | 3 组 | |\n深蹲 100 kg 5×5`);
  assert.equal(r.recs.length, 0); assert.equal(r.issues.filter((x) => x.lost).length, 4); assert.equal(r.bad.length, 4);
});
test('写法有点偏但看得懂的照读，再提醒', () => {
  const r = gym(`${LIFT}| 引体向上 | 自重 | 7/7/6 | |\n| 深蹲 | 100kg | 5x5 |`);
  assert.deepEqual(r.recs.map((x) => x.reps), [7, 7, 6, 5, 5, 5, 5, 5]); assert.equal(r.issues.length, 2); assert.ok(r.issues.every((x) => !x.lost));
  const f = food(`${MEAL}| 午餐 | 12:00 | 牛肉面 1 碗 | 600–700 | 28 | 18 | 90 | 微量（估算）：钠 300 mg |\n| 到午餐合计 | | | 650 | | | | |`);
  assert.equal(f.recs[0].kcal, 650); assert.equal(f.recs.length, 1); assert.match(why(f), /热量只写一个数[\s\S]*营养：[\s\S]*中途的累计/);
});
test('蛋白写几个，不当成把营养写进了内容', () => assert.deepEqual(food(`${MEAL}| 早餐 | 未报 | 全蛋 1 个、蛋白 4 个 | 143 | 20.6 | 5.2 | 1.7 | |`).issues, []));
test('“组×次”拆成组数、次数两列的也读，对不上几组的不猜', () => {
  const head = '| 动作 | 重量 | 组数 | 次数 | 备注 |\n|---|---|---|---|---|\n', rows = [['实力推', '37 kg', '3×5', ''], ['平板支撑', '自重', '2×60 秒', ''], ['分腿蹲', '20 kg', '2×每侧 8', '每手重量']];
  const want = gym(LIFT + rows.map((r) => `| ${r.join(' | ')} |`).join('\n')), r = gym(head + rows.map(([a, b, c, d]) => `| ${a} | ${b} | ${c.replace('×', ' | ')} | ${d} |`).join('\n'));
  assert.deepEqual([r.recs, r.notes], [want.recs, want.notes]); assert.equal(want.recs.length, 7);
  assert.equal(r.issues.length, 1); assert.ok(!r.issues[0].lost); assert.match(why(r), /表头要写成 \| 动作 \| 重量 \| 组×次/);
  const odd = gym(`${head}| 引体向上 | 自重 | 3 组 | 7/7/6 | |\n| 面拉 | 17 kg | 3 | 未报 | |\n| 划船 | 33 kg | 3 | 8/8 | |`);
  assert.deepEqual(odd.recs.map((x) => x.reps), [7, 7, 6]); assert.equal(odd.bad.length, 2);
  assert.deepEqual(odd.issues.filter((x) => x.lost).map((x) => x.text), ['| 划船 | 33 kg | 3 | 8/8 | |']);
});
test('标题、第一行、合计对不上都会提醒', () => {
  const r = fromTemplate(`# 训练记录 · 2026 年 12 月\n> ${MARK}\n\n## 2026-12-18（周四）上肢推\n${LIFT}| 实力推 | 40 kg | 3×5 | |`, TODAY);
  assert.match(why(r), /写成“## 2026-12-18（周五）”/); assert.match(why(r), /缺第一行/); assert.equal(r.recs.length, 3);
  assert.match(why(food(`${MEAL}| 早餐 | 08:20 | 全蛋 2 个 | 150 | 12 | 10 | 1 | |\n| 全天合计 | | | 500 | 12 | 10 | 1 | |`)), /合计写的是 500，各餐加起来是 150/);
  const one = food(`${MEAL}| 全天合计 | | | 1,500 | 90 | 50 | 150 | |`); assert.deepEqual(one.recs.map((x) => [x.name, x.kcal]), [['当天合计', 1500]]);
});
test('第一行没用“｜”隔开，用分号、逗号的也读，再提醒', () => {
  const eat = `${MEAL}| 早餐 | 08:20 | 全蛋 2 个 | 150 | 12 | 10 | 1 | |`, plain = food(eat, '日型：断食日｜体重：71.5 kg｜体脂：未报｜活动：1,340 kcal｜步数：12,345');
  assert.deepEqual(plain.issues, []);
  for (const line of ['日型：断食日；体重：71.5 kg；体脂：未报；活动：1,340 kcal；步数：12,345。', '日型：断食日，体重：71.5 kg，体脂：未报，活动：1,340 kcal，步数：12,345', '日型:断食日  体重:71.5 kg  体脂:未报  活动:1,340 kcal  步数:12,345']) {
    const r = food(eat, line); assert.deepEqual([r.recs, r.notes], [plain.recs, plain.notes], line);
    assert.equal(r.issues.length, 1); assert.match(why(r), /用“｜”隔开/); assert.ok(!r.issues[0].lost);
  }
  const g = gym(`${LIFT}| 实力推 | 40 kg | 3×5 | |`, '类型：上肢推、核心；时间：18:05–19:10；时长：1:05:00；动态千卡：310；平均心率：118');
  assert.deepEqual([g.recs[0].t, g.recs[0].timeUnknown, g.notes[0].data[0]], ['18:05', undefined, '类型 上肢推、核心 · 时间 18:05–19:10 · 时长 1:05:00 · 动态 310 · 平均心率 118']);
  assert.match(why(g), /“动态千卡”写成“动态”/);
});
test('手表活动只写进了说明，第一行还是未报的，要提醒', () => {
  const eat = `${MEAL}| 早餐 | 08:20 | 全蛋 2 个 | 150 | 12 | 10 | 1 | |\n\n### 说明\n- 手表全天活动 840 千卡、步数 11,200。`;
  const r = food(eat); assert.equal(r.issues.length, 1); assert.ok(r.issues[0].lost); assert.match(why(r), /说明里写了手表活动 840/);
  assert.deepEqual(food(eat, '日型：断食日｜体重：未报｜体脂：未报｜活动：840 kcal｜步数：11,200').issues, []);
});
test('足球没用足球表的，提醒里给的是足球表头', () => {
  const r = gym('| 项目 | 数值 | 备注 |\n|---|---|---|\n| 距离 | 6,200 m | 冲刺 35 次 |', '类型：足球；时间：20:00–21:20；时长：1:18:00');
  assert.equal(r.recs.length, 0); assert.match(why(r), /没有表头。\| 时间 \| 类型 \| 位置/);
});
test('哪天还在用老写法，先照老写法读，不丢数', () => {
  const r = gym('### 实际完成\n- 实力推 35kg 4×6\n- 哑铃平板卧推 15kg/手 3×11');
  assert.equal(r.recs.length, 7); assert.match(why(r), /先按老写法读了 7 条/);
});
test('漏抄标记但表头一样也认；没用模板的月记照旧读，不提醒', () => {
  const s = `# 训练记录 · 2026 年 12 月\n\n## 2026-12-18（周五）\n类型：推\n\n${LIFT}| 实力推 | 40 kg | 3×5 | |`;
  assert.ok(isTemplate(s)); assert.match(why(fromTemplate(s, TODAY)), /文件开头缺一行/);
  const own = '# 训练记录 · 2026 年 12 月\n\n## 2026-12-18（周五）\n| 动作 | 完成情况 | 备注 |\n|---|---|---|\n| 实力推 | 40kg 3×5 | |';
  assert.ok(!isTemplate(own)); const r = readPaste(own, { today: TODAY }); assert.deepEqual(r.recs, fromNotes(own, TODAY).recs); assert.equal(r.issues, undefined);
  assert.ok(!isTemplate('| 餐次 | 内容 | 热量 |\n|---|---|---|\n| 早餐 | 蛋 | 150 |'));
});
test('一长串空格不会卡住', () => {
  const s = ' '.repeat(30000), t = performance.now(); gym(`${LIFT}| 推${s}x | 40 kg | 3×5 | 10${s}a |\n${s}5${s}x`); isTemplate(`${s}x\n${'\n'.repeat(30000)}|${s}动作${s}x`); assert.ok(performance.now() - t < 500);
});

const base = () => S.cleanState({ ...S.emptyState(), profile: { name: '测试', sex: 'm', birthYear: 1996, cm: 175, startKg: 70, goal: 'recomp', activity: 1.2, startDate: '2026-12-01' } });
const cloud = (name, str) => ({ ...readPaste(str, { today: TODAY }), name, cloud: true });
test('当天说明存得住，备份带得走，撤回能还原', () => {
  const { next, batch } = S.bookCloud(base(), [cloud('吃.md', FOOD), cloud('练.md', GYM)], { to: TODAY });
  assert.ok(next.notes.some((x) => x.d === '2026-12-20' && x.part === '饮食' && x.said.length === 2));
  assert.deepEqual(S.cleanState(JSON.parse(JSON.stringify(next))).notes, next.notes); assert.deepEqual(S.readBackup(S.backupText(next)).notes, next.notes);
  assert.deepEqual(S.unbatch(next, batch).notes, []);
  assert.deepEqual(S.cleanState({ ...next, notes: undefined }).notes, []); // 旧版存下来的账本没有这一项
});
test('云端再读一次，说明整份换新的，别的文件的不动', () => {
  const one = S.bookCloud(base(), [cloud('吃.md', FOOD), cloud('练.md', GYM)], { to: TODAY }).next, two = S.withNotes(one, [cloud('吃.md', FOOD.replace('- 拿铁：官方数 200 千卡。', '- 拿铁：换了一家。'))]);
  assert.ok(two.some((x) => x.said.includes('拿铁：换了一家。'))); assert.ok(!two.some((x) => x.said.some((y) => /官方数/.test(y)))); assert.equal(two.filter((x) => x.cl === '练.md').length, one.notes.filter((x) => x.cl === '练.md').length);
});
test('月记换成新格式：补时间、补公里、菜名换写法都不算改了', () => {
  const old = `# 饮食与睡眠记录 · 2026 年 12 月\n\n## 饮食\n\n### 2026-12-18（周五）\n\n| 餐次 | 内容 | 热量 | 蛋白 | 脂肪 | 碳水 | 备注 |\n|---|---|---|---|---|---|---|\n| 早餐 | 小店牛肉面大碗加蛋 | 650 kcal | 28 g | 18 g | 90 g | |\n| 午餐 | 米饭 1 碗、鸡胸 200g | 560 kcal | 66 g | 7 g | 56 g | |`;
  const now = `# 饮食与睡眠记录 · 2026 年 12 月\n> ${MARK}\n\n## 饮食\n\n### 2026-12-18（周五）\n日型：非断食日｜体重：未报｜体脂：未报｜活动：未报｜步数：未报\n\n${MEAL}| 早餐 | 08:00 | 牛肉面 1 碗 | 650 | 28 | 18 | 90 | |\n| 午餐 | 12:10 | 米饭 1 碗、鸡胸 200 g | 560 | 66 | 7 | 56 | |`;
  const one = S.bookCloud(base(), [cloud('吃.md', old)], { to: TODAY }).next, src = [cloud('吃.md', now)], plan = S.planCloud(one, src, { to: TODAY });
  assert.deepEqual([plan.added.length, plan.changed.length, plan.removed.length, plan.filled.length], [0, 0, 0, 2]); assert.equal(plan.filled.filter((x) => x.named).length, 1);
  const two = S.bookCloud(one, src, { to: TODAY }).next; assert.deepEqual(two.recs.map((r) => [r.t, r.name, r.kcal]).sort(), [['08:00', '牛肉面', 650], ['12:10', '米饭、鸡胸', 560]].sort());
  const again = S.planCloud(two, src, { to: TODAY }); assert.deepEqual([again.added.length, again.changed.length, again.removed.length, again.filled.length], [0, 0, 0, 0]);
});
test('热量或蛋白真的改了，还是算改了', () => {
  const at = (kcal, prot) => [cloud('吃.md', `# 饮食与睡眠记录 · 2026 年 12 月\n> ${MARK}\n\n## 饮食\n\n### 2026-12-18（周五）\n日型：断食日｜体重：未报｜体脂：未报｜活动：未报｜步数：未报\n\n${MEAL}| 早餐 | 08:00 | 牛肉面 1 碗 | ${kcal} | ${prot} | 18 | 90 | |`)];
  const one = S.bookCloud(base(), at(650, 28), { to: TODAY }).next;
  for (const x of [at(700, 28), at(650, 40)]) assert.equal(S.planCloud(one, x, { to: TODAY }).changed.length, 1);
});
test('给 AI 的话写清是哪份文件、第几行、怎么改，还带着模板', () => {
  const r = { ...gym(`${LIFT}| 实力推 | 40/42.5 kg | 3×5 | |`), name: '训练.md' }, s = fixText([r, { name: '没问题.md', issues: [] }]);
  assert.match(s, /文件：训练\.md\n第 9 行：\| 实力推/); assert.match(s, /重量只写一个数/); assert.ok(!s.includes('没问题.md')); assert.ok(s.includes(TEMPLATE_TEXT));
});
