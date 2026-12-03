import { toDushanbeDate } from './utils';

// ===== Начисление баллов =====
// Группа — в какой месяц игрового периода абонент подключился (дни 1–30, 31–60, 61–90).
// Этап — сколько баллов уже накоплено в периоде. Ставки: [стандартный, дополнительный].
// Подключившиеся до начала периода считаются группой 1, после 90-го дня — группой 3.
// После 2 999 баллов продолжают действовать ставки этапа 3.
export const POINT_STAGES = [
  { stage: 1, from: 0, to: 1499 },
  { stage: 2, from: 1500, to: 2199 },
  { stage: 3, from: 2200, to: 2999 },
];

const RATES = {
  1: { 1: [5, 2], 2: [3, 2], 3: [2, 2] },
  2: { 1: [8, 3], 2: [5, 3], 3: [3, 3] },
  3: { 1: [15, 6], 2: [9, 6], 3: [6, 6] },
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Календарный день по Душанбе: "YYYY-MM-DD"; даты без времени берём как есть
export const toDay = (value) => {
  if (!value) return null;
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return toDushanbeDate(s)?.toISOString().slice(0, 10) ?? null;
};

const dayIndex = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

export const getGroup = (periodStart, subscribedAt) => {
  const start = toDay(periodStart);
  const joined = toDay(subscribedAt);
  if (!start || !joined) return 1;
  const day = dayIndex(start, joined) + 1;
  if (day <= 30) return 1;
  return day <= 60 ? 2 : 3;
};

export const getStage = (accumulated) =>
  POINT_STAGES.find((s) => accumulated <= s.to)?.stage ?? POINT_STAGES.length;

export const getRates = (group, accumulated) => {
  const [basic, extra] = RATES[group][getStage(accumulated)];
  return { basic, extra };
};

// Максимум за день, если ответить верно на все доступные вопросы: ставка пересчитывается
// после каждого ответа, поэтому этап может смениться посреди дня
export const maxDayPoints = (group, accumulated, basicCount, extraCount) => {
  let total = accumulated;
  for (let i = 0; i < basicCount; i++) total += getRates(group, total).basic;
  for (let i = 0; i < extraCount; i++) total += getRates(group, total).extra;
  return total - accumulated;
};

// Период, в который попадает день; без даты окончания период считается открытым
export const findPeriod = (periods, day) =>
  periods.find((p) => {
    const start = toDay(p.start_date);
    const end = toDay(p.end_date);
    return start && day >= start && (!end || day <= end);
  });
