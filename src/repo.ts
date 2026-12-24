import { recordCorrection } from './services/forecast.js';
import { db } from './db.js';
import type { BorderCheckpoint, Car, CarStatus, NotifyMode } from './types.js';

interface CarRow {
  id: number;
  owner_id: number;
  plate: string;
  country_code: string;
  notify: number;
  status: string;
  position: number | null;
  created_at: string;
  called_at: string | null;
  checkpoint_id: string | null;
  queue_pos: number | null;
  queue_pos_at: string | null;
  note: string;
  notify_mode: string;
  documents: string;
}

function toCar(row: CarRow): Car {
  let documents: Record<string, string> = {};
  try {
    documents = JSON.parse(row.documents ?? '{}') as Record<string, string>;
  } catch {
    documents = {};
  }
  return {
    id: row.id,
    ownerId: row.owner_id,
    plate: row.plate,
    countryCode: row.country_code,
    notify: row.notify === 1,
    status: row.status as CarStatus,
    position: row.position,
    createdAt: row.created_at,
    calledAt: row.called_at,
    checkpointId: row.checkpoint_id,
    queuePos: row.queue_pos,
    queuePosAt: row.queue_pos_at,
    note: row.note ?? '',
    notifyMode: (row.notify_mode as NotifyMode) || 'default',
    documents,
  };
}

export function upsertUser(
  id: number,
  username?: string,
  firstName?: string,
): void {
  if (username === undefined && firstName === undefined) {
    db.prepare('INSERT OR IGNORE INTO users (id) VALUES (?)').run(id);
    return;
  }
  db.prepare(
    `INSERT INTO users (id, username, first_name) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       username = excluded.username,
       first_name = excluded.first_name`,
  ).run(id, username ?? null, firstName ?? null);
}

export function findCar(
  ownerId: number,
  countryCode: string,
  plate: string,
): Car | null {
  const row = db
    .prepare(
      `SELECT * FROM cars WHERE owner_id = ? AND country_code = ? AND plate = ?`,
    )
    .get(ownerId, countryCode, plate) as CarRow | undefined;
  return row ? toCar(row) : null;
}

export function findCarById(carId: number): Car | null {
  const row = db.prepare(`SELECT * FROM cars WHERE id = ?`).get(carId) as
    | CarRow
    | undefined;
  return row ? toCar(row) : null;
}

export function findCarsByPlate(plate: string): Car[] {
  const rows = db
    .prepare(`SELECT * FROM cars WHERE plate = ? ORDER BY id ASC`)
    .all(plate) as unknown as CarRow[];
  return rows.map(toCar);
}

export function addCar(
  ownerId: number,
  countryCode: string,
  plate: string,
): Car {
  const existing = findCar(ownerId, countryCode, plate);
  if (existing) return existing;
  db.prepare(
    `INSERT INTO cars (owner_id, country_code, plate) VALUES (?, ?, ?)`,
  ).run(ownerId, countryCode, plate);
  return findCar(ownerId, countryCode, plate)!;
}

export function getCars(ownerId: number): Car[] {
  const rows = db
    .prepare(
      `SELECT * FROM cars WHERE owner_id = ?
       ORDER BY position IS NULL, position ASC, id ASC`,
    )
    .all(ownerId) as unknown as CarRow[];
  return rows.map(toCar);
}

export function removeCar(carId: number): void {
  db.prepare(`DELETE FROM cars WHERE id = ?`).run(carId);
}

export function setNotify(carId: number, value: boolean): void {
  db.prepare(
    `UPDATE cars SET notify = ?, notify_mode = ? WHERE id = ?`,
  ).run(value ? 1 : 0, value ? 'custom' : 'off', carId);
}

export function setCarNote(carId: number, note: string): void {
  db.prepare(`UPDATE cars SET note = ? WHERE id = ?`).run(note, carId);
}

export function setCarNotifyMode(carId: number, mode: NotifyMode): void {
  const notify = mode === 'custom' ? 1 : 0;
  db.prepare(`UPDATE cars SET notify_mode = ?, notify = ? WHERE id = ?`).run(
    mode,
    notify,
    carId,
  );
}

export function setCarDocuments(
  carId: number,
  documents: Record<string, string>,
): void {
  db.prepare(`UPDATE cars SET documents = ? WHERE id = ?`).run(
    JSON.stringify(documents),
    carId,
  );
}

export function setCarStatus(carId: number, status: CarStatus): void {
  if (status === 'waiting') {
    const max = (
      db
        .prepare(
          `SELECT COALESCE(MAX(position), 0) AS m FROM cars WHERE status = 'waiting'`,
        )
        .get() as { m: number }
    ).m;
    db.prepare(
      `UPDATE cars SET status = 'waiting', position = ?, called_at = NULL WHERE id = ?`,
    ).run(max + 1, carId);
  } else {
    db.prepare(
      `UPDATE cars SET status = ?, position = NULL,
        called_at = CASE WHEN ? = 'called' THEN datetime('now') ELSE called_at END
       WHERE id = ?`,
    ).run(status, status, carId);
  }
}

