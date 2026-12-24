import test from 'node:test';
import assert from 'node:assert/strict';
import { fromNotes } from '../js/import-notes.js';
import { deflateRawSync } from 'node:zlib';
import * as I from '../js/importers.js';
import * as S from '../js/store.js';
import { tradeDate, tradeHour } from '../js/engine.js';
import { foodFacts } from '../js/roast.js';

function zip(files) { // 造一个真实结构的 zip
  const parts = [], dir = []; let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(body), z = deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, z); dir.push(c, n); at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new File([Buffer.concat([...parts, d, e])], 'x.zip');
}
const asFile = (s, name) => new File([s], name);

const HEALTH = `<?xml version="1.0" encoding="UTF-8"?><HealthData locale="zh_CN">
 <Record type="HKQuantityTypeIdentifierBodyMassIndex" value="26" startDate="2026-12-01 07:00:00 +0800" endDate="2026-12-01 07:00:00 +0800"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="体重秤" device="&lt;&lt;HKDevice: 0x1&gt;, name:秤&gt;" unit="kg" startDate="2026-12-01 21:00:00 +0800" endDate="2026-12-01 21:00:00 +0800" value="83.9"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="体重秤" unit="kg" startDate="2026-12-01 07:10:00 +0800" endDate="2026-12-01 07:10:00 +0800" value="83.1"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Scale" unit="lb" startDate="2026-12-02 07:10:00 +0800" endDate="2026-12-02 07:10:00 +0800" value="183"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Watch" startDate="2026-12-01 23:30:00 +0800" endDate="2026-12-02 03:00:00 +0800" value="HKCategoryValueSleepAnalysisAsleepCore"><MetadataEntry key="a" value="b"/></Record>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="iPhone" startDate="2026-12-01 23:40:00 +0800" endDate="2026-12-02 02:00:00 +0800" value="HKCategoryValueSleepAnalysisAsleepUnspecified"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Watch" startDate="2026-12-02 03:10:00 +0800" endDate="2026-12-02 06:40:00 +0800" value="HKCategoryValueSleepAnalysisAsleepREM"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="iPhone" startDate="2026-12-01 22:00:00 +0800" endDate="2026-12-02 07:30:00 +0800" value="HKCategoryValueSleepAnalysisInBed"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="31.5" durationUnit="min" sourceName="Watch" startDate="2026-12-02 19:00:00 +0800" endDate="2026-12-02 19:31:30 +0800">
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-12-02 19:00:00 +0800" endDate="2026-12-02 19:31:30 +0800" sum="287.4" unit="kcal"/>
 </Workout>
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" sourceName="App" startDate="2026-12-02 19:01:00 +0800" endDate="2026-12-02 19:31:00 +0800"/>
</HealthData>`;

test('苹果健康：中文文件名、磅换算、重复设备合并、只算睡着的时间', async () => {
  const r = await I.readFile(zip({ 'apple_health_export/导出_cda.xml': 'x'.repeat(9000), 'apple_health_export/导出.xml': HEALTH }));
  assert.equal(r.kind, 'apple');
  const w = r.recs.filter((x) => x.k === 'weight');
  assert.deepEqual(w.map((x) => [x.d, x.t, +x.kg.toFixed(1)]), [['2026-12-01', '07:10', 83.1], ['2026-12-02', '07:10', 83]]);
  const s = r.recs.filter((x) => x.k === 'sleep');
  assert.deepEqual(s, [{ d: '2026-12-02', k: 'sleep', bed: '23:30', up: '06:40', h: 7 }]);
  const c = r.recs.filter((x) => x.k === 'cardio');
  assert.equal(c.length, 1);
  assert.equal(c[0].kcal, 287.4);
});

test('苹果健康：标签被切在两块数据中间也不丢', async () => {
  const bytes = new TextEncoder().encode(HEALTH);
  for (const step of [7, 100, 333]) {
    const st = new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += step) c.enqueue(bytes.slice(i, i + step)); c.close(); } });
    assert.equal((await I.parseHealth(st, bytes.length)).recs.length, 4, String(step));
  }
});

test('模板自己能导回来', async () => {
  const r = await I.readFile(asFile(I.TEMPLATE, 'a.csv'));
  assert.deepEqual(r.recs.map((x) => x.k), ['weight', 'sleep', 'food', 'set', 'cardio']);
  assert.deepEqual(r.bad, []);
  assert.deepEqual([r.recs[1].bed, r.recs[1].up, r.recs[1].h], ['23:30', '07:00', 7.5]);
});

test('GBK 编码的表格不乱码', async () => {
  const gbk = Uint8Array.from([0xc8, 0xd5, 0xc6, 0xda, 0x2c, 0xcc, 0xe5, 0xd6, 0xd8, 0x0a, ...Buffer.from('2026/12/3,82.5')]); // 日期,体重
  assert.deepEqual((await I.readFile(new File([gbk], 'a.csv'))).recs, [{ d: '2026-12-03', k: 'weight', t: '07:30', kg: 82.5 }]);
});

test('一天一行的宽表：斤、分钟、坏行提示', () => {
  const r = I.fromTable(I.csvRows('日期,体重(斤),睡眠,摄入\n12月3日,165,7小时30分,1800\n乱写,1,2,3\n2026.12.4,,450,'), '2026-12-22');
  assert.deepEqual(r.recs.map((x) => x.kg ?? x.h ?? x.kcal), [82.5, 7.5, 1800, 7.5]);
  assert.deepEqual(r.bad, [3]);
});

test('xlsx：日期序号和共享字符串', async () => {
  const f = zip({
    'xl/workbook.xml': '<workbook/>',
    'xl/sharedStrings.xml': '<sst><si><t>日期</t></si><si><r><t>体</t></r><r><t>重</t></r></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" s="1"><v>46376</v></c><c r="B2"/><c r="C2"><v>82.4</v></c></row></sheetData></worksheet>',
  });
  const r = await I.readFile(f);
  assert.deepEqual(r.recs, [{ d: I.parseDate('46376'), k: 'weight', t: '07:30', kg: 82.4 }]);
  assert.equal(I.parseDate('46376'), '2026-12-20');
});

