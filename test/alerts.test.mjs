import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.BOT_TOKEN = 'test';
const { saveAlerts, getAlerts, shouldNotify, dueReminder, refreshAlerts } = await import('../src/services/alerts.ts');
const { upsertUser, addCar, setCarStatus, removeCar } = await import('../src/repo.ts');

test('alerts are private, validated and respect car overrides', () => {
  const prefs = { called:true, registered:false, widget:false, minutes:[180,60] };
  assert.equal(saveAlerts(1, prefs), true);
  assert.equal(saveAlerts(1, {...prefs, minutes:[3]}), false);
  assert.deepEqual(getAlerts(1),prefs);
  assert.equal(getAlerts(2),null);
  const car = {ownerId:1,notifyMode:'default',notify:false};
  assert.equal(shouldNotify(car,'called'),true);
  assert.equal(shouldNotify(car,'registered'),false);
  assert.equal(shouldNotify({...car,notifyMode:'off'},'called'),false);
});

test('send only closest crossed threshold and never repeat it', () => {
  const times = [360,180,60,30];
  assert.equal(dueReminder(times,120),180);
  assert.equal(dueReminder(times,119,180),undefined);
  assert.equal(dueReminder(times,59,180),60);
  assert.equal(dueReminder(times,0,60),undefined);
});

test('chat widget edits the original message only when needed', async () => {
  upsertUser(3);
  const prefs = {called:false, registered:false,widget:true,minutes:[]};
  saveAlerts(3,prefs);
  const car = addCar(3,'EU','TEST');
  const sent = [];
  const api = {
    async sendMessage(id,text) { sent.push([id,text]); return {message_id:123}; },
    async editMessageText(id,message,text) { sent.push([id,message,text]); },
  };
  await refreshAlerts(api);
  await refreshAlerts(api);
  assert.equal(sent.length,1);
  setCarStatus(car.id,'called');
  await refreshAlerts(api);
  assert.equal(sent[1][1],123);
  assert.match(sent[1][2],/вызвана/);
  saveAlerts(3,{...prefs,widget:false});
  removeCar(car.id);
  await refreshAlerts(api);
  assert.equal(sent.length,2);
});
