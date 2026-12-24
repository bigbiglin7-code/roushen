// 随手写的一段话 → 记录。全部是编造的内容。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromChat, FORMAT, ASK_AI } from '../js/import-chat.js';
import { readPaste } from '../js/importers.js';
import * as S from '../js/store.js';

const today = '2026-12-22', known = { lifts: S.emptyState().lifts, sports: [], foods: [], kg: 70 };
const read = (s, o) => fromChat(s, { today, now: '15:00', known, ...o });
// 一条记录写成一行，几组一样的并起来
const line = (r) => ({ set: () => `${r.liftName} ${r.kg}kg ${r.sec ? r.sec + '秒' : r.m ? r.m + '米' : r.reps + '次'}`, food: () => `${r.name} ${r.kcal}`, weight: () => `体重 ${r.kg}`, sleep: () => `睡 ${r.bed}-${r.up}`, cardio: () => `${r.name} ${r.min}分` })[r.k]();
const lines = (r) => { const m = new Map(); for (const x of r.recs) m.set(line(x), (m.get(line(x)) || 0) + 1); return [...m].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).sort(); };
const same = (s, want, o) => assert.deepEqual(lines(read(s, o)), want.slice().sort(), s);

test('一段话里混着写，各归各类', () => {
  const r = read('昨晚12点睡7点起，体重70.5\n早上两个包子一杯豆浆，中午牛肉面\n农夫行走24kg 40米4组，平板支撑1分钟3组\n晚上快走40分钟');
  assert.deepEqual(lines(r), ['体重 70.5', '包子×2 460', '农夫行走 24kg 40米 ×4', '平板支撑 0kg 60秒 ×3', '快走 40分', '牛肉面 620', '睡 00:00-07:00', '豆浆 90'].sort());
  assert.deepEqual([r.miss, r.asks], [[], []]);
  assert.ok(r.recs.filter((x) => x.k === 'food').every((x) => x.est), '没写热量的标成估算');
});

test('给其他 AI 的格式说明，自己要能一字不差读回来', () => {
  const r = read(FORMAT);
  assert.deepEqual([r.miss, r.asks], [[], []]);
  assert.deepEqual(new Set(r.recs.map((x) => x.d)), new Set(['2026-12-20']));
  assert.deepEqual(lines(r), ['体重 70.5', '包子、豆浆 420', '牛肉面 620', '深蹲 100kg 5次 ×5', '农夫行走 24kg 40米 ×4', '平板支撑 0kg 60秒 ×3', '上坡冲刺 0kg 20秒 ×5', '死虫 0kg 10次 ×3', '跑步 30分', '睡 23:40-07:10'].sort());
  assert.ok(ASK_AI.includes(FORMAT));
});

test('训练的各种写法', () => {
  same('深蹲 100kg，5组，每组5次', ['深蹲 100kg 5次 ×5']);
  same('深蹲 60×8 80×5 100×3×5', ['深蹲 60kg 8次', '深蹲 80kg 5次', '深蹲 100kg 5次 ×3']);
  same('做了3组12次的壶铃摆荡16kg和50个俯卧撑', ['壶铃摆荡 16kg 12次 ×3', '俯卧撑 0kg 50次']);
  same('引体向上 辅助12.5kg 3x8，双杠 自重 10/8', ['引体向上 -12.5kg 8次 ×3', '双杠臂屈伸 0kg 10次', '双杠臂屈伸 0kg 8次']);
  same('Bench press 60kg 5x5\nPlank 3x60s', ['卧推 60kg 5次 ×5', '平板支撑 0kg 60秒 ×3']);
  same('沙袋扛走 30kg 20米 3趟，熊爬20米3趟', ['沙袋扛走 30kg 20米 ×3', '熊爬 0kg 20米 ×3']);
  same('核心循环 3轮：死虫每侧10次，平板支撑40秒', ['死虫 0kg 10次 ×3', '平板支撑 0kg 40秒 ×3']);
  same('卧推 60kg 12次 4组 组间休息90秒 RPE8', ['卧推 60kg 12次 ×4']);
  assert.equal(read('单腿硬拉 12kg 每侧10次 3组').recs[0].side, true);
});

test('没听过的运动也收，工作通勤不算', () => {
  same('晚上滑板40分钟，练了一小时背', ['滑板 40分', '力量训练 60分']);
  same('通勤40分钟，工作8小时', []);
  same('周日 踢球两场 第一场60分钟 第二场50分钟', ['足球 60分', '足球 50分']);
  const r = read('跑步30分钟，消耗300千卡');
  assert.deepEqual([r.recs.length, r.recs[0].kcal], [1, 300], '消耗是运动的，不能当成吃进去的');
});