test('重复导入不翻倍，但同重量的多组都留着', () => {
  const s = S.emptyState(), set = { d: '2026-12-01', k: 'set', t: '18:00', liftName: '深蹲', kg: 100, reps: 5 };
  assert.equal(S.mergeRecs(s, [set, set, set, { d: '2026-12-01', k: 'weight', kg: 82 }]).added, 4);
  assert.equal(s.recs[0].lift, 'squat');
  assert.equal(S.mergeRecs(s, [set, set, set, { d: '2026-12-01', k: 'weight', kg: 81 }]).added, 0);
  assert.equal(S.mergeRecs(s, [{ ...set, liftName: '保加利亚蹲' }]).added, 1);
  assert.ok(s.lifts.some((l) => l.name === '保加利亚蹲'));
});

test('备份能原样恢复，但不带 AI 密钥', () => {
  const s = S.emptyState();
  s.profile = { name: '炸鸡路营业部', sex: 'm', birthYear: 1998, cm: 178, startKg: 88, targetKg: 76, goal: 'cut', startDate: '2026-12-01', activity: 1.2 };
  s.recs.push({ id: 'a', d: '2026-12-01', k: 'food', t: '12:00', name: '炸鸡', kcal: 460 });
  s.days['2026-12-01'] = { under: 'starved' };
  s.settings.ai.key = 'secret-value';
  const str = S.backupText(s), b = S.readBackup(str);
  assert.ok(!str.includes('secret-value'));
  assert.deepEqual([b.profile, b.recs, b.days, b.uid], [s.profile, s.recs, s.days, s.uid]);
});

test('坏数据进不来', () => {
  for (const r of [null, { d: '2026-02-30', k: 'weight', kg: 80 }, { d: '2026-12-01', k: 'weight', kg: 'abc' }, { d: '2026-12-01', k: 'food', name: '', kcal: 1 }, { d: '2026-12-01', k: 'evil' }]) assert.equal(S.cleanRec(r), null);
  assert.throws(() => S.readBackup('{"app":"别的"}'), /不是肉身证券/);
  assert.throws(() => S.readBackup('{{'), /读不出来/);
});

test('凌晨 4 点换日', () => {
  assert.equal(tradeDate(new Date(2026, 11, 22, 1, 30)), '2026-12-21');
  assert.equal(tradeDate(new Date(2026, 11, 22, 4, 1)), '2026-12-22');
  assert.equal(tradeHour('01:30'), 25.5);
});

test('官方入口只收苹果健康，XML 属性换序、跨日和千焦能读，残缺包不入账', async () => {
  const body = `<HealthData>
    <Record unit="kJ" sourceName="测试" type="HKQuantityTypeIdentifierDietaryEnergyConsumed" startDate="2026-01-01 01:10:00 +0800" value="418.4"/>
    <Record unit="kg" type="HKQuantityTypeIdentifierBodyMass" startDate="2026-02-31 06:10:00 +0800" value="77"/>
    <Record type="HKQuantityTypeIdentifierBodyMass" startDate="2026-01-01 06:10:00 +0800" value="70000" unit="g"/>
    <Workout duration="1800" durationUnit="s" workoutActivityType="HKWorkoutActivityTypeSwimming" startDate="2026-01-01 02:00:00 +0800">
      <WorkoutStatistics unit="kJ" sum="836.8" type="HKQuantityTypeIdentifierActiveEnergyBurned"/>
    </Workout>
  </HealthData>`;
  const files = [zip({ 'apple_health_export/export.xml': body, 'other.xml': 'other'.repeat(500) })];
  const [r] = await I.readInputs(files, { mode: 'apple' });
  assert.equal(r.kind, 'apple');
  assert.deepEqual(r.recs.map((x) => [x.k, x.d, Math.round(x.kcal ?? x.kg)]),
    [['weight', '2026-01-01', 70], ['cardio', '2025-12-31', 200], ['food', '2025-12-31', 100]]);
  assert.equal(r.recs[1].min, 30);
  await assert.rejects(I.readInputs([asFile(body.slice(0, -13), '导出.xml')], { mode: 'apple' }), /不完整/);
  await assert.rejects(I.readInputs([asFile(I.TEMPLATE, 'table.csv')], { mode: 'apple' }), /苹果健康/);
});

test('饮食睡眠月记：只计餐次、跳过目标和未报，实睡按起床日跨年', () => {
  const s = `# 饮食与睡眠记录 · 2025 年 12 月
> 目标 2400 kcal
## 饮食
### 2025-12-31（周三）
| 餐次 | 内容 | 热量 | 蛋白 |
|----|-----|-----|-----|
|晨起空腹体重|80.6 kg（照片）|—|—|
|早餐（08:30）|鸡蛋|160 kcal|20 g|
|午餐|盖饭|约 700 kcal（估算）|40 g|
|到午餐合计||860 kcal||
|早午餐合计||860 kcal||
|晚餐|面条|约 930 kcal（区间 880–1,000）||
|加餐|冰淇淋|未知（暂估约 210 kcal）||
|全天合计||1,790 kcal||
|全天目标||2,000 kcal||
|全天消耗|活动|500 kcal||
## 睡眠
|夜晚|入睡–起床|实睡|深睡|
|12-30→31|—|后台暂无记录|—|
|12-31→01-01|23:45–07:30|约 7h12|1h10|`;
  const r = I.readText(s, '2026-12-22');
  assert.equal(r.kind, 'notes');
  assert.deepEqual(r.recs.filter((x) => x.k === 'food').map((x) => x.kcal), [160, 700, 930]);
  assert.equal(r.recs[0].kg, 80.6);
  assert.equal(r.recs[1].t, '08:30');
  assert.deepEqual(r.recs.at(-1), { d: '2026-01-01', k: 'sleep', bed: '23:45', up: '07:30', h: 7.2 });
  assert.deepEqual(r.bad, [13, 19]);
});

