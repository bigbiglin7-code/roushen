import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';
import * as V from '../js/pages.js';
import { say, DIRTY, LINES } from '../js/roast.js';
import { toStr } from '../js/ui.js';
import { fromNotes } from '../js/import-notes.js';
import { fromTable } from '../js/importers.js';
import { folderIds, scriptUrl, scriptFor, readCloud, fetchCloud } from '../js/cloud.js';

const today = '2026-02-20', ID = 'abcDEF_123-abcDEF_123-abcDEF', known = { lifts: [], sports: [], foods: [], kg: 70 };
const meals = (rows, d = '2026-02-10') => `### ${d}（周二）\n| 餐 | 内容 | 热量 | 蛋白 | 脂肪 |\n|---|---|---|---|---|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n`;
const food = (text) => ({ name: '饮食睡眠/2026-02.md', text: `# 饮食与睡眠 2026 年 2 月\n${text}` });
const gym = (text) => ({ name: '训练/2026-02.md', text: `# 训练记录 2026 年 2 月\n## 2026-02-10 背\n### 实际完成\n${text}` });
const read = (...files) => readCloud(files, { today, known });
const account = (recs = []) => {
  const s = S.emptyState(); s.profile = { name: '测试', sex: 'm', birthYear: 1996, cm: 175, startKg: 70, targetKg: null, goal: 'recomp', activity: 1.2, startDate: '2026-02-01' };
  s.recs = recs.map((r, i) => S.cleanRec({ id: 'r' + i, d: '2026-02-10', ...r })); return s;
};
const book = (s, src, opts) => { const r = S.bookCloud(s, src, { to: today, ...opts }); return { ...r, next: S.cleanState(JSON.parse(JSON.stringify(r.next))) }; };
const again = (s, src, opts) => S.planCloud(s, src, { to: today, ...opts });
const count = (p) => [p.added.length, p.changed.length, p.removed.length, p.clashes.length];
const DAY = [['早餐（08:10 吃完）', '牛奶燕麦 1 碗', '约 320 kcal', '约 14 g', ''], ['午餐（12:20 吃完）', '黄焖鸡米饭 1 份', '700 kcal', '38.5 g', ''], ['晚餐（19:00 吃完）', '清蒸鱼 1 条', '420 kcal', '45 g', '']];

test('脚本只交出指定文件夹里的文字文件，回收站和别的格式不要', () => {
  const asked = [], file = (n, text, trashed) => ({ getName: () => n, isTrashed: () => !!trashed, getMimeType: () => (/\.|图/.test(n) ? 'x' : 'application/vnd.google-apps.document'), getId: () => 'doc1', getBlob: () => ({ getDataAsString: () => text }) });
  const run = (docs) => {
    const list = [file('2026-02.md', '# 二月'), file('旧的.md', '不要', true), file('截图.png', ''), file('随手记', '')], box = {
      DriveApp: { getFolderById: (id) => { asked.push(id); let i = 0; return { getName: () => '训练', getFiles: () => ({ hasNext: () => i < list.length, next: () => list[i++] }) }; } },
      ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => t }) },
      UrlFetchApp: { fetch: () => ({ getContentText: () => '# 文档' }) }, ScriptApp: { getOAuthToken: () => '' },
    };
    return JSON.parse(vm.runInNewContext(scriptFor([ID], docs) + '\ndoGet();', box));
  };
  assert.deepEqual(run(false), { files: [{ name: '训练/2026-02.md', text: '# 二月' }], skipped: ['训练/截图.png', '训练/随手记'] });
  assert.deepEqual(run(true).files.map((f) => f.name), ['训练/2026-02.md', '训练/随手记']);
  assert.deepEqual([...new Set(asked)], [ID]);
  assert.doesNotMatch(scriptFor([ID]), /UrlFetchApp|ScriptApp/); // 用不上的权限不要
});