test('吃的：估得出就标估，估不出就问，不瞎编', () => {
  const r = read('午饭公司聚餐吃了湘菜，喝了瓶可乐');
  assert.deepEqual([lines(r), r.asks.map((x) => x.name)], [['可乐 140'], ['湘菜']]);
  same('早餐320 午餐560 晚餐480', ['早餐 320', '午餐 560', '晚餐 480']);
  same('- 早餐（08:20）：全麦面包2片、煎蛋1个 —— 约320千卡\n全天合计：约320千卡，蛋白质约20g', ['全麦面包、煎蛋 320']);
  same('喝了 500ml 牛奶', ['牛奶 320']);
});

test('闲话、计划、没写清的都不入账，带数字的要说明原因', () => {
  same('好的，已经帮你记录！今天训练很棒，继续加油，效果不错', []);
  const plan = read('计划明天深蹲5×5'), range = read('卧推 80kg 4组 8-12次'), vague = read('卧推 做了几组');
  for (const r of [plan, range, vague]) { assert.equal(r.recs.length, 0); assert.equal(r.miss.length, 1); assert.ok(r.miss[0].why); }
  // 带数字的句子，要么成了记录，要么退回来
  for (const s of ['通勤40分钟', '步行3楼', '7788', '楼下老王 45 度角']) { const r = read(s); assert.ok(r.recs.length || r.asks.length || r.miss.length, s); }
});

test('日期：写了的按写的，没写的算选定那天', () => {
  const d = (s, o) => [...new Set(read(s, o).recs.map((r) => r.d))];
  assert.deepEqual(d('体重70', { day: '2026-12-18', now: null }), ['2026-12-18']);
  assert.deepEqual(d('昨天 体重70'), ['2026-12-21']);
  assert.deepEqual(d('12.20 体重71 早餐面包300大卡'), ['2026-12-20']);
  assert.deepEqual(d('12月20日\n体重 71\n12月21日\n体重 70.8'), ['2026-12-20', '2026-12-21']);
});

test('粘贴入口：表格和 JSON 没有日期列，算在选定那天', () => {
  const o = { today, day: '2026-12-21', known };
  for (const s of ['食物,热量\n米饭,230\n鸡胸肉,180', '[{"name":"米饭","kcal":230},{"name":"鸡胸肉","kcal":180}]']) {
    const r = readPaste(s, o);
    assert.deepEqual(r.recs.map((x) => [x.d, x.name, x.kcal]), [['2026-12-21', '米饭', 230], ['2026-12-21', '鸡胸肉', 180]], s);
  }
  assert.equal(readPaste('昨晚睡了7小时', o).chat, true);
  assert.equal(readPaste('日期,体重\n2026-12-20,70.1', o).recs[0].d, '2026-12-20');
});

test('月记里的计时、距离不能当成次数', () => {
  const r = readPaste('# 训练记录 2026年12月\n## 12-20\n- 深蹲 100kg 5x5 休息90秒\n- 农夫行走 24kg 40米 4组\n- 平板支撑 60秒 3组', { today });
  assert.equal(r.kind, 'notes');
  assert.deepEqual(lines(r), ['深蹲 100kg 5次 ×5', '农夫行走 24kg 40米 ×4', '平板支撑 0kg 60秒 ×3'].sort());
});

test('很长的文字不会卡住', () => {
  const s = '深蹲 100kg 5次 5组，早餐两个包子一杯豆浆，跑步30分钟\n'.repeat(1500), at = performance.now();
  read(s); read('1'.repeat(20000)); read('一'.repeat(20000)); read('，'.repeat(20000)); read('5x'.repeat(5000)); read(' '.repeat(50000) + '1');
  assert.ok(performance.now() - at < 8000, `用了 ${Math.round(performance.now() - at)} 毫秒`);
});

// ---------- 和已有的账合并 ----------
const book = (...recs) => { const s = S.emptyState(); S.mergeRecs(s, recs); return s; };
const plan = (s, text, o) => { const r = read(text); return S.planImport(s, [{ ...r, kind: 'chat', chat: true }], o); };