test('训练月记：组次和逐组重量可展开，基线、计划与全天活动不重复记', () => {
  const s = `# 训练记录 · 2026 年 5 月
## 2026-05-02 上肢
### 实际完成
1. **卧推：50kg，3×8**
2. 杠铃推举：20kg ×10、25kg ×8、30kg ×5。
3. 划船：第 1 组 30kg ×8，后 2 组 35kg ×8。
4. 面拉：12kg，每侧 12 个 ×3 组。
5. 负重引体（对握）：+7.5 kg，2×5
6. 夹胸：重量未报
### 对照
- 卧推：60kg 3×8
### 手表数据
- 全天活动 720 kcal、锻炼 85 分钟
## 2026-05-03 足球
- 时间 17:30–18:40；运动时长 01:05:00，本场总用时 01:10:00
- 心率法总消耗 610 kcal；净消耗约 480 kcal
## 2026-05-04 训练计划
- 计划跑步 30 分钟`;
  const r = I.readText(s);
  assert.equal(r.recs.filter((x) => x.k === 'set').length, 14);
  assert.deepEqual(r.recs.slice(3, 9).map((x) => x.kg), [20, 25, 30, 30, 35, 35]);
  assert.equal(r.recs[12].liftName, '引体向上');
  assert.deepEqual(r.recs.filter((x) => x.k === 'cardio'), [{ k: 'cardio', d: '2026-05-03', t: '17:30', name: '足球', min: 65, met: 7, kcal: 480 }]);
  assert.deepEqual(r.bad, [9]);
});

test('粘贴纯文字：同日多项、总量与单餐不叠加，凌晨饮食归前一天', () => {
  const r = I.readText(`2026-03-01 体重 160斤，睡眠 7小时12分，摄入 2,030 kcal，运动 跑步 30 分钟 260 千卡
2026-03-02
午餐 牛肉面 620千卡
全天摄入 1920 千卡
2026-03-03 01:20 夜宵 面包 220 千卡
2026-03-03 19:30 力量 深蹲 70kg ×8次 ×3组`);
  assert.deepEqual(r.recs.filter((x) => x.k === 'food').map((x) => [x.d, x.kcal]), [['2026-03-02', 620], ['2026-03-02', 220], ['2026-03-01', 2030]]);
  assert.deepEqual(r.recs.slice(0, 3).map((x) => x.kg ?? x.h ?? x.kcal), [80, 7.2, 260]);
  assert.equal(r.recs.filter((x) => x.k === 'set').length, 3);
  assert.throws(() => I.readText('https://example.org/my-private-file'), /正文/);
});

test('多选和云盘 ZIP：同名文件不同内容都保留，无法识别的单独列出', async () => {
  const a = '2026-05-07 体重 79.3 kg', b = '2026-05-07 运动 快走 45 分钟';
  const files = [zip({ '饮食/05.md': a, '训练/05.md': b, '__MACOSX/test.md': b, '其他/说明.txt': '一段说明' }),
    asFile(a, '05.md'), asFile(b, '05.md')];
  const sources = await I.readInputs(files);
  assert.equal(sources.length, 5);
  assert.equal(sources.filter((s) => s.error).length, 1);
  const plan = S.planImport(S.emptyState(), sources);
  assert.deepEqual(plan.recs.map((x) => x.k), ['weight', 'cardio']);
  assert.equal(plan.skipped, 2);
});

test('普通 JSON 不是备份，备份不进入合并路径', async () => {
  const file = asFile(JSON.stringify({ records: [
    { d: '2026-06-03', k: 'weight', kg: 81.3 },
    { d: '2026-06-03', k: 'sleep', bed: '00:10', up: '07:30', h: 7 },
    { d: '2026-06-03', k: 'set', liftName: '推举', kg: 35, reps: 6, sets: 3 },
    { d: '2026-06-03', k: 'food', name: '面', kcal: 390 },
    { d: '2026-06-03', k: 'cardio', name: '快走', min: 50, kcal: 200 },
  ] }), 'my.json');
  const r = await I.readFile(file);
  assert.equal(r.kind, 'json');
  assert.deepEqual(r.recs.map((x) => x.k), ['weight', 'sleep', 'set', 'set', 'set', 'food', 'cardio']);
  assert.equal(r.recs.at(-1).kcal, 200);
  assert.equal(I.readText('[{"date":"2026-06-03","sleepHours":7,"intake":1870}]').recs.length, 2);
  const backup = asFile(S.backupText(S.emptyState()), 'a.json');
  assert.equal((await I.readFile(backup)).kind, 'backup');
  await assert.rejects(I.readInputs([backup]), /恢复备份/);
  assert.throws(() => I.readText('{"records":['), /JSON/);
});

test('粘贴云表格支持修改列映射，识别单位，不拿消耗当摄入', () => {
  const r = I.readText('哪天\t称了一下（斤）\t睡多久（分钟）\t吃了多少\n2026-12-15\t160\t420\t2,000');
  assert.match(r.error, /日期/);
  const mapped = I.mapTable({ ...r.table, roles: ['date', 'weight', 'sleep', 'food'] });
  assert.deepEqual(mapped.recs.map((x) => x.kg ?? x.h ?? x.kcal), [80, 7, 2000]);
  const sports = I.readText('日期,运动项目,运动时长,运动消耗(千卡)\n2026-12-05,游泳,00:36:30,300');
  assert.deepEqual(sports.recs.map((x) => [x.k, x.min, x.kcal]), [['cardio', 36.5, 300]]);
  assert.equal(I.readText('日期,运动消耗(千卡)\n2026-12-05,300').recs.length, 0);
});

test('空值、畸形日期、非法重量或时长不自动填成有效记录', () => {
  const r = I.readText('日期,体重,睡眠,摄入\n2026-02-31,80,6,2100\n2026-03-01,1,7h66,1980\n2026-03-02,84,33小时,2300-2500');
  assert.deepEqual(r.recs.map((x) => x.k), ['food', 'weight']);
  assert.deepEqual(r.bad, [2, 3, 4]);
  const t = I.readText('日期,类型,项目,数值,次数\n2026-03-01,力量,卧推,,10\n2026-03-02,力量,卧推,30,');
  assert.equal(t.recs.length, 0);
  assert.ok(t.error);
});

test('预览无副作用，时间范围、类别筛选、逐笔取消和最终入账一致', () => {
  const s = S.emptyState(), original = JSON.stringify(s);
  const recs = I.readText(`日期,时间,类型,项目,数值,次数
2026-06-15,01:20,饮食,汤圆,260,
2026-06-15,07:20,体重,,82,
2026-06-15,08:00,饮食,吐司,340,
2026-06-15,19:00,力量,弯举,10,8
2026-06-16,19:00,有氧,快走,30,`).recs;
  const plan = S.planImport(s, [{ recs }], { from: '2026-06-15', to: '2026-06-15', omit: ['weight'], excluded: ['0-2'] });
  assert.equal(plan.outside, 2);
  assert.deepEqual(plan.counts, { weight: 1, food: 1, set: 1 });
  assert.equal(plan.recs.length, 1);
  assert.equal(JSON.stringify(s), original);
  assert.equal(S.mergeRecs(s, plan.recs).added, 1);
  assert.equal(s.lifts.at(-1).name, '弯举');
  assert.equal(S.mergeRecs(S.cleanState(s), plan.recs).added, 0);
});

