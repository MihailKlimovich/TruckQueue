import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.BOT_TOKEN = 'test';
process.env.BORDER_INTERVAL_MIN = '15';
const { db } = await import('../src/db.ts');
const { carForecast, movement, pace } = await import('../src/services/forecast.ts');
const { formatDuration, computeCarBorder } = await import('../src/services/border.ts');
const { upsertUser, addCar, findCarById, setCarBorder } = await import('../src/repo.ts');

const hour = 3600000;
const start = Date.UTC(2026, 11, 20);
const stamp = t => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
function data(count, rate = 20) {
  return Array.from({length: count}, (_, i) =>
    ({ time: start + i * hour / 4, hourly: rate, daily: 240 }));
}

test('overlapping hourly observations and partial intervals count once', () => {
  const rows = data(9);
  for (const row of rows.slice(4)) row.hourly = 8;
  assert.equal(movement(rows, start, start + 2 * hour).passed, 28);
  assert.equal(movement(rows, start + hour / 2, start + hour * 1.5).passed, 14);
  rows.at(-1).daily = 2400;
  assert.equal(movement(rows, start, start + 2 * hour).passed, 28);
});

test('blends rates, falls back on missing data, distinguishes stalled and stale', () => {
  const rows = data(25);
  const end = start + 6 * hour;
  assert.equal(pace(rows, end).rate, 16);
  assert.equal(pace(rows.slice(-2), end).rate, 12);
  rows.at(-1).hourly = null;
  assert.equal(pace(rows.slice(-2), end).rate, 10);
  rows.at(-1).hourly = 0;
  assert.equal(pace(rows, end).rate, 0);
  assert.match(pace(rows, end + hour).message, /устарели/);
  assert.equal(formatDuration(1 / 48), 'меньше часа');
});

function seed(id, rows) {
  for (const row of rows) db.prepare(`INSERT INTO border_queue
    (checkpoint_id, name, truck_last_hour, truck_last_day, updated_at, count_truck)
    VALUES (?, ?, ?, ?, ?, 500) ON CONFLICT(checkpoint_id) DO UPDATE SET
    updated_at=excluded.updated_at, truck_last_hour=excluded.truck_last_hour,
    truck_last_day=excluded.truck_last_day`).run(id,id,row.hourly,row.daily,stamp(row.time));
}

test('expired, missing and stale positions never turn into a moving first place', () => {
  seed('X', data(9));
  const car = { checkpointId:'X', queuePos: 10, queuePosAt:stamp(start), ownerId:1 };
  const b = carForecast(car, start + hour);
  assert.equal(b.estimatedPos, null);
  assert.equal(b.estimateDays, null);
  assert.match(b.forecastNote, /Проверьте вызов/);
  assert.match(carForecast(car, start + 3 * hour).forecastNote, /устарели/);
  seed('Y', [data(1)[0], data(9).at(-1)]);
  assert.match(carForecast({...car, checkpointId:'Y'}, start + 2 * hour).forecastNote, /Уточните/);
});

test('eligible manual corrections tune only their own fleet and checkpoint', t => {
  seed('A', data(21));
  seed('B', data(21));
  let now = start;
  t.mock.method(Date, 'now', () => now);
  upsertUser(20);
  const car = addCar(20,'PL','T123');
  setCarBorder(car.id, 'A', 200);
  for (let i=1;i<=3;i++) {
    now += hour;
    const before = computeCarBorder(findCarById(car.id)).border;
    assert.equal(before.correctionFactor, 1);
    assert.ok(before.minDays < before.estimateDays && before.maxDays > before.estimateDays);
    setCarBorder(car.id,'A',200 - 15*i);
  }
  const current = findCarById(car.id);
  const adjusted = carForecast(current, now);
  assert.equal(adjusted.estimatedPos,155);
  assert.ok(adjusted.factor < 1 && adjusted.factor > 0.75);
  assert.equal(carForecast({...current, ownerId:21}, now).factor,1);
  assert.equal(carForecast({...current, checkpointId:'B'}, now).factor,1);
  const first = db.prepare('select * from border_corrections order by id limit 1').get();
  assert.equal(first.predicted_pos,180);
  assert.equal(first.entered_pos,185);
  now += hour;
  setCarBorder(car.id,'A',900);
  assert.equal(db.prepare('select ratio from border_corrections order by id desc limit 1').get().ratio,null);
});