test('认得出文件夹链接和部署网址，别的不要', () => {
  assert.deepEqual(folderIds(`https://drive.google.com/drive/folders/${ID}?usp=sharing\nhttps://drive.google.com/drive/u/0/folders/${ID}2\n${ID}`), [ID, ID + '2']);
  assert.deepEqual(folderIds(`https://docs.google.com/document/d/${ID}/edit 随便写的`), []);
  const url = `https://script.google.com/macros/s/${ID}/exec`;
  assert.equal(scriptUrl(` 网址 ${url} `), url);
  for (const bad of [`https://script.google.com/macros/s/${ID}/dev`, `https://evil.example/macros/s/${ID}/exec`, 'https://script.google.com/home']) assert.equal(scriptUrl(bad), '');
});

test('读不到时说清楚是网络、权限还是内容不对', async () => {
  const real = globalThis.fetch, url = `https://script.google.com/macros/s/${ID}/exec`, on = (f) => { globalThis.fetch = async (u) => f(u); }, body = (s) => ({ text: async () => s });
  try {
    on(() => { throw new TypeError('x'); }); await assert.rejects(fetchCloud(url), /代理/);
    on((u) => { if (u === url) throw new TypeError('x'); return body(''); }); await assert.rejects(fetchCloud(url), /任何人/);
    on(() => body('<html>登录')); await assert.rejects(fetchCloud(url), /不是月记/);
    on(() => body('{"error":"找不到文件夹"}')); await assert.rejects(fetchCloud(url), /找不到文件夹/);
    on(() => body('{"files":[],"skipped":["训练/随手记"]}')); await assert.rejects(fetchCloud(url), /谷歌文档/);
    on(() => body('{"files":[{"name":"训练/a.md","text":"x"}]}')); assert.equal((await fetchCloud(url)).length, 1);
  } finally { globalThis.fetch = real; }
});

test('云端改了、删了、加了，这里跟着变；手动记的不动；能整批撤回', () => {
  const s = account([{ k: 'food', t: '15:30', name: '香蕉', kcal: 105 }]);
  const a = book(s, read(food(meals(DAY)), gym('- 高位下拉：50kg×10×3')));
  assert.deepEqual(count(a.plan), [6, 0, 0, 0]);
  assert.equal(a.next.recs.filter((r) => r.cl).length, 6); assert.equal(a.next.recs.find((r) => r.name === '香蕉').cl, undefined);
  assert.deepEqual(count(again(a.next, read(food(meals(DAY)), gym('- 高位下拉：50kg×10×3')))), [0, 0, 0, 0]);
  const later = [DAY[0], ['午餐（12:20 吃完）', '黄焖鸡米饭 1 份', '820 kcal', '40 g', ''], ['下午加餐（16:40 吃完）', '酸奶 1 杯', '150 kcal', '5 g', '']];
  const b = book(a.next, read(food(meals(later)), gym('- 高位下拉：50kg×10×2')));
  assert.deepEqual(count(b.plan), [1, 1, 2, 0]);
  assert.deepEqual([b.plan.changed[0].from.kcal, b.plan.changed[0].e.r.kcal], [700, 820]);
  assert.equal(b.next.recs.find((r) => r.kcal === 820).id, a.next.recs.find((r) => r.kcal === 700).id); // 还是同一条
  assert.deepEqual(b.next.recs.filter((r) => r.k === 'food').map((r) => r.name).sort(), ['牛奶燕麦', '酸奶', '香蕉', '黄焖鸡米饭'].sort());
  const flat = (x) => x.recs.map((r) => JSON.stringify(r)).sort();
  assert.deepEqual(flat(S.unbatch(b.next, b.batch)), flat(a.next));
});