test('多份月记只补新增的组，体重睡眠保留本机，明细不和汇总叠加', () => {
  const s = S.emptyState(), d = '2026-12-12';
  const set = { d, k: 'set', liftName: '卧推', kg: 50, reps: 8 }, meal = { d, k: 'food', name: '拌饭', kcal: 520 };
  S.mergeRecs(s, [{ d, k: 'weight', kg: 84 }, { d, k: 'sleep', h: 7 }, set]);
  const plan = S.planImport(s, [
    { recs: [set, set, meal, { d, k: 'food', name: '当天合计', kcal: 2050 }, { d, k: 'weight', kg: 82 }] },
    { recs: [set, set, set, meal, { d, k: 'sleep', h: 5 }, { d, k: 'cardio', name: '力量训练', min: 50 }] },
  ]);
  assert.equal(plan.recs.length, 3);
  assert.equal(plan.overlap, 2);
  assert.equal(S.applyImport(s, plan), 3);
  assert.equal(s.recs.filter((x) => x.k === 'set').length, 3);
  assert.equal(s.recs.find((x) => x.k === 'weight').kg, 84);
  assert.equal(s.recs.find((x) => x.k === 'sleep').h, 7);
  assert.equal(S.mergeRecs(s, [{ d, k: 'food', name: '苹果健康饮食', kcal: 520 }]).added, 0);
});

test('长菜名截在空格或表情中间，刷新后重新导入仍能去重', () => {
  const state = S.emptyState(), day = '2026-12-05';
  const rows = ['菜'.repeat(29) + ' 半份', '面'.repeat(29) + '🍜'].map((name) => ({ k: 'food', d: day, name, kcal: 460 }));
  const plan = S.planImport(state, [{ recs: rows }]);
  assert.equal(S.applyImport(state, plan), 2);
  assert.ok(state.recs.every((r) => r.name.length === 29));
  assert.equal(S.planImport(S.cleanState(state), [{ recs: rows }]).recs.length, 0);
});

test('只写报数时间的月记不会捏造两餐间隔，备份保留时刻未报标记', () => {
  const input = I.readText(`### 2026-01-09
|餐|内容|热量|
|早餐（08:00 报）|鸡胸沙拉|320 kcal|
|加餐（09:25）|炸鸡|600 kcal|`);
  const state = S.emptyState();
  state.profile = { sex: 'f', birthYear: 1994, cm: 165, startKg: 65, startDate: '2026-01-09', goal: 'keep' };
  S.mergeRecs(state, input.recs);
  const s = S.readBackup(S.backupText(state)), [a, b] = s.recs;
  assert.equal(a.timeUnknown, true);
  const day = { path: [{ rec: a, h: tradeHour(a.t) }, { rec: b, h: tradeHour(b.t) }] };
  assert.equal(foodFacts(day, s, b).minutes, null);
  assert.equal(foodFacts(day, s, a).t, null);
  assert.equal(foodFacts(day, s, b).t, '09:25');
});

test('复制整张 Markdown 云表、单日多项和只列计划的训练都能区分', () => {
  const grid = I.readText('# 我的月表\n| 日期 | 体重 | 实睡 |\n|---|---|---|\n| 2026-05-05 | 80.2 | 6h20 |');
  assert.deepEqual(grid.recs.map((x) => x.k), ['weight', 'sleep']);
  const log = I.readText(`2026-05-08 运动 游泳 30分钟
睡眠 7h25
## 2026-05-09 训练计划
- 卧推 50kg 4×8
## 2026-05-10
### 实际完成
- 卧推 40kg 2×8`);
  assert.deepEqual(log.recs.map((r) => r.k), ['cardio', 'sleep', 'set', 'set']);
  assert.ok(log.recs.every((r) => r.d !== '2026-05-09'));
});

test('两场运动分别记，合计、分段和全天动态不叠加', () => {
  const { recs } = I.readText(`## 2026-04-22 足球两场
### 第一场 13:30–14:20
- 总用时 00:50:00，心率总消耗 400 千卡
### 第二场 17:00–18:00
- 用时 01:00:00，净消耗 420 千卡
### 合计
- 总用时 01:50:00；动态 800 千卡`);
  assert.deepEqual(recs.map((r) => [r.t, r.min, r.kcal]), [['13:30', 50, undefined], ['17:00', 60, 420]]);
});

test('不同来源汇总与明细重复时优先用明细，可取消明细改选汇总', () => {
  const s = S.emptyState();
  const sources = ['日期,摄入\n2026-11-08,1980', '2026-11-08 午餐 面条 700千卡'].map((v) => I.readText(v));
  assert.equal(S.planImport(s, sources).recs[0].name, '面条');
  const select = S.planImport(s, sources, { excluded: ['1-0'] });
  assert.equal(select.recs[0].kcal, 1980);
  assert.equal(select.recs.length, 1);
});

// ---------- 改过再导、手记和月记重复 ----------
const D = '2026-12-20';
const meal = (name, kcal, t = '12:30') => ({ d: D, k: 'food', t, name, kcal });
const set = (reps, liftName = '卧推') => ({ d: D, k: 'set', t: '18:30', liftName, kg: 50, reps });
const kcals = (s) => s.recs.filter((r) => r.k === 'food').map((r) => r.kcal).sort((a, b) => a - b);
function book(...recs) { const s = S.emptyState(); S.applyImport(s, S.planImport(s, [{ recs }])); return s; }
function again(s, recs, fallback) { const plan = S.planImport(s, [{ recs }], { fallback }); S.applyImport(s, plan); return plan; }