export function getQueue(): Car[] {
  const rows = db
    .prepare(
      `SELECT * FROM cars
       WHERE status = 'waiting' AND position IS NOT NULL
       ORDER BY position ASC, id ASC`,
    )
    .all() as unknown as CarRow[];
  return rows.map(toCar);
}

export interface Stats {
  fleet: number;
  waiting: number;
  called: number;
}

export function getGlobalStats(): Stats {
  const row = db
    .prepare(
      `SELECT
         COUNT(*) AS fleet,
         SUM(CASE WHEN status = 'waiting' AND position IS NOT NULL THEN 1 ELSE 0 END) AS waiting,
         SUM(CASE WHEN status = 'called' THEN 1 ELSE 0 END) AS called
       FROM cars`,
    )
    .get() as { fleet: number; waiting: number | null; called: number | null };
  return {
    fleet: row.fleet,
    waiting: row.waiting ?? 0,
    called: row.called ?? 0,
  };
}

export function getUserStats(ownerId: number): Stats {
  const row = db
    .prepare(
      `SELECT
         COUNT(*) AS fleet,
         SUM(CASE WHEN status = 'waiting' AND position IS NOT NULL THEN 1 ELSE 0 END) AS waiting,
         SUM(CASE WHEN status = 'called' THEN 1 ELSE 0 END) AS called
       FROM cars WHERE owner_id = ?`,
    )
    .get(ownerId) as {
    fleet: number;
    waiting: number | null;
    called: number | null;
  };
  return {
    fleet: row.fleet,
    waiting: row.waiting ?? 0,
    called: row.called ?? 0,
  };
}

export function setCarBorder(
  carId: number,
  checkpointId: string,
  queuePos: number | null,
): void {
  if (queuePos != null) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const now = Math.floor(Date.now() / 1000);
      const car = findCarById(carId);
      if (car?.checkpointId === checkpointId) recordCorrection(car, queuePos, now * 1000);
      db.prepare(
        `UPDATE cars SET checkpoint_id = ?, queue_pos = ?, queue_pos_at = datetime(?, 'unixepoch')
         WHERE id = ?`,
      ).run(checkpointId, queuePos, now, carId);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } else {
    db.prepare(`UPDATE cars SET checkpoint_id = ?, queue_pos = NULL, queue_pos_at = NULL
                WHERE id = ? AND checkpoint_id IS NOT ?`).run(
      checkpointId,
      carId,
      checkpointId,
    );
  }
}

interface BorderQueueRow {
  details: string | null;
  checkpoint_id: string;
  name: string;
  count_truck: number;
  count_live: number;
  count_priority: number;
  truck_last_hour: number | null;
  truck_last_day: number | null;
  pl_wait_hours: string | null;
  updated_at: string;
}

function toBorderCheckpoint(row: BorderQueueRow): BorderCheckpoint {
  return {
    checkpointId: row.checkpoint_id,
    name: row.name,
    details: row.details ? JSON.parse(row.details) : null,
    countTruck: row.count_truck,
    countLive: row.count_live,
    countPriority: row.count_priority,
    truckLastHour: row.truck_last_hour,
    truckLastDay: row.truck_last_day,
    plWaitHours: row.pl_wait_hours,
    updatedAt: row.updated_at,
    estimateDays: null,
  };
}

export function upsertBorderCheckpoint(
  checkpointId: string,
  name: string,
  data: {
    details?: BorderCheckpoint['details'];
    countTruck: number;
    countLive: number;
    countPriority: number;
    truckLastHour: number | null;
    truckLastDay: number | null;
    plWaitHours: string | null;
  },
): void {
  db.prepare(
    `INSERT INTO border_queue (
       checkpoint_id, name, count_truck, count_live, count_priority,
       truck_last_hour, truck_last_day, pl_wait_hours, details, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(checkpoint_id) DO UPDATE SET
       name = excluded.name,
       count_truck = excluded.count_truck,
       count_live = excluded.count_live,
       count_priority = excluded.count_priority,
       truck_last_hour = excluded.truck_last_hour,
       truck_last_day = excluded.truck_last_day,
       pl_wait_hours = excluded.pl_wait_hours,
       details = excluded.details,
       updated_at = excluded.updated_at`,
  ).run(
    checkpointId,
    name,
    data.countTruck,
    data.countLive,
    data.countPriority,
    data.truckLastHour,
    data.truckLastDay,
    data.plWaitHours,
    JSON.stringify(data.details ?? null),
  );
}

export function getBorderCheckpoints(): BorderCheckpoint[] {
  const rows = db
    .prepare(`SELECT * FROM border_queue ORDER BY count_truck DESC`)
    .all() as unknown as BorderQueueRow[];
  return rows.map(toBorderCheckpoint);
}

export function getBorderCheckpoint(
  checkpointId: string,
): BorderCheckpoint | null {
  const row = db
    .prepare(`SELECT * FROM border_queue WHERE checkpoint_id = ?`)
    .get(checkpointId) as BorderQueueRow | undefined;
  return row ? toBorderCheckpoint(row) : null;
}