test('读不出来的那份、和这次没出现的文件，原来的记录都留着', () => {
  const a = book(account(), read(food(meals(DAY)), gym('- 高位下拉：50kg×10×3'))), n = a.next.recs.length;
  assert.deepEqual(count(again(a.next, read(food('写坏了'), gym('- 高位下拉：50kg×10×3')))), [0, 0, 0, 0]);
  assert.equal(book(a.next, read(gym('- 高位下拉：50kg×10×3'))).next.recs.length, n);
  const moved = book(a.next, read({ ...food(meals(DAY)), name: '月记/2026-02.md' }, gym('- 高位下拉：50kg×10×3'))); // 文件改了名
  assert.equal(moved.next.recs.length, n); assert.ok(moved.next.recs.some((r) => r.cl === '月记/2026-02.md'));
});

test('一份月记被盖成只剩一天，旧记录和说明先留着；说了是自己删的才去掉', () => {
  const eat = (d, kcal) => `### 2026-02-${d}（周二）\n| 餐 | 内容 | 热量 |\n|---|---|---|\n| 早餐 | 燕麦 1 碗 | ${kcal} kcal |\n| 午餐 | 盖饭 1 份 | ${kcal + 300} kcal |\n`;
  const full = read(food(['01', '02', '03', '04', '05', '06'].map((d, i) => eat(d, 300 + i)).join('\n')), gym('- 高位下拉：50kg×10×40')), a = book(account(), full).next, cl = '饮食睡眠/2026-02.md';
  a.notes = [{ d: '2026-02-01', part: '饮食', data: ['活动 510 kcal'], said: [], cl }]; const s = S.cleanState(a); assert.equal(s.recs.length, 22);
  const one = read(food(eat('07', 400)), gym('- 高位下拉：50kg×10×40')), r = book(s, one); // 只少了 12 条，照总数那条线是不会问的
  assert.deepEqual([count(r.plan), r.plan.kept], [[2, 0, 0, 0], [{ name: cl, n: 12, days: 6 }]]);
  assert.equal(r.next.recs.length, 24); assert.equal(r.next.notes.length, 1);
  assert.deepEqual(count(again(r.next, one)), [0, 0, 0, 0]); assert.equal(again(r.next, one).kept.length, 1); // 没补回去之前，每次都提醒
  const back = again(r.next, read(food([...['01', '02', '03', '04', '05', '06'].map((d, i) => eat(d, 300 + i)), eat('07', 400)].join('\n')), gym('- 高位下拉：50kg×10×40')));
  assert.deepEqual([count(back), back.kept], [[0, 0, 0, 0], []]); // 补回去以后什么都不多不少
  const gone = book(s, one, { gone: true }); assert.deepEqual([count(gone.plan), gone.next.recs.length, gone.next.notes.length], [[2, 0, 12, 0], 12, 0]);
  assert.deepEqual(again(s, read(food(['01', '02', '03', '04'].map((d, i) => eat(d, 300 + i)).join('\n')), gym('- 高位下拉：50kg×10×40'))).kept, []); // 只删了两天，照删
});

test('以前导入过的认得出来，从此跟着云端，蛋白质补上', () => {
  const s = account(); S.mergeRecs(s, read(food(meals(DAY)))[0].recs.map(({ prot, ...r }) => r));
  const { next, plan } = book(s, read(food(meals(DAY))));
  assert.deepEqual(count(plan), [0, 0, 0, 0]); assert.equal(plan.met.length, 3); assert.equal(next.recs.length, 3);
  assert.deepEqual(next.recs.map((r) => r.prot).sort(), [14, 38.5, 45]); assert.ok(next.recs.every((r) => r.cl));
  assert.deepEqual(next.recs.map((r) => r.id).sort(), s.recs.map((r) => r.id).sort());
});