test('月记改了热量再导：默认不重复记，可以换成新的，也可以两边都记', () => {
  const old = [meal('盖饭', 700), meal('面条', 900, '19:00')], fresh = [meal('盖饭', 650), meal('面条', 900, '19:00')];
  let s = book(...old), plan = again(s, fresh);
  assert.deepEqual(kcals(s), [700, 900]);
  assert.deepEqual(plan.clashes.map((c) => [c.k, c.d, c.choice, c.both]), [['food', D, 'keep', true]]);
  assert.equal(plan.clash, 1);
  assert.equal(plan.skipped, 1);
  s = book(...old); again(s, fresh, 'file');
  assert.deepEqual(kcals(s), [650, 900]);
  assert.equal(again(s, fresh).clashes.length, 0);
  s = book(...old); again(s, fresh, 'both');
  assert.deepEqual(kcals(s), [650, 700, 900]);
});

test('只是补了几条就照常入账，不打扰', () => {
  const s = book(meal('盖饭', 700), set(8), set(8));
  const plan = again(s, [meal('盖饭', 700), meal('面条', 900, '19:00'), set(8), set(8), set(8), set(5, '深蹲')]);
  assert.equal(plan.clashes.length, 0);
  assert.equal(plan.recs.length, 3);
  assert.deepEqual(kcals(s), [700, 900]);
});

test('手记的一顿和月记里的对不上会标出来，换成文件的会去掉手记那条', () => {
  const s = book(meal('盖饭', 680, '12:40'), { d: D, k: 'weight', kg: 80 });
  assert.equal(again(s, [meal('盖饭', 700)]).clashes.length, 1);
  assert.deepEqual(kcals(s), [680]);
  again(s, [meal('盖饭', 700)], 'file');
  assert.deepEqual(kcals(s), [700]);
  assert.equal(s.recs.filter((r) => r.k === 'weight').length, 1);
});

test('先导入全天合计，后来有了每餐：可以换成每餐，但不会两边都算', () => {
  const total = { d: D, k: 'food', t: '19:00', name: '当天合计', kcal: 900 }, meals = [meal('盖饭', 700), meal('面条', 900, '19:00')];
  let s = book(total), plan = again(s, meals, 'both');
  assert.deepEqual([plan.clashes[0].both, plan.clashes[0].choice], [false, 'keep']);
  assert.deepEqual(kcals(s), [900]);
  again(s, meals, 'file');
  assert.deepEqual(kcals(s), [700, 900]);
  plan = again(s, [total], 'file'); // 反过来，合计不能盖掉每餐
  assert.deepEqual([plan.clashes.length, plan.overlap], [0, 1]);
  assert.deepEqual(kcals(s), [700, 900]);
  s = book(total);
  assert.equal(again(s, [{ ...total, kcal: 1600 }]).clashes.length, 1);
});

test('训练改了次数再导：同一个动作换新的，别的动作不受影响', () => {
  const s = book(set(8), set(8), set(8), set(5, '深蹲'));
  const plan = again(s, [set(8), set(10), set(10), set(12, '划船')], 'file');
  const reps = (name) => s.recs.filter((r) => r.k === 'set' && s.lifts.find((l) => l.id === r.lift).name === name).map((r) => r.reps);
  assert.equal(plan.clashes.length, 1);
  assert.deepEqual([reps('卧推'), reps('深蹲'), reps('划船')], [[8, 10, 10], [5], [12]]);
});

test('先有整节力量训练，后来有了每组：可以换成每组，消耗不重复算', () => {
  const gym = { d: D, k: 'cardio', t: '18:20', name: '力量训练', min: 60, kcal: 300 };
  const s = book(gym);
  let plan = again(s, [set(8), set(8), set(5, '深蹲')]);
  assert.deepEqual(plan.clashes.map((c) => [c.k, c.both, c.had.length, c.has.length]), [['gym', false, 1, 3]]);
  assert.equal(s.recs.length, 1);
  plan = again(s, [set(8), set(8), set(5, '深蹲'), gym], 'file');
  assert.equal(plan.overlap, 1);
  assert.deepEqual(s.recs.map((r) => r.k), ['set', 'set', 'set']);
});

test('一次选了新旧两份月记：先选的为准，可以逐处改选', () => {
  const s = S.emptyState(), sources = [{ recs: [meal('盖饭', 700)] }, { recs: [meal('盖饭', 650), meal('面条', 900, '19:00')] }];
  const plan = S.planImport(s, sources);
  assert.deepEqual(plan.recs.map((r) => r.kcal), [700]);
  const picked = S.planImport(s, sources, { choices: { [plan.clashes[0].id]: 'file' } });
  assert.deepEqual(picked.recs.map((r) => r.kcal), [650, 900]);
  assert.equal(picked.drop.size, 0);
  assert.equal(s.recs.length, 0);
});

test('预览的条数对得上：入账、已记、重叠、对不上、范围外加起来等于读到的', () => {
  const s = book(meal('盖饭', 700), set(8), { d: D, k: 'sleep', h: 7 });
  const recs = [meal('盖饭', 650), meal('面条', 900, '19:00'), set(8), set(10), { d: D, k: 'sleep', h: 6 }, { ...meal('粥', 200), d: '2020-01-01' }];
  for (const fallback of ['keep', 'file', 'both']) {
    const p = S.planImport(s, [{ recs }], { from: '2026-01-01', fallback });
    assert.equal(p.recs.length + p.skipped + p.overlap + p.clash + p.outside + p.invalid, recs.length, fallback);
  }
});

test('体重、睡眠、有氧对不上时也能选，每天只留一条的不能两边都记', () => {
  const walk = (min, t = '20:00', kcal) => ({ d: D, k: 'cardio', t, name: '快走', min, kcal });
  const old = [{ d: D, k: 'weight', kg: 80 }, { d: D, k: 'sleep', h: 7 }, walk(40)], fresh = [{ d: D, k: 'weight', kg: 81 }, { d: D, k: 'sleep', h: 6 }, walk(50)];
  const left = (s) => s.recs.map((r) => r.kg ?? r.h ?? r.min).sort((a, b) => a - b);
  let s = book(...old), plan = again(s, fresh);
  assert.deepEqual(plan.clashes.map((c) => [c.k, c.both]), [['weight', false], ['sleep', false], ['cardio', true]]);
  assert.deepEqual(left(s), [7, 40, 80]);
  again(s, fresh, 'both');
  assert.deepEqual(left(s), [7, 40, 50, 80]);
  s = book(...old); again(s, fresh, 'file');
  assert.deepEqual(left(s), [6, 50, 81]);
  assert.equal(again(s, fresh).clashes.length, 0);
  // 只选其中一处
  s = book(...old); plan = S.planImport(s, [{ recs: fresh }]);
  S.applyImport(s, S.planImport(s, [{ recs: fresh }], { choices: { [plan.clashes[0].id]: 'file' } }));
  assert.deepEqual(left(s), [7, 40, 81]);
  // 时间不重合的是另一次运动，数值一样的不打扰
  s = book(...old); plan = again(s, [{ d: D, k: 'weight', t: '21:00', kg: 80 }, { d: D, k: 'sleep', bed: '23:30', up: '06:30' }, walk(40, '20:03'), walk(30, '07:00')]);
  assert.deepEqual([plan.clashes.length, plan.recs.length], [0, 1]);
});

