import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.BOT_TOKEN = 'test';
const { refreshBorderData, getBorderState } = await import('../src/services/border.ts');

test('checkpoint details retain zeros, contacts and missing throughput separately', async (t) => {
  const point = {
    id: 'a', name: 'Бенякони', address: 'Дом 1', phone: '123\n',
    countTruck: 5, countCar: 2, countBus: 1, countMotorcycle: 0, countAll: 8,
    countPriority: 1, countLiveQueue: 7, countBookings: 0, countPassedSCC: 0,
  };
  t.mock.method(globalThis, 'fetch', async url =>
    Response.json(new URL(url).pathname === '/info/checkpoint'
      ? { result: [point] }
      : { truckLastHour: 3, carLastDay: '12', busLastHour: 0, busLastDay: -1 }));
  await refreshBorderData();
  const [cp] = getBorderState().checkpoints;
  assert.equal(cp.truckLastHour, 3);
  assert.deepEqual(cp.details, {
    address: 'Дом 1', phone: '123', countAll: 8, countCar: 2, countBus: 1,
    countMotorcycle: 0, countBookings: 0, countPassedSCC: 0,
    carLastHour: null, carLastDay: 12, busLastHour: 0, busLastDay: null,
    motorcycleLastHour: null, motorcycleLastDay: null,
  });
});
