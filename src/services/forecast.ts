import { db } from '../db.js';
import { config } from '../config.js';
import type { Car } from '../types.js';

const HOUR = 3600000;
const maxAge = Math.max(45, config.borderIntervalMin * 3) * 60000;

export interface Sample {
  time: number;
  hourly: number | null;
  daily: number | null;
}

function utc(value: string) {
  return Date.parse(value.replace(' ', 'T') + 'Z');
}

function samples(checkpoint: string, start: number, now: number): Sample[] {
  return db.prepare(`SELECT unixepoch(observed_at) * 1000 AS time,
      truck_last_hour AS hourly, truck_last_day AS daily
    FROM border_history WHERE checkpoint_id = ?
    AND (truck_last_hour IS NOT NULL OR truck_last_day IS NOT NULL)
    AND observed_at BETWEEN datetime(?, 'unixepoch') AND datetime(?, 'unixepoch')
    ORDER BY observed_at`).all(checkpoint, (start - maxAge) / 1000, now / 1000) as unknown as Sample[];
}

// Hourly counts are overlapping rolling totals. Treat them as rates and
// apply each observation only until the next sample, never across long gaps.
export function movement(rows: Sample[], start: number, end: number) {
  let passed = 0;
  let covered = 0;
  let hourlyCoverage = 0;
  for (const [i, row] of rows.entries()) {
    const until = Math.min(end, rows[i + 1]?.time ?? end, row.time + maxAge);
    const duration = until - Math.max(start, row.time);
    if (duration <= 0) continue;
    const rate = row.hourly ?? (row.daily == null ? null : row.daily / 24);
    if (rate == null) continue;
    covered += duration;
    if (row.hourly != null) hourlyCoverage += duration;
    passed += rate * duration / HOUR;
  }
  return { passed, covered, hourlyCoverage };
}

export function pace(rows: Sample[], now: number) {
  const last = rows.at(-1);
  const unavailable = (message: string) => ({ rate: 0, low: 0, high: 0, message });
  if (!last || now - last.time > maxAge) return unavailable('Данные устарели');
  const hour = last.hourly;
  const day = last.daily == null ? null : last.daily / 24;
  if (hour === 0) return unavailable('За последний час грузовики не проходили');
  const history = movement(rows, now - 6 * HOUR, now);
  const recent = history.hourlyCoverage === 6 * HOUR
    ? history.passed * HOUR / history.covered : null;
  // Until six hours are available, lean more heavily on the daily average.
  const rates = [
    { value: hour, weight: 0.2 },
    { value: recent, weight: 0.4 },
    { value: day, weight: recent == null ? 0.8 : 0.4 },
  ].filter((r): r is { value: number; weight: number } => r.value != null && r.value > 0);
  if (!rates.length) return unavailable('Нет данных о пропуске');
  const rate = rates.reduce((s, r) => s + r.value * r.weight, 0) /
    rates.reduce((s, r) => s + r.weight, 0);
  const values = rates.map(r => r.value);
  const message = [
    hour == null ? null : 'За час ' + hour,
    recent == null ? null : 'за 6 ч в среднем ' + recent.toFixed(1) + '/ч',
    day == null ? null : 'за сутки ' + last.daily,
  ].filter(Boolean).join(' · ');
  return { rate, low: Math.min(...values), high: Math.max(...values), message };
}

function estimate(speed: ReturnType<typeof pace>, position: number, factor: number) {
  const days = (rate: number) => rate > 0 && position > 0 ? position / (rate * factor * 24) : null;
  return {
    estimateDays: days(speed.rate),
    minDays: days(speed.high),
    maxDays: days(speed.low),
    forecastNote: speed.message,
  };
}

export function checkpointForecast(checkpoint: string, trucks: number, now = Date.now()) {
  return estimate(pace(samples(checkpoint, now - 6 * HOUR, now), now), trucks, 1);
}

// Only use corrections from this fleet and checkpoint, available at the time
// the anchor was set. Later corrections cannot rewrite an ongoing estimate.
function calibration(owner: number, checkpoint: string, anchor: string) {
  const ratios = db.prepare(`SELECT ratio FROM border_corrections
    WHERE owner_id = ? AND checkpoint_id = ? AND ratio IS NOT NULL
      AND recorded_at BETWEEN datetime(?, '-30 days') AND ?
    ORDER BY recorded_at DESC, id DESC LIMIT 20`).all(owner, checkpoint, anchor, anchor)
    .map(r => Number(r.ratio)).sort((a, b) => a - b);
  const n = ratios.length;
  if (n < 3) return 1;
  const median = (ratios[Math.floor((n - 1) / 2)] + ratios[Math.floor(n / 2)]) / 2;
  return 1 + (median - 1) * n / (n + 5);
}

export function carForecast(car: Car, now = Date.now()) {
  const anchor = car.queuePosAt ?? '';
  const start = utc(anchor);
  const checkpoint = car.checkpointId;
  const position = car.queuePos;
  const unavailable = (forecastNote: string) => ({
    estimatedPos: null, estimateDays: null, minDays: null, maxDays: null,
    forecastNote, rawPassed: null, factor: 1, reliable: false,
  });
  const refresh = 'Недостаточно истории. Уточните место в очереди';
  if (!checkpoint || !position || !Number.isFinite(start) || start > now) return unavailable(refresh);
  const rows = samples(checkpoint, Math.min(start, now - 6 * HOUR), now);
  const speed = pace(rows, now);
  const last = rows.at(-1);
  if (!last || now - last.time > maxAge) return unavailable(speed.message);
  const { passed, covered, hourlyCoverage } = movement(rows, start, now);
  if (covered < now - start) return unavailable(refresh);
  const factor = calibration(car.ownerId, checkpoint, anchor);
  const remaining = position - passed * factor;
  const model = { rawPassed: passed, factor, reliable: hourlyCoverage === covered };
  if (remaining <= 0) {
    return { ...unavailable('Расчётное время прошло. Проверьте вызов и уточните место'), ...model };
  }
  const estimatedPos = Math.max(1, Math.round(remaining));
  return { ...estimate(speed, remaining, factor), estimatedPos, ...model };
}

export function recordCorrection(car: Car, position: number, now: number) {
  if (!car.queuePosAt || !car.queuePos || !car.checkpointId) return;
  const prediction = carForecast(car, now);
  const actual = car.queuePos - position;
  const raw = prediction.rawPassed;
  const ratio = raw && raw >= 5 ? actual / raw : null;
  const eligible = prediction.reliable && now - utc(car.queuePosAt) >= HOUR &&
    ratio != null && ratio >= 0.5 && ratio <= 1.5;
  db.prepare(`INSERT INTO border_corrections
    (owner_id, checkpoint_id, recorded_at, predicted_pos, entered_pos, ratio)
    VALUES (?, ?, datetime(?, 'unixepoch'), ?, ?, ?)`).run(
    car.ownerId, car.checkpointId, now / 1000, prediction.estimatedPos, position, eligible ? ratio : null,
  );
}