test('只写了一顿，不会和当天别的几顿打架；写了同一顿才问', () => {
  const s = book({ d: today, k: 'food', t: '08:00', name: '燕麦', kcal: 300 }, { d: today, k: 'food', t: '12:30', name: '盖饭', kcal: 700 });
  const dinner = plan(s, '晚餐 牛肉面 620千卡');
  assert.deepEqual([dinner.recs.length, dinner.clashes.length], [1, 0]);
  const lunch = plan(s, '午餐 牛肉面 620千卡');
  assert.deepEqual([lunch.recs.length, lunch.clashes.length], [0, 1]);
  const swap = plan(s, '午餐 牛肉面 620千卡', { fallback: 'file' });
  assert.deepEqual([[...swap.drop].map((r) => r.name), swap.recs.map((r) => r.name)], [['盖饭'], ['牛肉面']], '只换那一顿，早餐不动');
});

test('同一段话贴两遍不会记两遍', () => {
  const s = S.emptyState(), text = '昨晚12点睡7点起，体重70.5，午餐牛肉面620千卡，深蹲 100kg 5次 3组，快走40分钟';
  S.applyImport(s, plan(s, text)); const n = s.recs.length;
  assert.equal(n, 7);
  assert.equal(plan(s, text).recs.length, 0);
});

test('每条读到的记录只归一类，加起来等于总数', () => {
  const s = book({ d: today, k: 'food', t: '12:30', name: '盖饭', kcal: 700 }, { d: today, k: 'weight', t: '07:30', kg: 71 });
  const text = '体重70.5，午餐牛肉面620千卡，晚餐米饭，深蹲 100kg 5次 3组，跑步30分钟';
  for (const fallback of ['keep', 'file', 'both']) {
    const p = plan(s, text, { fallback });
    assert.equal(p.recs.length + p.skipped + p.overlap + p.clash + p.outside + p.invalid, read(text).recs.length, fallback);
  }
});

test('没见过的动作名不会算到前一个动作头上', () => {
  same('实力推 32.5kg 4×6、绕肩 5kg×15、7.5kg×15×2', ['实力推 32.5kg 6次 ×4', '绕肩 5kg 15次', '绕肩 7.5kg 15次 ×2']);
  same('卧推 60kg 3×8、摇头晃 5kg 3×10', ['卧推 60kg 8次 ×3', ...lines(read('摇头晃 5kg 3×10'))]);
  same('帕洛夫推（快拉慢放）12kg 3×11', ['帕洛夫推 12kg 11次 ×3']);
});

