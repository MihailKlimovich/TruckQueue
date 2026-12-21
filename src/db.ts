import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

export const db = new DatabaseSync(config.dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT,
    first_name TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cars (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL REFERENCES users(id),
    plate TEXT NOT NULL,
    country_code TEXT NOT NULL DEFAULT 'EU',
    notify INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'waiting',
    position INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    called_at TEXT,
    UNIQUE(owner_id, country_code, plate)
  );

  CREATE INDEX IF NOT EXISTS idx_cars_owner ON cars(owner_id);
  CREATE INDEX IF NOT EXISTS idx_cars_status ON cars(status);

  CREATE TABLE IF NOT EXISTS border_queue (
    checkpoint_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    count_truck INTEGER NOT NULL DEFAULT 0,
    count_live INTEGER NOT NULL DEFAULT 0,
    count_priority INTEGER NOT NULL DEFAULT 0,
    truck_last_hour INTEGER,
    truck_last_day INTEGER,
    pl_wait_hours TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function hasColumn(table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as {
    name: string;
  }[];
  return cols.some((c) => c.name === column);
}

if (!hasColumn('cars', 'checkpoint_id')) {
  db.exec(`ALTER TABLE cars ADD COLUMN checkpoint_id TEXT`);
}
if (!hasColumn('cars', 'queue_pos')) {
  db.exec(`ALTER TABLE cars ADD COLUMN queue_pos INTEGER`);
}
if (!hasColumn('cars', 'queue_pos_at')) {
  db.exec(`ALTER TABLE cars ADD COLUMN queue_pos_at TEXT`);
}
if (!hasColumn('cars', 'note')) {
  db.exec(`ALTER TABLE cars ADD COLUMN note TEXT NOT NULL DEFAULT ''`);
}
if (!hasColumn('cars', 'notify_mode')) {
  db.exec(`ALTER TABLE cars ADD COLUMN notify_mode TEXT NOT NULL DEFAULT 'default'`);
}
if (!hasColumn('cars', 'documents')) {
  db.exec(`ALTER TABLE cars ADD COLUMN documents TEXT NOT NULL DEFAULT '{}'`);
}
