import type { Api } from 'grammy';
import { db } from '../db.js';
import { getCars } from '../repo.js';
import type { Car } from '../types.js';
import { computeCarBorder } from './border.js';

export const intervals = [720, 360, 180, 120, 60, 30];
export interface Alerts {
  registered: boolean;
  called: boolean;
  widget: boolean;
  minutes: number[];
}

db.exec(`
  CREATE TABLE IF NOT EXISTS alerts (
    owner INTEGER PRIMARY KEY, preferences TEXT NOT NULL,
    message_id INTEGER, last_text TEXT
  );
  CREATE TABLE IF NOT EXISTS reminders (
    car INTEGER PRIMARY KEY REFERENCES cars(id) ON DELETE CASCADE,
    sample TEXT NOT NULL, minutes INTEGER NOT NULL
  );
`);

export function getAlerts(owner: number): Alerts | null {
  const row = db.prepare('SELECT preferences FROM alerts WHERE owner=?').get(owner);
  return row ? JSON.parse(String(row.preferences)) : null;
}

export function saveAlerts(owner: number, data: Record<string, unknown>): boolean {
  const { registered, called, widget, minutes } = data;
  if (typeof registered !== 'boolean' || typeof called !== 'boolean' ||
      typeof widget !== 'boolean' || !Array.isArray(minutes) ||
      !minutes.every(n => intervals.includes(n))) return false;
  const prefs: Alerts = { registered, called, widget, minutes: intervals.filter(n => minutes.includes(n)) };
  db.prepare(`INSERT INTO alerts(owner, preferences) VALUES (?, ?)
    ON CONFLICT(owner) DO UPDATE SET preferences=excluded.preferences`).run(owner, JSON.stringify(prefs));
  return true;
}

export function shouldNotify(car: Car, event: 'called' | 'registered'): boolean {
  if (car.notifyMode === 'off') return false;
  if (event === 'called' && car.notify) return true;
  return getAlerts(car.ownerId)?.[event] ?? false;
}

export function dueReminder(minutes: number[], remaining: number, previous?: number) {
  return minutes.filter(m => remaining > 0 && remaining <= m && (previous == null || m < previous))
    .sort((a, b) => a - b)[0];
}

async function updateOwner(api: Api, owner: number, prefs: Alerts) {
  const lines = ['🚛 TruckQueue · Мой автопарк'];
  for (const car of getCars(owner)) {
    const { border } = computeCarBorder(car);
    const remaining = car.status === 'waiting' && border?.estimateDays != null
      ? Math.ceil(border.estimateDays * 1440) : null;
    const plate = car.countryCode + ' ' + car.plate;
    const label = car.status === 'called' ? 'вызвана' : car.status === 'passed' ? 'проехала'
      : border ? border.checkpointName + ' · прогноз ' + (border.estimatedPos ?? '—')
      : car.position ? 'в очереди · ' + car.position : 'вне очереди';
    lines.push(plate + ' — ' + label);
    if (car.notifyMode === 'off' || remaining == null || !prefs.minutes.length) continue;
    const sample = car.checkpointId + ':' + car.queuePosAt;
    const prev = db.prepare('SELECT minutes FROM reminders WHERE car=? AND sample=?').get(car.id, sample);
    const due = dueReminder(prefs.minutes, remaining, prev ? Number(prev.minutes) : undefined);
    if (due == null) continue;
    await api.sendMessage(owner, `⏱ ${plate} · ${border?.checkpointName}\nДо вызова ориентировочно ${remaining} мин. Проверьте очередь на портале. Это прогноз.`);
    db.prepare('INSERT OR REPLACE INTO reminders(car,sample,minutes) VALUES(?,?,?)').run(car.id, sample, due);
  }
  if (!prefs.widget || !getAlerts(owner)?.widget) return;
  if (lines.length === 1) lines.push('В автопарке пока нет машин');
  const text = lines.join('\n').slice(0, 4000);
  const row = db.prepare('SELECT message_id,last_text FROM alerts WHERE owner=?').get(owner);
  if (!row || row.last_text === text) return;
  let id = Number(row.message_id);
  if (id) {
    try { await api.editMessageText(owner, id, text); }
    catch (err) {
      if (!(err instanceof Error && err.message.includes('message to edit not found'))) throw err;
      id = 0;
    }
  }
  if (!id) id = (await api.sendMessage(owner, text, { disable_notification: true })).message_id;
  db.prepare('UPDATE alerts SET message_id=?,last_text=? WHERE owner=?').run(id, text, owner);
}

let busy = false;
export async function refreshAlerts(api: Api) {
  if (busy) return;
  busy = true;
  try {
    for (const row of db.prepare('SELECT owner,preferences FROM alerts').all()) {
      const prefs: Alerts = JSON.parse(String(row.preferences));
      if (!prefs.widget && !prefs.minutes.length) continue;
      try { await updateOwner(api, Number(row.owner), prefs); }
      catch { console.warn('Не удалось обновить уведомления Telegram'); }
    }
  } finally { busy = false; }
}
