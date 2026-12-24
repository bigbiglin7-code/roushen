// 表格和 JSON 共用列映射。表头只用于推断字段和单位，正文不执行公式。
import { addDays, DAY_START, ymd } from './engine.js';
import { SPORTS, findFood } from './foods.js';
import { cleanRec } from './store.js';
import { NUTRIENTS, UNIT, amountIn, nutrientOf, cleanNu } from './nutrition.js';

const pad = (n) => String(n).padStart(2, '0');
export const localDay = (d, t) => t && Number(t.slice(0, 2)) < DAY_START ? addDays(d, -1) : d;

export function parseDate(s, today = ymd(new Date())) {
  const str = String(s ?? '').trim();
  if (/^\d{5}(\.\d+)?$/.test(str)) return addDays('1899-12-30', Math.floor(+str));
  let m = str.match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})(?!\d)/) || str.match(/^(\d{4})(\d\d)(\d\d)$/);
  if (!m && (m = str.match(/^(\d{1,2})\s*[-/.月]\s*(\d{1,2})日?$/))) {
    const d = `${today.slice(0, 4)}-${pad(m[1])}-${pad(m[2])}`;
    m = [0, d > today ? +today.slice(0, 4) - 1 : today.slice(0, 4), m[1], m[2]];
  }
  if (!m) return null;
  const d = `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  return Number.isNaN(Date.parse(d + 'T00:00Z')) || new Date(d + 'T00:00Z').toISOString().slice(0, 10) !== d ? null : d;
}

export function parseTime(s) {
  const str = String(s ?? '').trim();
  if (/^(?:\d{5}|0)?\.\d+$/.test(str) || str === '0') {
    const m = Math.round((+str % 1) * 1440) % 1440;
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  }
  const m = str.match(/(?:^|[^\d])(\d{1,2})[:：点时](\d{1,2})?(?!\d)/);
  return m && +m[1] < 24 && +(m[2] || 0) < 60 ? `${pad(+m[1])}:${pad(+(m[2] || 0))}` : null;
}

export function numeric(s) {
  const str = String(s ?? '').replace(/[,，](?=\d{3}(?:\D|$))/g, '').trim();
  // 区间、加法、待补不能只取第一个数字入账。
  if (/\d\s*(?:kcal|kg|千卡|公斤)?\s*[-–—~～至+＋/]\s*(?:约\s*)?\d/i.test(str.split(/[（(]/)[0])) return null;
  const m = str.match(/^(?:约|大约|≈|~|估算|暂估|实测|[+＋])?\s*(-?\d+(?:\.\d+)?)(?![\d,，])/);
  return m ? +m[1] : null;
}

export function hoursIn(s, unit = '') {
  const str = String(s ?? '').trim().replace(/^(?:约|≈)\s*/, '');
  const m = str.match(/^(\d+)\s*(?:小时|时|h|:|：)\s*(\d{1,2})(?!\d)(?:[:：](\d{1,2}))?/i);
  if (m) return +m[2] < 60 && +(m[3] || 0) < 60 ? +m[1] + +m[2] / 60 + +(m[3] || 0) / 3600 : null;
  const n = numeric(str);
  if (n == null) return null;
  const u = /分钟|分|秒|小?时|h|min|sec/i.test(str) ? str : unit;
  if (/分钟|分|min/i.test(u)) return n / 60;
  if (/秒|sec/i.test(u)) return n / 3600;
  if (/小时|hours?|\(h\)|\dh/i.test(u)) return n;
  return n > 24 ? n / 60 : n;
}

// “体脂率 18.5%”。写着目标、计划的不算，“体脂 12kg”是脂肪重量也不算
export function fatIn(s) {
  if (/(?:目标|计划|争取|想|降到|减到)[^，。；]{0,8}体脂|体脂率?\s*(?:目标|计划|争取|想|要|降到|减到)/.test(s)) return null;
  const m = s.match(/体脂(?:率|百分比)?\s*(?:约|是|为|[:：|])?\s*(\d{1,2}(?:\.\d+)?)\s*[%％]?(?!\s*(?:kg|公斤|千克|斤)|[.\d])/i), v = m && +m[1];
  return v >= 3 && v <= 70 ? v : null;
}
export function kgIn(s, unit = '') {
  const n = numeric(s);
  if (n == null) return null;
  const u = /kg|千克|斤|磅|lb/i.test(s) ? s : unit;
  return /斤/.test(u) && !/公斤/.test(u) ? n / 2 : /lb|磅/i.test(u) ? n * 0.45359237 : n;
}
export function energyIn(s, unit = '') {
  const n = numeric(s);
  if (n == null) return null;
  return /k[jJ]|千焦/i.test(/kcal|千卡|大卡/i.test(s) ? '' : s + unit) ? n / 4.184 : n;
}
export function minutesIn(s, unit = '') {
  const str = String(s ?? '').trim();
  if (/[:：小时]|hour|\dh/i.test(str) || /小时|hour|秒|sec/i.test(unit)) {
    const h = hoursIn(str, unit);
    return h == null ? null : h * 60;
  }
  return numeric(str);
}

export function sleepRecord(d, bed, up, h) {
  if (!bed && up && h) {
    const m = ((+up.slice(0, 2) * 60 + +up.slice(3) - Math.round(h * 60)) % 1440 + 1440) % 1440;
    bed = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  }
  return { d, k: 'sleep', ...(bed && up ? { bed, up } : { timeUnknown: true }), ...(h != null ? { h } : {}) };
}
export function workout(d, t, name, min, kcal, met) {
  return { d, k: 'cardio', t: t || '19:00', ...(!t && { timeUnknown: true }), name: name || '有氧', min, met: met ?? SPORTS.find((s) => s.name === name)?.met ?? 6, ...(kcal != null ? { kcal } : {}) };
}

// 预览和最后入账使用同一套范围检查，保留原始值到合并时再四舍五入。
export function validRecord(r) {
  if (!r || (r.k === 'food' && r.kcal == null) || (r.k === 'set' && (r.kg == null || !Number.isInteger(r.reps)))) return false;
  const c = cleanRec({ ...r, id: 'check' });
  return !!c && (r.k !== 'sleep' || r.h == null || c.h != null) && (r.k !== 'cardio' || r.kcal == null || c.kcal != null);
}

export const FIELDS = {
  '': '忽略', date: '日期', time: '时间', type: '类型', name: '项目名称', value: '数值',
  weight: '体重 (kg)', fat: '体脂率 (%)', sleep: '实睡 (小时)', bed: '入睡时间', up: '起床时间',
  food: '摄入 (千卡)', prot: '蛋白质 (克)', ...Object.fromEntries(NUTRIENTS.map((n) => [n.key, `${n.name} (${UNIT[n.unit]})`])), meal: '食物名称', sport: '运动项目', min: '运动 (分钟)', burn: '运动消耗 (千卡)',
  lift: '力量动作', load: '负重 (kg)', reps: '每组次数', sets: '组数', met: '运动 MET',
};
const matchers = [
  ['date', /^(?:d|day|date|datetime|timestamp|startdate|日期|记录日|交易日|记录日期|测量日期|运动日期|训练日期|起床日期|年月日|日期时间|记录时间|打卡日期|打卡日|天)$/],
  ['bed', /^(?:bed|bedtime|sleepstart|入睡|入睡时间|就寝时间|上床时间)$/],
  ['up', /^(?:up|wake|waketime|sleepend|wakeuptime|起床|起床时间|醒来时间|醒来)$/],
  ['time', /^(?:t|time|starttime|时间|时刻|开始时间|运动时间|测量时间)$/],
  ['type', /^(?:k|kind|type|类型|类别|记录类型|数据类型)$/],
  ['burn', /(?:运动消耗|运动热量|活动消耗|净消耗|动态能量|burn|activeenergy|caloriesburned|(?:workout|exercise)(?:kcal|calories))/],
  ['sleep', /^(?:实睡|睡眠(?:时长|时间|小时|分钟|总时长)?|入睡时长|睡了|总睡眠|h|sleep(?:duration|time|hours|minutes|hrs|min)?)$/],
  ['weight', /^(?:体重|体重kg|晨重|晨起体重|空腹体重|晨起空腹体重|称重|bodymass|bodyweight|weight(?:kg|lb|lbs)?|kg)$/],
  ['fat', /^(?:体脂|体脂率|体脂百分比|bodyfat(?:percentage|percent|pct)?)$/],
  ['food', /^(?:摄入|热量|摄入热量|热量摄入|总摄入|饮食|饮食热量|卡路里|大卡|千卡|能量摄入|摄入千卡|kcal|calories|intake(?:kcal)?|calorieintake|energy)$/],
  ['prot', /^(?:蛋白|蛋白质|摄入蛋白质?|protein)g?$/],
  ['meal', /^(?:食物|食物名称|餐食|餐名|餐次|菜名|food|meal|foodname)$/],
  ['sport', /^(?:运动|运动项目|运动类型|运动名称|sport|activity|workout|activitytype)$/],
  ['min', /^(?:运动时长|时长|运动分钟|运动分钟数|锻炼时长|运动时间分钟|分钟|(?:exercise|workout)?minutes?|min|duration(?:min|minutes|seconds)?)$/],
  ['load', /^(?:负重|重量|负重kg|重量kg|load|loadkg)$/],
  ['lift', /^(?:力量动作|动作|动作名称|lift|liftname|exercise)$/],
  ['sets', /^(?:组数|组|sets?)$/], ['reps', /^(?:次数|每组次数|次|reps?)$/], ['met', /^met$/],
  ['name', /^(?:项目|项目名称|名称|内容|name|item)$/], ['value', /^(?:数值|数量|值|value)$/],
];
export function roleOf(label) {
  const s = label.toLowerCase().trim().replace(/[（(【[].*?[）)】\]]/g, '').replace(/[\s_.-]/g, '');
  return matchers.find(([, re]) => re.test(s))?.[0] || nutrientOf(label);
}

export function describeTable(rows) {
  if (rows.length < 2) throw new Error('表格至少要有一行列名和一行数据');
  const idx = rows.slice(0, 30).findIndex((r) => r.some((c) => roleOf(c) === 'date'));
  const at = Math.max(0, idx), head = rows[at];
  if (head.length > 200) throw new Error('表格列数过多，请只保留要导入的列');
  const roles = head.map(roleOf);
  if (!roles.includes('date')) {
    const i = roles.indexOf('time');
    if (i >= 0 && parseDate(rows[at + 1]?.[i])) roles[i] = 'date';
  }
  // 同名表头只自动选第一列，其余由用户指定。
  return { head, at, rows: rows.slice(at + 1), roles: roles.map((v, i) => roles.indexOf(v) === i ? v : '') };
}

function typeOf(k) {
  if (/^(weight|体重|称重|晨重)$/i.test(k)) return 'weight';
  if (/^(sleep|睡眠|实睡|睡觉)$/i.test(k)) return 'sleep';
  if (/^(food|meal|饮食|吃|进食|摄入|[早午晚加]餐|餐|夜宵)$/i.test(k)) return 'food';
  if (/^(set|strength|力量|力量训练|训练)$/i.test(k)) return 'set';
  if (/^(cardio|workout|sport|有氧|有氧运动|运动|锻炼)$/i.test(k)) return 'cardio';
  return '';
}

export function mapTable(table, today) {
  const { head, rows, at, roles } = table;
  if (!roles.includes('date')) throw new Error('请把记录日期对应到「日期」');
  const idx = Object.fromEntries(roles.map((v, i) => [v, i]).filter(([v]) => v));
  const recs = [], bad = [];
  rows.forEach((row, i) => {
    const val = (key) => row[idx[key]] ?? '', unit = (key) => head[idx[key]] ?? '';
    const date = val('date'), d = parseDate(date, today), time = val('time'), t = parseTime(time || (/^\d{5}\.0+$/.test(date) ? '' : date));
    const kind = typeOf(val('type')), line = at + i + 2;
    if (!d || (time && !t) || (val('type') && !kind)) { bad.push(line); return; }
    const day = unit('date') === 'd' || unit('date') === '交易日' ? d : localDay(d, t);
    const name = val('name'), raw = val('value');
    const records = [];
    const field = (k) => raw && kind ? 'value' : k;
    const isSet = kind === 'set' || !kind && !!(val('lift') || val('reps'));
    const isSport = kind === 'cardio' || !kind && !!val('min');
    const genericCalories = /^(kcal|calories|热量|千卡|卡路里)(?:\s*[（(]|$)/i.test(unit('food'));
    if (kind === 'weight' || (!kind && val('weight') && !isSet)) {
      const key = field('weight'), pct = parseFloat(val('fat'));
      records.push({ d: day, k: 'weight', t: t || '07:30', kg: kgIn(val(key), unit(key)), ...(pct > 0 && { fat: pct < 1 ? pct * 100 : pct }) });
    }
    if (kind === 'sleep' || (!kind && (val('sleep') || val('bed') || val('up')))) {
      const key = field('sleep'), h = hoursIn(val(key), unit(key));
      const bed = parseTime(val('bed')), up = parseTime(val('up')) || (kind ? t : null);
      records.push((val(key) && h == null) || (val('bed') && !bed) || (val('up') && !parseTime(val('up'))) ? null : sleepRecord(d, bed, up, h));
    }
    if (kind === 'food' || (!kind && val('food') && !(isSport && genericCalories))) {
      const key = field('food'), label = val('meal') || (isSport || isSet ? '' : name);
      const kcal = val(key) ? energyIn(val(key), unit(key)) : findFood(label)?.kcal[1], nu = cleanNu(Object.fromEntries(NUTRIENTS.map(({ key: n }) => [n, amountIn(val(n), n, unit(n))])));
      records.push({ d: day, k: 'food', t: t || (label ? '12:00' : '19:00'), ...(!t && { timeUnknown: true }), name: label || '当天合计', kcal, prot: numeric(val('prot')), ...(nu && { nu }) });
    }
    if (isSet) {
      const key = field(val('load') ? 'load' : 'weight');
      const kg = val(key) === '自重' ? 0 : kgIn(val(key), unit(key));
      const reps = numeric(val('reps')), sets = val('sets') ? numeric(val('sets')) : 1;
      if (!Number.isInteger(sets) || sets < 1 || sets > 100) records.push(null);
      else for (let j = 0; j < sets; j++) records.push({ d: day, k: 'set', t: t || '18:30', ...(!t && { timeUnknown: true }), liftName: val('lift') || name, kg, reps });
    }
    if (isSport) {
      const key = field('min'), energy = val('burn') || !genericCalories ? 'burn' : 'food';
      const min = minutesIn(val(key), unit(key)), kcal = energyIn(val(energy), unit(energy));
      records.push(val(energy) && kcal == null ? null : workout(day, t, val('sport') || name, min, kcal, numeric(val('met'))));
    }
    const valid = records.filter(validRecord);
    recs.push(...valid);
    if (!valid.length || valid.length < records.length) bad.push(line);
    if (recs.length > 100000) throw new Error('单张表记录过多，请分批导入');
  });
  if (!recs.length) throw new Error('没有读到有效记录，请检查列名、日期和数值');
  return { recs, bad };
}

export function fromTable(rows, today) {
  return mapTable(describeTable(rows), today);
}

export function jsonRows(value) {
  const list = Array.isArray(value) ? value : value?.records ?? value?.data ?? value?.recs ?? value?.rows ?? [value];
  if (!Array.isArray(list) || !list.length) throw new Error('JSON 需要一个记录数组，每条记录包含日期和数据');
  const scalar = (v) => typeof v === 'number' || typeof v === 'string';
  const names = new Set();
  for (const r of list) {
    if (r && typeof r === 'object' && !Array.isArray(r)) {
      for (const k of Object.keys(r)) if (scalar(r[k])) names.add(k);
      if (names.size > 200) throw new Error('JSON 字段过多，请只保留要导入的字段');
    }
  }
  if (!names.size) throw new Error('JSON 没有可用的字段，请选记录数组或表格');
  const head = [...names];
  return [head, ...list.map((r) => head.map((h) => scalar(r?.[h]) ? String(r[h]).trim() : ''))];
}