test('两份文件的体重睡眠不一样，可以逐处选后一份', () => {
  const one = [{ d: D, k: 'weight', kg: 80 }, { d: D, k: 'sleep', bed: '23:30', up: '07:00' }], two = [{ d: D, k: 'weight', kg: 80.6 }, { d: D, k: 'sleep', bed: '00:30', up: '07:00' }];
  const s = S.emptyState(), plan = S.planImport(s, [{ recs: one }, { recs: two }]);
  assert.equal(plan.clashes.length, 2);
  const sleep = plan.clashes.find((c) => c.k === 'sleep');
  assert.deepEqual(S.planImport(s, [{ recs: one }, { recs: two }], { choices: { [sleep.id]: 'file' } }).recs.map((r) => r.kg ?? r.bed), [80, '00:30']);
});

test('月记里只写范围或相加的一餐取中间值，太宽的和计划的不记', () => {
  const r = I.readText(`### 2026-02-03
|餐|内容|热量|
|---|---|---|
|早餐|包子和豆浆|165 + 85（估算）kcal|
|午餐|盖饭|约 760–1,040 kcal（毛估）|
|加餐|酸奶|45 kcal + 暂估约 180–240|
|晚餐（计划，还没吃）|面条|约 630–680 kcal（计划）|
|夜宵|烧烤|300–900 kcal|`);
  assert.deepEqual(r.recs.map((x) => x.kcal), [250, 900, 255]);
});

// 下面几条的写法很常见，内容和数字都是编的
const sets = (text) => { const r = fromNotes(text, '2026-12-23'), n = new Map(); for (const x of r.recs) if (x.k === 'set') { const k = `${x.d.slice(5)} ${x.liftName} ${x.kg}×${x.reps}`; n.set(k, (n.get(k) || 0) + 1); } return { got: [...n].map(([k, c]) => (c > 1 ? `${k} ×${c}` : k)), bad: r.bad, lines: r.lines }; };

test('日期下面直接列动作：小数重量、括号说明、同一动作两种重量都能读', () => {
  const r = sets(`# 训练记录 · 2026 年 12 月
### 2026-12-20（周日）上肢推
- 实力推 32.5kg 4×6
- 哑铃平板卧推 14kg/手 3×10
- 杠铃片绕肩 5kg×15、7.5kg×15×2（头一回做）
- 帕洛夫推（快拉慢放）12kg 3×11
- 手表：活动 730 kcal、传统力量训练 260 kcal
- 对照 12-13：实力推 30kg 由 6/6/4 变为 4×6
- 俯卧划船 3 组，重量忘了`);
  assert.deepEqual(r.got, ['12-20 实力推 32.5×6 ×4', '12-20 哑铃平板卧推 14×10 ×3', '12-20 杠铃片绕肩 5×15', '12-20 杠铃片绕肩 7.5×15 ×2', '12-20 帕洛夫推（快拉慢放） 12×11 ×3']);
  assert.deepEqual(r.lines, ['俯卧划船 3 组，重量忘了'], '没读到的要列出来，不能悄悄丢掉');
});

test('辅助重量、次数写在前面、“第 2–3 组”都按组数记对', () => {
  const r = sets(`## 2026-02-12（周四）
### 实际完成
1. 双杠臂屈伸：第 1 组自重 6 个；后 2 组辅助 18kg、各 9 个，共 3 组。
2. 悬垂举腿：3 组 ×11 个；第 1 组做满了，后两组幅度未报。
3. 跪姿绳索卷腹：3 组×13，第 1 组 31.5kg、第 2–3 组 33kg（计划 37.5kg 4×9）。
4. 过头推举：3 组×9，重量 14 或 16kg（记不清）。`);
  assert.deepEqual(r.got, ['02-12 双杠臂屈伸 0×6', '02-12 双杠臂屈伸 -18×9 ×2', '02-12 悬垂举腿 0×11 ×3', '02-12 跪姿绳索卷腹 31.5×13', '02-12 跪姿绳索卷腹 33×13 ×2']);
  assert.equal(r.bad.length, 1);
});

test('动作名单独加粗一行，下面写重量；“12.5 kg”不是 12 月 5 日', () => {
  const r = sets(`## 2026-11-07（周六）
**潘德雷划船**
- 45 kg × 4 × 6（爆发式）
- 判定：45 kg 还能加
- 下次：50 kg × 4 × 6
**单腿硬拉**
- 12.5 kg × 3 × 9
**平板哑铃卧推**
- 第 1 组 28 kg（每手 14）× 8；后 3 组 32 kg（每手 16）× 10
**双杠臂屈伸**
- 3 × 7 自重`);
  assert.deepEqual(r.got, ['11-07 潘德雷划船 45×6 ×4', '11-07 单腿硬拉 12.5×9 ×3', '11-07 平板哑铃卧推 14×8', '11-07 平板哑铃卧推 16×10 ×3', '11-07 双杠臂屈伸 0×7 ×3']);
});

test('一天两场只写了合计净消耗，按每场的毛消耗分开', () => {
  const r = fromNotes(`## 2026-02-14（周六）足球 ×2 场
### 第一场 10:00–11:00
- 用时 01:00:00；心率法毛值 840 kcal
### 第二场 17:00–17:30
- 用时 00:30:00；心率法 280 kcal
### 合计
- 两场毛值 1,120 kcal，净消耗约 900 kcal`, '2026-12-23');
  assert.deepEqual(r.recs.map((x) => [x.name, x.min, x.kcal]), [['足球', 60, 675], ['足球', 30, 225]]);
});

