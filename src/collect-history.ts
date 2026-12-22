import { config } from './config.js';
import { db } from './db.js';
import { refreshBorderData } from './services/border.js';

// The bot writes the same snapshots. Skip a poll if it is already collecting.
function latestSample(): string | null {
  const row = db.prepare('SELECT max(updated_at) AS time FROM border_queue').get();
  return row?.time as string | null;
}

try {
  const previous = latestSample();
  const elapsed = previous ? Date.now() - Date.parse(previous + 'Z') : Infinity;
  if (elapsed < config.borderIntervalMin * 60_000 - 5_000) {
    console.log('Пропуск опроса. Есть свежие данные от', previous, 'UTC');
  } else {
    await refreshBorderData();
    const latest = latestSample();
    if (!latest || latest === previous) throw new Error('Пустой ответ');
    console.log('Статистика сохранена', latest, 'UTC');
  }
} catch {
  console.error('Не удалось обновить статистику пограничных переходов');
  process.exitCode = 1;
} finally {
  db.close();
}
