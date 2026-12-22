import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.BOT_TOKEN = 'test';
const { db } = await import('../src/db.ts');
const { upsertBorderCheckpoint } = await import('../src/repo.ts');

test('checkpoint snapshots survive updates, missing stats and repeated writes', () => {
  const values = {
    countTruck: 20, countLive: 16, countPriority: 4,
    truckLastHour: 3, truckLastDay: 50, plWaitHours: '2',
  };
  db.exec(`INSERT INTO border_queue (checkpoint_id, name, updated_at, count_truck)
           VALUES ('a', 'A', '2020-01-01 00:00:00', 24)`);
  upsertBorderCheckpoint('a', 'A', values);
  upsertBorderCheckpoint('b', 'B', { ...values, truckLastHour: null });
  db.exec("UPDATE border_queue SET count_truck=19 WHERE checkpoint_id='a'");
  const samples = db.prepare(`SELECT checkpoint_id, count_truck, truck_last_hour
    FROM border_history ORDER BY checkpoint_id, observed_at`).all();
  assert.deepEqual(samples.map(Object.values), [
    ['a', 24, null], ['a', 19, 3], ['b', 20, null],
  ]);
});