test('训练里的说明不另算一组，杆加片、写在最后的重量都认', () => {
  same('跳箱落地站稳：4 组 × 6 次，落地别晃，左右脚换着先跨，各 3 次', ['跳箱落地站稳 0kg 6次 ×4']);
  same('地雷管后撤分腿蹲（向后撤步，杆在身体正面）：20kg 杆＋5kg 片，2 组 × 每只脚 8 次', ['地雷管后撤分腿蹲 25kg 8次 ×2']);
  same('屈膝提踵（双脚）：腿举器械，3 组 × 15 次，片重每边约 15kg、共约 30kg', ['屈膝提踵 30kg 15次 ×3']);
  same('哥本哈根平板：3 组 × 每侧 20 秒（计划 10 秒）', ['哥本哈根支撑 0kg 20秒 ×3']);
  same('上坡冲刺：10 km/h、坡度 6%，20 秒冲／40 秒走，5 轮（按计划）', ['上坡冲刺 0kg 20秒 ×5']);
  same('深蹲 3组×10次，100kg', ['深蹲 100kg 10次 ×3']);
  // 停几秒、放几秒是怎么做，不另算一组
  for (const s of ['深蹲 55kg 3×9，底部停 2 秒', '深蹲 55kg 3×9 底部停两秒', '深蹲（底部停 2 秒）55kg 3×9', '深蹲底部停 2 秒 55kg 3×9', '深蹲停 2 秒，55kg 3×9', '深蹲 55kg 3×9，蹲到底停 2 秒再起', '深蹲 55kg 3 组×9 次每次停 1–2 秒', '深蹲 55kg 3×9，下放 3 秒，最后一次停 10 秒', '深蹲 55kg 3×9，组间停 90 秒']) same(s, ['深蹲 55kg 9次 ×3']);
  same('俯卧撑 3 组×14 次，每次停 3 秒', ['俯卧撑 0kg 14次 ×3']);
  same('上坡冲刺 25 秒 4 组，中间停 50 秒', ['上坡冲刺 0kg 25秒 ×4']);
  // 只写了停多久的，停就是做的量；后面另起一个动作的也照旧记
  same('哥本哈根平板 3 组 每侧停 25 秒', ['哥本哈根支撑 0kg 25秒 ×3']);
  same('俯卧撑 3×14，平板支撑停 45 秒', ['俯卧撑 0kg 14次 ×3', '平板支撑 0kg 45秒']);
  same('俯卧撑 3×14，平板支撑 45 秒 2 组', ['俯卧撑 0kg 14次 ×3', '平板支撑 0kg 45秒 ×2']);
  // 每侧夹在乘号后面，也是几组几次；按时间、距离练的，几次就是几组
  for (const s of ['侧平举 7kg 4×每侧 13', '侧平举 7kg 4×每边13个', '侧平举 7kg 4×13 每侧']) same(s, ['侧平举 7kg 13次 ×4']);
  same('死虫 4×每侧 11', ['死虫 0kg 11次 ×4']);
  for (const s of ['上坡冲刺 7 次，每次 9 秒', '上坡冲刺 7 次 每次跑 9 秒，间歇 50 秒', '上坡冲刺 9 秒×7 次']) same(s, ['上坡冲刺 0kg 9秒 ×7']);
  same('折返跑 7 次，每次 35 米', ['折返跑 0kg 35米 ×7']);
  same('L坐 4 次，每次 9 秒', ['L坐 0kg 9秒 ×4']);
  for (const s of ['平板支撑 4 组，每组保持 55 秒', '平板支撑 4 次 55 秒', '平板支撑 55 秒 4 次']) same(s, ['平板支撑 0kg 55秒 ×4']);
  same('战绳 35 秒 45 次', ['战绳 0kg 35秒', '战绳 0kg 45次']); // 半分钟甩了几十下，不是几十组
  same('平板支撑 4 次，每次保持 55 秒', ['平板支撑 0kg 55秒 ×4']);
  same('上坡冲刺 2 组，每组 5 次，每次 9 秒', ['上坡冲刺 0kg 9秒 ×10']);
  same('俯卧撑 14 次，每次 3 秒', ['俯卧撑 0kg 14次']); // 按次数练的，每次几秒是快慢
  assert.ok(read('地雷管侧向分腿蹲：20kg 杆＋5kg 片，2 组 × 每侧 8 次').recs.every((r) => r.side && !r.bw));
  // 计划和范围照旧不记
  for (const s of ['平板支撑 2 组 × 30 秒（计划）', '明天深蹲 100kg 5×5（按计划）', '晚餐 牛肉面（计划 700 千卡）']) assert.deepEqual([read(s).recs.length, read(s).miss.length], [0, 1], s);
  // 一长串空格、数字不能卡住
  const at = performance.now(); for (const s of ['蹲' + ' '.repeat(30000) + '：3组', '1 '.repeat(8000), '10次，'.repeat(4000), '每侧5次，'.repeat(4000), '20kg杆+'.repeat(4000), '3×8，' + '底部停2秒，'.repeat(4000), '3×8底部停2秒' + '\t'.repeat(30000) + '。', '3×8，' + '停'.repeat(30000), '冲刺' + '6次，每次8秒，'.repeat(4000), '3×每侧' + ' '.repeat(30000)]) read(s);
  assert.ok(performance.now() - at < 4000, `用了 ${Math.round(performance.now() - at)} 毫秒`);
});

test('随手写的冲刺也记速度、坡度、间歇；一句里有两个动作时分不清是谁的，不记', () => {
  const how = (s) => read(s).recs.filter((r) => r.k === 'set').map((r) => [r.liftName, r.sec || r.m, r.kmh, r.inc, r.rest].join(' '));
  assert.deepEqual(how('上坡冲刺 20秒 3组 10km/h 坡度6% 间歇40秒'), Array(3).fill('上坡冲刺 20 10 6 40'));
  assert.deepEqual(how('时速 9.5 公里 上坡冲刺 45 秒 2 组 6%坡'), Array(2).fill('上坡冲刺 45 9.5 6 '));
  assert.deepEqual(how('原地冲刺 20 秒 2 组 10–12 km/h'), Array(2).fill('原地冲刺 20   '), '写成范围的不猜，也不当成另一组');
  assert.deepEqual(how('上坡冲刺 20 秒 1 组 10 km/h，平板支撑 60 秒 1 组'), ['上坡冲刺 20   ', '平板支撑 60   ']);
  assert.deepEqual(how('上坡冲刺 20秒 2组 10km/h\n平板支撑 60秒 1组'), ['上坡冲刺 20 10  ', '上坡冲刺 20 10  ', '平板支撑 60   ']);
});