test('体脂率：苹果健康、表格、月记、随手写的都能读，跟着当天体重走', async () => {
  const xml = `<?xml version="1.0"?><HealthData locale="zh_CN">
<Record type="HKQuantityTypeIdentifierBodyFatPercentage" unit="%" startDate="2026-12-01 07:10:00 +0800" endDate="2026-12-01 07:10:00 +0800" value="0.214"/>
<Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" startDate="2026-12-01 07:10:00 +0800" endDate="2026-12-01 07:10:00 +0800" value="71.3"/></HealthData>`;
  const apple = await I.parseHealth(new Blob([xml]).stream(), xml.length);
  const w = (r) => (r.recs || r).filter((x) => x.k === 'weight').map((x) => [x.d, x.kg, x.fat && Math.round(x.fat * 10) / 10]);
  assert.deepEqual(w(apple), [['2026-12-01', 71.3, 21.4]]);
  const opt = { today: '2026-12-23', now: '09:00' };
  assert.deepEqual(w(I.readPaste('日期,体重,体脂率\n2026-12-01,71.3,21.4\n2026-12-02,71.1,', opt)), [['2026-12-01', 71.3, 21.4], ['2026-12-02', 71.1, undefined]]);
  assert.deepEqual(w(fromNotes('## 2026-12-03（周四）\n- 晨重：71.2 kg\n- 体脂率：21.5%\n## 2026-12-04（周五）\n- 体重：71 kg\n- 目标体脂率 15%', '2026-12-23')), [['2026-12-03', 71.2, 21.5], ['2026-12-04', 71, undefined]]);
  assert.deepEqual(w(I.readPaste('今早体重71.2公斤，体脂21.5%', opt)), [['2026-12-23', 71.2, 21.5]]);
  assert.deepEqual(I.readPaste('体脂 21.5%', opt).miss.map((x) => x.why), ['体脂率要和当天的体重一起写']);
});

test('同一天体重一样、后来补了体脂率：自动补上，不算对不上，也不会多一条', () => {
  const s = S.emptyState(), d = '2026-12-01', src = (fat) => [{ name: 'a', recs: [{ d, k: 'weight', t: '07:00', kg: 71.3, ...(fat && { fat }) }], bad: [] }];
  s.recs = [S.cleanRec({ d, k: 'weight', t: '07:00', kg: 71.3 })];
  const one = S.bookBatch(s, src(21.4), {});
  assert.deepEqual([one.plan.clashes.length, one.next.recs.length, one.next.recs[0].fat], [0, 1, 21.4]);
  const two = S.bookBatch(one.next, src(), {});
  assert.deepEqual([two.plan.clashes.length, two.next.recs.length, two.next.recs[0].fat], [0, 1, 21.4], '再丢没写体脂率的旧文件，不会把它冲掉');
  assert.equal(S.bookBatch(one.next, src(23), {}).plan.clashes.length, 1);
  assert.equal(S.cleanState(JSON.parse(JSON.stringify(one.next))).recs[0].fat, 21.4, '刷新后还在');
});

test('新目标存得住，不认识的目标按保持体重算', () => {
  const p = { name: '甲', sex: 'm', birthYear: 1996, cm: 175, startKg: 70, startDate: '2026-12-01', activity: 1.2 };
  const goal = (g) => S.cleanState({ ...S.emptyState(), profile: { ...p, goal: g } }).profile.goal;
  assert.deepEqual(['cut', 'recomp', 'bulk', 'keep', 'perform', 'xx', 'toString'].map(goal), ['cut', 'recomp', 'bulk', 'keep', 'perform', 'keep', 'keep']);
});

