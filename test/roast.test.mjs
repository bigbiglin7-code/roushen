import test from 'node:test';
import assert from 'node:assert/strict';
import { say, kindOf, foodFacts, orderContext, overPoints, LINES, HEAT, DIRTY } from '../js/roast.js';
import { FOODS, searchFoods, catOf } from '../js/foods.js';
import { buildMarket, tradeHour, addDays } from '../js/engine.js';
import { demoState } from '../js/demo.js';
import { emptyState } from '../js/store.js';

test('每个场景三档都有话说，没有漏填的占位符', () => {
  const vars = { quota: 1712, sleep: '5h54m', bed: '01:20', liftKg: 100, food: '炸鸡', day: 72, lift: '深蹲', over: 117, kg: 82.4, t: '21:30', idle: 5, weeks: 12, fuse: 1500, no: 3, intake: 900 };
  for (const [key, levels] of Object.entries(LINES)) {
    assert.equal(levels.length, HEAT.length, key);
    for (let heat = 0; heat < 3; heat++) for (const bmi of [20, 26]) for (const seed of ['2026-12-21', '2026-12-22', 'abc']) {
      const s = say(key, { heat, bmi, seed, ...vars });
      assert.ok(s && !/[{}#]|undefined|null/.test(s), `${key} ${heat} ${bmi}: ${s}`);
    }
  }
});

test('BMI 不到 24 不会出现骂身材的句子', () => {
  const fat = Object.values(LINES).flat(2).filter((s) => s[0] === '#');
  assert.ok(fat.length > 8);
  for (const key of Object.keys(LINES)) for (let i = 1; i < 28; i++) {
    const s = say(key, { heat: 2, bmi: 21, seed: `2026-12-${String(i).padStart(2, '0')}`, kg: 60, food: '炸鸡', day: 3, liftKg: 60, over: 200, lift: '深蹲' });
    assert.ok(!fat.some((f) => f.slice(1).slice(0, 6) === s.slice(0, 6) && f[1] !== '{'), s);
  }
});

test('缺数据的句子自动跳过，连着几天不重复', () => {
  const s = new Set();
  for (let i = 1; i <= 3; i++) s.add(say('over.title', { heat: 2, bmi: 21, seed: `2026-12-0${i}`, day: 5 }));
  assert.ok(![...s].some((x) => x.includes('{')));
  assert.equal(new Set(['2026-12-01', '2026-12-02'].map((d) => say('over.last', { heat: 2, bmi: 26, seed: d }))).size, 2);
});

test('没有专属文案的食物分类会退回通用句', () => {
  assert.ok(say('buy.over.fruit', { heat: 2, seed: 'x' }));
});

test('挨饿优先于其他情况', () => {
  const base = { fuse: 1500, fused: false, ask: false, halted: false, sleep: 5, left: -300, prs: [], burn: 0, intake: 2000 };
  assert.equal(kindOf({ ...base, fused: true }), 'fused');
  assert.equal(kindOf(base), 'sleepless');
  assert.equal(kindOf({ ...base, sleep: 8 }), 'over');
  const day = { ...base, sleep: 8, left: 900, burn: 300, intake: 700 };
  assert.equal(kindOf(day, 21), 'hungry'); // 练了但没吃够，不能夸
  assert.equal(kindOf(day, 14), 'open');
  assert.equal(kindOf({ ...day, intake: 1700 }, 21), 'good');
});

test('食物库数据完整，拼音和首字母都能搜', () => {
  assert.ok(FOODS.length > 100);
  for (const f of FOODS) assert.ok(f.kcal.length === 3 && f.kcal.every((k) => k > 0) && f.kcal[0] <= f.kcal[1] && f.kcal[1] <= f.kcal[2] && f.cat, f.name);
  assert.equal(new Set(FOODS.map((f) => f.name)).size, FOODS.length);
  assert.equal(searchFoods('zhaji')[0].name, '炸鸡');
  assert.equal(searchFoods('nrm')[0].name, '牛肉面');
  assert.equal(searchFoods('奶茶')[0].name, '奶茶');
  assert.equal(catOf('妈妈做的炸酥肉'), 'fried');
});

test('骂的份量和实际选的一致，没练过不说白练', () => {
  for (const key of ['buy.over', 'buy.over.fried', 'buy.over.noodle', 'buy.over.sweet', 'buy.over.coffee', 'buy.ok.fried']) for (const heat of [0, 1, 2]) for (let i = 0; i < 40; i++) {
    const got = [0, 1, 2].map((z) => say(key, { heat, bmi: 26, seed: 'x' + i, s0: z === 0, s2: z === 2, s12: z > 0, trained: false, broke: false }));
    assert.ok(got.every((t) => t && !/^[@#]|\||\{/.test(t)), got.join());
    assert.doesNotMatch(got[0], /大份\？|大碗|大杯|换小份/); assert.doesNotMatch(got[1], /^点?小份|大份\？|大碗加面|小杯/); assert.doesNotMatch(got[2], /^点?小份|小杯/);
    assert.doesNotMatch(got.join(), /白练一天|额度早没了|顿正餐，养/);
  }
});

const date = '2026-12-22';
const meal = (t, name, kcal = 500) => ({ k: 'food', t, name, kcal, size: 1 });
const event = (rec, pts = 0) => ({ rec, h: tradeHour(rec.t), pts, part: rec.k === 'food' ? 'food' : 'train' });
const orderDay = { path: [], left: 200, intake: 1600, fuse: 1500 };

test('狠档所有场景都有不靠变量的干净句，评级四个字，标题留两行', () => {
  for (const [key, levels] of Object.entries(LINES)) {
    const hard = levels[2];
    assert.equal(new Set(hard).size, hard.length, key);
    assert.ok(hard.includes(say(key, { clean: true })), key);
    for (const line of hard) {
      const text = line.replace(/^#|^@\w+\|/, '');
      if (key.endsWith('.rating')) assert.equal([...text].length, 4, text);
      if (key.endsWith('.title')) assert.equal(text.split('\n').length, 2, text);
    }
  }
  for (const word of ['操，', '他妈', '傻逼', '老子', '王八蛋', '放屁', '欠揍']) assert.match(word, DIRTY);
  assert.doesNotMatch('操盘和操作', DIRTY);
});

test('有氧只说这笔饭前已经结束的那场，跨午夜也能算，不拿占位时间编故事', () => {
  const s = emptyState(), sport = (t, name, min, unknown = false) => event({ k: 'cardio', t, name, min, timeUnknown: unknown });
  const run = sport('18:00', '跑步', 35), ball = sport('23:10', '足球', 70);
  const order = meal('00:20', '炸鸡'), loss = event(order, -3);
  const f = foodFacts({ path: [run, ball, sport('00:01', '爬楼', 30), loss, sport('01:00', '骑行', 25)] }, s);
  assert.deepEqual([f.ballMin, f.sportMin, f.liftKg], [70, null, null]);
  const plain = foodFacts({ path: [run, sport('20:00', '足球', 60, true), loss] }, s);
  assert.deepEqual([plain.sport, plain.sportMin, plain.ballMin], ['跑步', 35, null]);
  for (const clean of [true, false]) for (let i = 0; i < 6; i++) {
    const cfg = { clean, seed: addDays(date, i) };
    assert.match(say('over.body', { ...f, ...cfg }), /70 分钟.*炸鸡/);
    assert.match(say('over.body', { ...plain, ...cfg }), /跑步 35 分钟.*炸鸡/);
  }
  const unknown = foodFacts({ path: [run, ball] }, s, { ...order, timeUnknown: true });
  assert.deepEqual([unknown.sportMin, unknown.ballMin], [null, null]);
});

test('同时命中多种记录，先说两顿间隔和重复笔次，训练留给正文，去脏字也保留事实', () => {
  const s = emptyState(), path = [event(meal('12:00', '炸鸡')), event({ k: 'set', t: '14:00', lift: 'squat', kg: 90, reps: 4 }), event(meal('18:00', '鸡胸沙拉'))];
  const buy = (t) => orderContext({ ...orderDay, path }, meal(t, '炸鸡'), s, 20);
  for (const clean of [true, false]) for (let i = 0; i < 12; i++) {
    const cfg = { clean, seed: addDays(date, i) };
    const near = buy('19:24'), far = buy('22:30');
    const line = say(near.key, { ...near.vars, ...cfg });
    assert.match(line, /84 分钟/);
    assert.match(say(far.key, { ...far.vars, ...cfg }), /第 2 笔/);
    assert.match(say('over.body', { ...near.vars, ...cfg }), /深蹲 90 公斤/);
    if (clean) assert.doesNotMatch(line, DIRTY);
  }
});

test('默认狠档优先拿真实记录开刀，演示账户的时间差、训练和扣分对应同一笔', () => {
  const s = demoState(date), day = buildMarket(s, date).today, facts = foodFacts(day, s);
  assert.equal(s.settings.heat, 2);
  assert.deepEqual([facts.prior, facts.food, facts.t, facts.minutes], ['鸡胸沙拉', '炸鸡', '21:30', 85]);
  assert.deepEqual([facts.move, facts.liftKg, facts.reps], ['深蹲', 100, 5]);
  assert.equal((facts.loss / day.prev * 1000).toFixed(1), '5.4'); // 点数按昨收折算
  for (let i = 0; i < 8; i++) {
    const v = { ...facts, seed: addDays(date, i), over: -day.left, bmi: 26 };
    assert.match(say('banner.over', v), /85 分钟/);
    assert.match(say('over.title', v), /鸡胸沙拉.*\n.*85 分钟/);
    assert.match(say('over.body', v), /深蹲 100 公斤/);
    for (const heat of [0, 1]) assert.doesNotMatch(say('over.title', { ...v, heat }), /装了|他妈|穿帮/);
  }
});

test('沙拉后又吃炸鸡，点数写在正文，最后只说配送费，去脏字也保留这句', () => {
  const d = '2026-12-24', s = demoState(d), day = buildMarket(s, d).today, f = foodFacts(day, s);
  assert.equal(f.squat, '深蹲');
  assert.ok(day.chg > 0); // 大盘收红，这笔扣掉的点数仍会多于当天训练分
  assert.deepEqual([day.parts.train.toFixed(1), f.loss.toFixed(1), f.trainGap], ['2.5', '6.7', '4.2']);
  assert.equal(overPoints(day, f), '训练加了 2.5 点，这笔扣了 6.7 点，倒贴 4.2 点。');
  for (const clean of [false, true]) {
    const v = { ...f, seed: d, clean };
    assert.equal(say('over.title', v), '鸡胸沙拉。\n85 分钟后，炸鸡。');
    assert.equal(say('over.last', v), '下次一块点吧，省个配送费。');
    assert.doesNotMatch(say('over.last', { ...v, minutes: null }), /配送费/);
  }
  for (const [key, fact] of [['banner.over', /85 分钟/], ['over.title', /鸡胸沙拉.*\n.*85 分钟/], ['over.body', /深蹲 100 公斤.*炸鸡/]]) {
    const raw = new Set();
    for (let i = 0; i < 14; i++) {
      const v = { ...f, seed: addDays(d, i) };
      const hard = say(key, v), clean = say(key, { ...v, clean: true });
      assert.match(hard, fact); assert.match(clean, fact);
      assert.doesNotMatch(clean, DIRTY);
      raw.add(hard);
    }
    assert.ok(raw.size >= 2, key);
  }
});

test('没记过训练或这笔没扣分，不把全天超额写成训练倒贴', () => {
  const day = { parts: { train: 4 }, left: -156 };
  assert.equal(overPoints(day, {}), '超出额度 156 千卡。');
  assert.equal(overPoints(day, { loss: 2.1, trained: false }), '扣了 2.1 点，全天超了 156 千卡。');
  assert.equal(overPoints(day, { loss: 2.1, trained: true }), '训练加了 4.0 点，这笔扣了 2.1 点。');
});

test('同一份沙拉后面换成饮料，保留间隔，不套用炸鸡那句，缺时间不猜', () => {
  const state = emptyState(), first = event(meal('20:05', '鸡胸沙拉'));
  const facts = (r) => foodFacts({ path: [first, event(r, -3)] }, state);
  for (const name of ['珍珠奶茶', '啤酒']) {
    const drink = meal('21:30', name), f = facts(drink);
    assert.equal(f.drinkAfter, name);
    for (let i = 0; i < 6; i++) {
      const v = { ...f, seed: addDays(date, i), clean: i % 2 === 0 };
      assert.match(say('over.title', v), /鸡胸沙拉.*\n.*85 分钟/);
      assert.doesNotMatch(say('over.title', v), /吃了(珍珠奶茶|啤酒)/);
      assert.equal(say('over.last', v), '怪我，刚才光问你吃什么了。');
    }
    for (const r of [{ ...drink, timeUnknown: true }, { ...drink, t: '23:06' }]) {
      const v = facts(r);
      assert.equal(v.drinkAfter, null);
      assert.doesNotMatch(say('over.last', v), /配送费|光问你吃/);
    }
  }
});

test('周报的结尾接着正文说，吃不够时优先提醒吃饭', () => {
  const week = { overDays: 3, shortNights: 2, fused: 0 };
  for (const kind of ['up', 'flat', 'down']) {
    const key = 'week.' + kind;
    assert.match(say(key + '.body', week), /3 天/);
    assert.doesNotMatch(say(key + '.last', week), /睡/);
    assert.match(say(key + '.last', { ...week, fused: 1 }), /饭/);
    assert.match(say(key + '.body', { ...week, overDays: 0 }), /2 晚/);
    assert.match(say(key + '.last', { ...week, overDays: 0 }), /睡/);
  }
});

test('倒贴按图上两项各自显示的一位小数算，扣分没超过、未报时刻、下单预览都不用', () => {
  const s = emptyState(), bench = event({ k: 'set', lift: 'bench', t: '15:00', kg: 75, reps: 5 }, 2.46);
  const order = meal('17:00', '炸鸡');
  const day = { parts: { train: 2.46 }, path: [bench, event(order, -6.74)] };
  const f = foodFacts(day, s);
  assert.deepEqual([f.move, f.squat, f.trainGap], ['卧推', null, '4.2']);
  assert.equal(foodFacts(day, s, order).trainGap, null);
  for (const train of [0, 6.66, 6.74, 8]) assert.equal(foodFacts({ ...day, parts: { train } }, s).trainGap, null);
  assert.equal(foodFacts({ ...day, path: [bench, event({ ...order, timeUnknown: true }, -6.74)] }, s).trainGap, null);
});

test('只认实际扣分的那笔，排除自重、已删动作和事后才做的训练', () => {
  const s = emptyState(), set = (t, lift, kg, reps = 5) => event({ k: 'set', t, lift, kg, reps });
  const path = [set('10:00', 'bench', 65, 7), set('10:10', 'pullup', 90), set('11:00', 'deleted', 120),
    event(meal('12:00', '米饭套餐', 800), 1), event(meal('15:00', '奶茶', 350), -4.5),
    set('18:00', 'squat', 100), event(meal('19:00', '烧烤', 900), -1)];
  const f = foodFacts({ path }, s);
  assert.deepEqual([f.food, f.loss, f.move, f.liftKg, f.reps], ['奶茶', 4.5, '卧推', 65, 7]);
  assert.equal(foodFacts({ path: path.slice(1) }, s).liftKg, null);
  assert.deepEqual(foodFacts({ path: path.slice(0, 4) }, s), {});
  for (const name of ['当天合计', '苹果健康饮食', '自定义食物的名字特别特别长']) {
    assert.equal(foodFacts({ path: [event(meal('20:00', name), -4)] }, s).food, null);
  }
});

test('午夜按凌晨四点换日算，隔太久、同刻和普通搭配都不编造破功间隔', () => {
  const s = emptyState(), path = [event(meal('23:45', '鸡胸沙拉'))];
  const facts = (t, name = '炸鸡') => foodFacts({ path }, s, meal(t, name));
  assert.equal(facts('00:10').minutes, 25);
  assert.equal(facts('02:45').minutes, 180);
  assert.equal(facts('02:46').minutes, null);
  assert.equal(facts('23:45').minutes, null);
  assert.equal(facts('04:10').minutes, null);
  assert.equal(facts('00:10', '米饭').minutes, null);
  path.push(event(meal('00:03', '米饭')));
  assert.equal(facts('00:10').minutes, null);
});

test('同一分钟连下单按入账次序计数，补记不引用后面的交易', () => {
  const s = emptyState(), path = [event(meal('13:00', '奶茶')), event(meal('13:00', '奶茶'), -3), event(meal('15:30', '奶茶'), -1)];
  const d = { ...orderDay, path };
  assert.equal(foodFacts(d, s).repeat, 2);
  assert.equal(foodFacts(d, s, meal('13:00', '奶茶')).repeat, 3);
  assert.equal(foodFacts(d, s, meal('12:58', '奶茶')).repeat, null);
  const { key, vars } = orderContext(d, meal('16:00', '奶茶'), s, 16);
  assert.equal(key, 'buy.over');
  assert.deepEqual([vars.repeat, vars.lastT, vars.over, vars.sameKcal], [4, '15:30', 300, 2000]);
  assert.equal(foodFacts(d, s, meal('13:01', '奶茶', 120)).sameKcal, 1120); // 不算 15:30 才记的那一笔
  assert.equal(foodFacts(d, s, meal('13:01', '拿铁', 120)).sameKcal, null);
  assert.match(say(key, { ...vars, seed: date }), /15:30|第 4 笔/);
});

test('同品同份量当天文案稳定，隔天轮换，改变热量会重新判断是否超支', () => {
  const s = emptyState(), b = meal('13:00', '牛肉面');
  for (const size of [0, 1, 2]) {
    const { key, vars } = orderContext(orderDay, { ...b, size }, s, 13);
    const line = (n) => say(key, { ...vars, seed: addDays(date, n) });
    assert.equal(line(0), line(0));
    assert.notEqual(line(0), line(1));
    assert.equal(key, 'buy.over.noodle');
  }
  assert.equal(orderContext(orderDay, { ...b, kcal: 200 }, s, 13).key, 'buy.ok.noodle');
});

test('吃得太少优先催吃饭，夜宵、重复点单和补账都不能盖掉', () => {
  const s = emptyState(), d = { ...orderDay, left: 1000, intake: 700, path: [event(meal('12:00', '炸鸡'))] };
  for (const [t, hour, flags] of [['19:10', 19, {}], ['01:30', 25, {}], ['12:00', null, { fused: true }], ['13:00', null, { ask: true }]]) {
    const { key, vars } = orderContext({ ...d, ...flags }, meal(t, '炸鸡'), s, hour);
    assert.equal(key, 'buy.starving');
    assert.match(say(key, { ...vars, seed: date }), /吃/);
  }
  for (const k of ['fused.last', 'hungry.last', 'ask.last', 'banner.fused', 'banner.hungry', 'buy.starving', 'rec.food.low']) {
    for (const line of LINES[k][2]) assert.match(line, /吃|饭/, line);
  }
});

test('打码后不泄露体重，身材句继续守住 BMI 门槛，狠档用词不串到低档', () => {
  for (const [key, levels] of Object.entries(LINES)) {
    for (const line of levels.slice(0, 2).flat()) assert.doesNotMatch(line, /他妈|傻逼|吹牛逼|装逼/);
    for (const line of levels[2]) {
      if (/肚腩|裤腰|腰围|裤扣|游泳圈|骨架|腰上|肚子上/.test(line)) assert.equal(line[0], '#', line);
    }
    for (let i = 0; i < 18; i++) {
      const seed = addDays(date, i);
      assert.doesNotMatch(say(key, { seed, bmi: 23.99, kg: '隐藏值' }), /隐藏值/);
      assert.doesNotMatch(say(key, { seed, bmi: 26, kg: null }), /null|undefined|\{kg\}/);
    }
  }
  assert.match(say('hello', { heat: 2, bmi: 24, kg: '模拟值', seed: 'a' }), /模拟值/);
});