test('在这里改过、撤掉的那条，以后更新不再动它', () => {
  const src = () => read(food(meals(DAY)), gym('- 高位下拉：50kg×10×3')), s = book(account(), src()).next;
  const lunch = s.recs.find((r) => r.kcal === 700), set = s.recs.find((r) => r.k === 'set'), pass = [S.passKey(s, lunch), S.passKey(s, set)];
  const { cl, ...mine } = { ...lunch, kcal: 650 };
  s.recs = s.recs.filter((r) => r !== lunch && r !== set).concat(mine); s.settings.cloud.pass = pass;
  const p = again(S.cleanState(s), src(), { pass });
  assert.deepEqual(count(p), [0, 0, 0, 0]); assert.equal(p.entries.filter((e) => e.mine).length, 2);
  // 动作后来改了名，去掉的那组也不会回来
  const l = s.lifts.find((x) => x.id === set.lift); l.alias = [l.name]; l.name = '我的下拉';
  assert.deepEqual(count(again(S.cleanState(s), src(), { pass })), [0, 0, 0, 0]);
});

test('手动记了同一顿：数字一样不重复，不一样才问；选过就记住，内容变了再问', () => {
  const same = account([{ k: 'food', t: '12:41', name: '黄焖鸡米饭', kcal: 700 }]);
  assert.deepEqual(count(again(same, read(food(meals(DAY))))), [2, 0, 0, 0]);
  const s = account([{ k: 'food', t: '12:41', name: '盖饭', kcal: 640 }]), p = again(s, read(food(meals(DAY))));
  assert.deepEqual(count(p), [2, 0, 0, 1]); assert.equal(p.clashes[0].choice, 'keep'); // 另外两顿照记
  const choices = { [p.clashes[0].id]: 'file' }, b = book(s, read(food(meals(DAY))), { choices });
  assert.deepEqual(b.next.recs.map((r) => r.kcal).sort(), [320, 420, 700]);
  const [, lunch] = DAY, other = [DAY[0], [lunch[0], lunch[1], '760 kcal', '', ''], DAY[2]];
  assert.notEqual(again(s, read(food(meals(other)))).clashes[0].id, p.clashes[0].id);
  assert.equal(again(s, read(gym('- 高位下拉：50kg×10×3'), food(meals(DAY)))).clashes[0].id, p.clashes[0].id); // 多一份文件不影响
});

test('手机上按组记过的，月记里只写了总数，不重复记', () => {
  const s = account([['18:31'], ['18:35'], ['18:39']].map(([t]) => ({ k: 'set', t, liftName: '高位下拉', lift: 'pull', kg: 50, reps: 10 }))); s.lifts.push({ id: 'pull', name: '高位下拉' });
  assert.deepEqual(count(again(s, read(gym('- 高位下拉：50kg×10×3')))), [0, 0, 0, 0]);
  assert.deepEqual(count(again(s, read(gym('- 高位下拉：50kg×10×4')))), [1, 0, 0, 0]);
});

test('备份不带读取链接；认不得的链接和选项清掉', () => {
  const s = account(), url = `https://script.google.com/macros/s/${ID}/exec`; s.settings.cloud = { url, at: 5, pass: ['["food"]', 3], choices: { a: 'file', b: 'x' } };
  assert.doesNotMatch(S.backupText(s), /script\.google/);
  assert.deepEqual(S.cleanState(s).settings.cloud, { url, at: 5, pass: ['["food"]'], choices: { a: 'file' } });
  assert.equal(S.cleanState({ ...s, settings: { cloud: { url: 'https://evil.example/exec' } } }).settings.cloud.url, '');
});

test('月记和表格里的蛋白质读得出来，写法不清楚的不猜', () => {
  const of = (cell) => fromNotes(food(meals([['午餐（12:20 吃完）', '盖饭 1 份', '600 kcal', cell, '']])).text, today).recs[0].prot;
  assert.deepEqual(['13.6 g', '约 18.4 g 起', '约 140–150 g', '20 + 7.5 g', '约 35 g（先这么记）', '', '未报', '很多'].map(of), [13.6, 18.4, 145, 27.5, 35, undefined, undefined, undefined]);
  const { recs } = fromTable([['日期', '食物', '热量', '蛋白质(g)'], ['2026-02-10', '盖饭', '600', '32'], ['2026-02-11', '盖饭', '600', '']], today);
  assert.deepEqual(S.planImport(account(), [{ recs }]).recs.map((r) => r.prot), [32, undefined]);
});