test('训练月记：说明、计划、分到两边的次数都不另算一组，杆和片加起来算', () => {
  const read = (body) => {
    const r = fromNotes(`## 2026-02-10（周二）变向＋单腿\n### 实际完成\n${body}`, '2026-02-20'), m = new Map();
    for (const x of r.recs) { const k = [x.liftName, x.sec ? x.sec + '秒' : `${x.kg}×${x.reps}`, x.bw && '自重', x.side && '每侧'].filter(Boolean).join(' '); m.set(k, (m.get(k) || 0) + 1); }
    return { got: [...m].map(([k, n]) => `${k} ${n}组`), lines: r.lines };
  };
  const all = read(`一、变向（两个动作都是 4 组，左右各 3 次，每组共 6 次）
1. 跳箱落地站稳：4 组 × 6 次，落地别晃，左右脚换着先跨，各 3 次。
2. 侧跳＋垫步换脚：4 组 × 每只脚 3 次（替换 90° 变向）。先往外跳，站稳以后垫一步，再跳回来。
二、单腿
3. 地雷管侧向分腿蹲：20kg 杆＋5kg 片，2 组 × 每侧 8 次。
4. 地雷管后撤分腿蹲（向后撤步，杆在身体正面）：20kg 杆＋5kg 片，2 组 × 每侧 8 次。
   （3、4 替换箱上单腿蹲）
5. 屈膝提踵（双脚）：腿举器械，3 组 × 15 次，片重每边约 15kg、共约 30kg（器械本身多重没算）。
6. 哥本哈根平板：3 组 × 每侧 20 秒（计划 10 秒）。
三、上坡冲刺
7. 10 km/h、坡度 6%，20 秒冲／40 秒走，5 轮（按计划）。`);
  assert.deepEqual(all, { got: ['跳箱落地站稳 0×6 4组', '侧跳＋垫步换脚 0×3 每侧 4组', '地雷管侧向分腿蹲 25×8 每侧 2组', '地雷管后撤分腿蹲 25×8 每侧 2组', '屈膝提踵 30×15 3组', '哥本哈根支撑 20秒 每侧 3组', '上坡冲刺 20秒 5组'], lines: [] });
  const one = (s) => read('- 深蹲 60kg 1×5\n- ' + s);
  assert.deepEqual(one('杠铃卧推：20kg 杆＋每边 15kg 片，3×8').got[1], '杠铃卧推 50×8 3组');
  assert.deepEqual(one('器械划船 22.5kg/边 4×9').got[1], '器械划船 22.5×9 4组', '器械一边的重量不是每侧的次数');
  assert.deepEqual(one('单臂推举：14kg，每边 9 个，3 组。').got[1], '单臂推举 14×9 每侧 3组');
  assert.deepEqual(one('单臂推举：14kg，3 组 × 每侧 9 次').got[1], '单臂推举 14×9 每侧 3组', '“3 组”的 3 不是次数');
  // 停几秒、放几秒是怎么做，不另算一组；只写了停多久的，停就是做的量
  for (const s of ['推举 27.5kg 4×7，顶端停 2 秒', '推举 27.5kg 4×7（每次停两秒）', '推举（顶端停 2 秒）：27.5kg 4×7', '推举：顶端停 2 秒，27.5kg 4×7', '推举 27.5kg 4×7，下放 3 秒；最后一次停 10 秒', '推举 27.5kg 4×7，顶峰 2 秒', '推举 27.5kg 7/7/7/7，每次停一秒'])
    assert.deepEqual(one(s), { got: ['深蹲 60×5 1组', '推举 27.5×7 4组'], lines: [] }, s);
  assert.deepEqual(one('跳箱落地站稳：3 组 × 4 次，落地停 2 秒').got[1], '跳箱落地站稳 0×4 3组');
  assert.deepEqual(one('平板支撑 3 组×50 秒，最后停 5 秒').got.slice(1), ['平板支撑 50秒 3组']);
  assert.deepEqual(one('哥本哈根平板 3 组，每侧停 25 秒').got.slice(1), ['哥本哈根支撑 25秒 每侧 3组']);
  assert.deepEqual(one('足弓收紧 35 秒 3 组，每次停两秒').got.slice(1), ['足弓收紧 35秒 每侧 3组']); // 名字里就带“收紧”
  // 写在后面的“每侧”也算；后面跟着重量的，是器械一边的重量
  for (const s of ['推举 27.5kg 4×7 每侧', '推举 27.5kg 4×7（每侧）', '推举 27.5kg 4 组×7 次/侧', '推举 27.5kg 4×每侧 7']) assert.deepEqual(one(s).got.slice(1), ['推举 27.5×7 每侧 4组'], s);
  assert.deepEqual(one('推举 27.5kg 4×7（每侧 5kg 片）').got.slice(1), ['推举 27.5×7 4组']);
  // “每侧”不进名字，TRX 的 X 不是乘号；杠铃的“每侧”是一边的片重，名字留着，不当总重
  for (const s of ['侧平举 每侧 7kg 4×13', '侧平举（每边 7kg）4×13', '侧平举 4 组 每边 7kg×13', '侧平举 4 组 7kg×13']) assert.deepEqual(one(s).got.slice(1), ['侧平举 7×13 4组'], s);
  assert.deepEqual(one('TRX深蹲 9kg 4x11').got.slice(1), ['TRX深蹲 9×11 4组']);
  assert.deepEqual(one('卧推 每侧 17.5kg 4×7').got.slice(1), ['卧推每侧 17.5×7 4组']);
  assert.deepEqual(one('卧推 45kg 4 组，底部停 2 秒').got.slice(1), []); // 没写次数的不猜
  // 只写了保持多久的，没写“每次”的
  for (const s of ['平板支撑 4 组，每组保持 55 秒', '平板支撑 4 次 55 秒', '平板支撑 55 秒 4 次']) assert.deepEqual(one(s).got.slice(1), ['平板支撑 55秒 4组'], s);
  // 按时间、距离练的，几次就是几组
  for (const s of ['上坡冲刺 7 次，每次 9 秒', '上坡冲刺：7 次，每次 9 秒，间歇 50 秒', '上坡冲刺 9 秒×7 次']) assert.deepEqual(one(s).got.slice(1), ['上坡冲刺 9秒 7组'], s);
  assert.deepEqual(one('农夫行走 22kg 3 次，每次 35 米').got.length, 2);
  // 真没说清的照旧不猜，列出来给用户看
  for (const s of ['哥本哈根平板 2 组 × 20 秒（计划）', '哑铃卧推 20kg 3×10。最后两组重量记不清', '药球砸地 3 轮，每轮 20 秒到力竭，计划外'])
    assert.deepEqual([one(s).got.length, one(s).lines.length], [1, 1], s);
  assert.deepEqual(read('- 深蹲 60kg 1×5\n三、拉伸和放松\n- 20 秒，3 轮').lines, ['20 秒，3 轮'], '小标题不是动作，也不能悄悄丢掉');
});

test('冲刺的速度、坡度、组间走多久都记下来；计划的、没说清是哪一组的不猜', () => {
  const read = (line, head = '三、上坡冲刺') => fromNotes(`## 2026-02-10 腿\n### 实际完成\n- 深蹲 60kg 1×5\n${head}\n${line}`, '2026-02-20').recs.slice(1).map((r) => [r.liftName, r.sec || r.m, r.kmh, r.inc, r.rest].join(' '));
  const n = (k, s) => Array(k).fill(s);
  assert.deepEqual(read('4. 10 km/h、坡度 6%，20 秒冲／40 秒走，5 轮（按计划）。'), n(5, '上坡冲刺 20 10 6 40'));
  assert.deepEqual(read('4. 20 秒冲／40 秒走，5 轮。', '三、上坡冲刺（坡度 6%，10 公里/小时）'), n(5, '上坡冲刺 20 10 6 40'), '写在小标题里的也算');
  assert.deepEqual(read('- 上坡冲刺：坡度 6%，20 秒冲／1 分钟走，5 轮，第 1–4 轮 10 km/h，第 5 轮 11.5 km/h', ''), [...n(4, '上坡冲刺 20 10 6 60'), '上坡冲刺 20 11.5 6 60'], '每一轮的速度分开记');
  assert.deepEqual(read('- 跑步机冲刺 20 秒 6 组，前 4 组 14km/h，后 2 组 15 km/h，组间休息 90 秒', ''), [...n(4, '跑步机冲刺 20 14  90'), ...n(2, '跑步机冲刺 20 15  90')]);
  assert.deepEqual(read('4. 坡度 6%，20 秒冲／40 秒走，5 轮（计划 12 km/h）。'), n(5, '上坡冲刺 20  6 40'), '计划的速度不是跑出来的');
  assert.deepEqual(read('- 上坡冲刺 20 秒 3 组，10 km/h，12 km/h', ''), n(3, '上坡冲刺 20   '), '两个速度分不清是哪一组的');
  assert.deepEqual(read('- 平板支撑 60 秒 2 组', ''), n(2, '平板支撑 60   '));
  assert.equal(fromNotes('## 2026-02-10 腿\n### 实际完成\n- 深蹲 60kg 3×5，组间休息 90 秒', '2026-02-20').recs.some((r) => 'rest' in r), false, '按次数做的不带这几样');
});
