import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Отсутствует обязательная переменная окружения: ${name}`);
  }
  return value;
}

export const config = {
  botToken: required('BOT_TOKEN'),
  adminIds: (process.env.ADMIN_IDS ?? '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0),
  dbPath: process.env.DB_PATH ?? 'data.db',
  port: Number(process.env.PORT ?? '3000'),
  webAppUrl: process.env.WEBAPP_URL ?? '',
  borderIntervalMin: Number(process.env.BORDER_INTERVAL_MIN ?? '15'),
};
