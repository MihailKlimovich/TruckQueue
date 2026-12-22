import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.BOT_TOKEN = 'test';
const { upsertUser, addCar, findCarById, setCarBorder } = await import('../src/repo.ts');

test('manual position belongs to one checkpoint and survives reselecting it', () => {
  upsertUser(1);
  const { id } = addCar(1, 'PL', 'TEST123');
  setCarBorder(id, 'A', 135);
  const saved = findCarById(id);
  assert.ok(saved.queuePosAt);
  setCarBorder(id, 'A', null);
  assert.deepEqual(findCarById(id), saved);
  setCarBorder(id, 'B', null);
  assert.equal(findCarById(id).queuePos, null);
  assert.equal(findCarById(id).queuePosAt, null);
  setCarBorder(id, 'B', 59);
  assert.equal(findCarById(id).queuePos, 59);
});