test('以前导入过、没有蛋白质的，再导一次只补蛋白质', () => {
  const s = account(), { recs } = fromNotes(food(meals(DAY)).text, today); S.mergeRecs(s, recs.map(({ prot, ...r }) => r));
  const { next, plan, batch } = S.bookBatch(s, [{ recs }], {});
  assert.equal(plan.recs.length, 0); assert.deepEqual(next.recs.map((r) => r.prot), [14, 38.5, 45]);
  assert.ok(S.unbatch(next, batch).recs.every((r) => r.prot == null));
});

test('蛋白质占饮食分三成，满分不变；没写的照旧；写得不全不打分', () => {
  const day = (list, more = {}) => { const s = account(list.map((r) => ({ k: 'food', d: '2026-02-19', t: '12:00', ...r }))); Object.assign(s.profile, more.profile); if (more.under) s.days['2026-02-19'] = { under: more.under }; return E.buildMarket(s, today).by.get('2026-02-19'); };
  const q = day([{ name: '饭', kcal: 1 }]).quota, g = E.protGoal(account().profile, 70), max = E.maxPoints('recomp', 'food'), near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ${b}`);
  assert.equal(g, 140); assert.equal(E.protGoal({ ...account().profile, prot: 150 }, 70), 150);
  near(day([{ name: '饭', kcal: q, prot: g }]).parts.food, max);
  near(day([{ name: '饭', kcal: q, prot: g / 2 }]).parts.food, max * 0.85);
  near(day([{ name: '饭', kcal: q }]).parts.food, max);
  assert.equal(day([{ name: '饭', kcal: q - 300 }, { name: '蛋', kcal: 300, prot: 20 }]).protOn, false);
  // 吃得太少：蛋白够了也不多给分，熔断照旧
  near(day([{ name: '鸡胸肉', kcal: 900, prot: 160 }]).parts.food, day([{ name: '鸡胸肉', kcal: 900 }]).parts.food);
  const starved = day([{ name: '鸡胸肉', kcal: 900, prot: 160 }], { under: 'starved' }); assert.equal(starved.fused, true); near(starved.parts.food, -E.FUSE_POINTS);
  const fast = { profile: { fast52: true } }; near(day([{ name: '鸡胸肉', kcal: 1000, prot: 160 }], fast).parts.food, day([{ name: '鸡胸肉', kcal: 1000 }], fast).parts.food);
});

test('去脏字：每个场景都还有话说，一句粗口都没有，也不会因此降到轻的一档', () => {
  const all = { intake: 900, fuse: 1500, sleep: '6 小时', quota: 2000, over: 200, kcal: 600, weeks: 9, lack: 40, prot: 90, food: '炸鸡', idle: 5, no: '3 名', lift: '深蹲', t: '22:10' };
  // 菜名太长、没写时刻的时候，带菜名和时间的句子用不了
  for (const vars of [all, { ...all, food: null, t: null }]) for (const key of Object.keys(LINES)) for (const bmi of [20, 27]) {
    const run = (more) => Array.from({ length: 12 }, (_, i) => say(key, { bmi, seed: 's' + i, ...vars, ...more })), mild = new Set([...run({ heat: 0 }), ...run({ heat: 1 })]);
    const usual = run({}).every((x) => x && (!mild.has(x) || LINES[key][2].includes(x)));
    for (const line of run({ clean: true })) {
      assert.doesNotMatch(line, DIRTY, key);
      if (usual) assert.ok(line && (!mild.has(line) || LINES[key][2].includes(line)), `${key} 降档了：${line}`);
    }
  }
  assert.ok(Array.from({ length: 40 }, (_, i) => say('over.last', { seed: 's' + i })).some((x) => DIRTY.test(x))); // 关着的时候照旧
});

test('交易页能就地改；动作页列出上次每一组；蛋白质没记过就不出现', () => {
  const s = account([{ k: 'food', t: '12:00', name: '盖饭', kcal: 600, prot: 30, cl: 'a.md' }, { k: 'set', t: '18:00', lift: 'squat', kg: 100, reps: 5 }, { k: 'set', t: '18:05', lift: 'squat', kg: 102.5, reps: 3 }]);
  const page = (f, date, more, x = s) => { const m = E.buildMarket(x, today); return toStr(f({ s: x, m, ui: { open: 'r0', set: {}, sell: {} }, today, date, day: m.by.get(date), pos: E.position(x, m), hour: 23, hasProt: x.recs.some((r) => r.prot != null), kind: () => 'quiet', vars: () => ({}), say: () => '', sleepKind: () => 'good', lift: (id) => x.lifts.find((l) => l.id === id) }, ...more)); };
  const t = page(V.trade, '2026-02-10', []); assert.match(t, /data-form="edit-rec"/); assert.match(t, /name="prot"[^>]*value="30"/); assert.match(t, /来自云端/); assert.match(t, /蛋白质 30 \/ 140 克/);
  assert.match(page(V.lift, today, ['squat']), /上次 02-10[\s\S]*100 kg × 5 次[\s\S]*102\.5 kg × 3 次/);
  assert.doesNotMatch(page(V.lift, '2026-02-10', ['squat']), /照这组/); // 就是那天，没有更早的
  // 冲刺：每组写出速度、坡度、间歇，录入时也能填；平板支撑这种用不上的不出现那三格
  const run = S.cleanState({ ...account([{ k: 'set', t: '18:00', lift: 'dash', kg: 0, reps: 1, sec: 20, kmh: 10, inc: 6, rest: 40 }, { k: 'set', t: '18:02', lift: 'plank', kg: 0, reps: 1, sec: 60 }]), lifts: [{ id: 'dash', name: '上坡冲刺', by: 'sec' }, { id: 'plank', name: '平板支撑', by: 'sec' }] });
  assert.match(page(V.lift, today, ['dash'], run), /10 km\/h · 坡度 6% · 间歇 40 秒[\s\S]*name="kmh"[^>]*value="10"/); assert.doesNotMatch(page(V.lift, today, ['plank'], run), /name="kmh"|km\/h/);
  const none = account([{ k: 'food', t: '12:00', name: '盖饭', kcal: 600 }]);
  assert.doesNotMatch(page(V.trade, today, [], none) + page(V.position, today, [], none), /蛋白/);
});

test('以前读错的动作，更新后记法跟着改过来；用户自己定过的不动，撤回能还原', () => {
  const set = (liftName, x) => ({ d: '2026-02-10', k: 'set', t: '18:30', timeUnknown: true, liftName, reps: 8, kg: 0, ...x }), cl = '训练/2026-02.md', src = (...recs) => [{ name: cl, recs, bad: [] }];
  // 上一版读出来的样子：杆没算进去、成了自重；没认出每侧；把器械当成动作名
  const s = book(account(), src(set('地雷管侧向分腿蹲', { kg: 5, bw: true, side: true }), set('侧向单脚跳', { by: 'reps' }), set('腿举器械甲', { kg: 15, side: true }), set('深蹲', { kg: 60 }))).next;
  const now = src(set('地雷管侧向分腿蹲', { kg: 25, side: true }), set('侧向单脚跳', { by: 'reps', side: true }), set('屈膝提踵', { kg: 30 }), set('深蹲', { kg: 60 }));
  const style = (x) => Object.fromEntries(x.lifts.filter((l) => x.recs.some((r) => r.lift === l.id) || /甲/.test(l.name)).map((l) => [l.name, S.liftStyle(l)]));
  const r = S.bookCloud(s, now, { to: today });
  assert.deepEqual(style(r.next), { 地雷管侧向分腿蹲: { side: true }, 侧向单脚跳: { by: 'reps', side: true }, 屈膝提踵: {}, 深蹲: {} });
  const back = S.unbatch(r.next, r.batch);
  assert.deepEqual(style(back), style(s)); assert.deepEqual(back.recs.map((x) => x.kg).sort(), s.recs.map((x) => x.kg).sort());
  const next = S.cleanState(JSON.parse(JSON.stringify(r.next)));
  assert.deepEqual([count(again(next, now)), S.bookCloud(next, now, { to: today }).batch.refit], [[0, 0, 0, 0], []], '再更新一次什么都不变');
  // 自己定过记法的、有手记记录的，不动
  const mine = { ...s, lifts: s.lifts.map((l) => ({ ...l, own: true })) };
  assert.deepEqual(S.cleanState(JSON.parse(JSON.stringify(mine))).lifts[0].own, true, '刷新后还在');
  assert.deepEqual(style(S.bookCloud(mine, now, { to: today }).next).侧向单脚跳, { by: 'reps' });
  const hand = S.cleanState({ ...s, recs: [...s.recs, S.cleanRec({ d: '2026-02-11', k: 'set', t: '18:30', reps: 9, kg: 0, lift: s.lifts.find((l) => l.name === '侧向单脚跳').id })] });
  assert.deepEqual(style(S.bookCloud(hand, now, { to: today }).next).侧向单脚跳, { by: 'reps' });
});

test('冲刺以前只记了秒数的，更新后补上速度、坡度、间歇：不重复、不算改动、指数不变', () => {
  const set = (x) => ({ d: '2026-02-10', k: 'set', t: '18:30', timeUnknown: true, liftName: '上坡冲刺', by: 'sec', kg: 0, reps: 1, sec: 20, ...x }), cl = '训练/2026-02.md', how = { kmh: 10, inc: 6, rest: 40 };
  const src = (n, x) => [{ name: cl, recs: Array.from({ length: n }, () => set(x)), bad: [] }], paces = (st) => st.recs.map((r) => [r.kmh, r.inc, r.rest].join(' ')), index = (st) => JSON.stringify(E.buildMarket(st, today).days.map((d) => d.close));
  const keep = (st) => S.cleanState(JSON.parse(JSON.stringify(st))), s = keep(book(account(), src(5)).next), r = S.bookCloud(s, src(5, how), { to: today }), next = keep(r.next);
  assert.deepEqual([count(r.plan), r.plan.filled.length, paces(next)], [[0, 0, 0, 0], 5, Array(5).fill('10 6 40')]);
  assert.equal(index(next), index(s)); assert.deepEqual(paces(S.unbatch(r.next, r.batch)), Array(5).fill('  '), '撤回能还原');
  assert.deepEqual([count(again(next, src(5, how))), paces(book(next, src(5)).next)], [[0, 0, 0, 0], Array(5).fill('10 6 40')], '云端没写的，这里有就留着');
  const faster = S.bookCloud(next, src(5, { ...how, kmh: 11 }), { to: today });
  assert.deepEqual([faster.plan.changed.length, faster.plan.added.length, faster.plan.removed.length, paces(faster.next)], [5, 0, 0, Array(5).fill('11 6 40')], '真改了速度才算改动');
  // 以前手动导入过的同几组：认出来，也补上
  const hand = keep({ ...s, recs: s.recs.map(({ cl: _, ...x }) => x) }), m = S.bookCloud(hand, src(5, how), { to: today });
  assert.deepEqual([m.next.recs.length, paces(keep(m.next))], [5, Array(5).fill('10 6 40')]);
  // 只有计时、距离的组才留，离谱的数丢掉
  assert.deepEqual(S.cleanRec({ d: '2026-02-10', k: 'set', t: '18:30', liftName: '深蹲', kg: 60, reps: 5, ...how }).kmh, undefined);
  assert.deepEqual([S.cleanRec(set({ kmh: 300, inc: 0, rest: '' })).kmh, S.cleanRec(set({ kmh: 300, inc: 0, rest: '' })).inc], [undefined, 0]);
});
