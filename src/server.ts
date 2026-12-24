import { getAlerts, saveAlerts } from './services/alerts.js';
import { bot } from './bot.js';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import {
  addCar,
  findCar,
  findCarById,
  getCars,
  getBorderCheckpoint,
  getUserStats,
  removeCar,
  setCarBorder,
  setCarDocuments,
  setCarNote,
  setCarNotifyMode,
  setNotify,
  upsertUser,
} from './repo.js';
import { computeCarBorder, getBorderState } from './services/border.js';
import { parsePlateList } from './utils/plate.js';

const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));
const ROOT = resolve(PUBLIC_DIR);

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) req.destroy();
    });
    req.on('end', () => resolveBody(data));
    req.on('error', reject);
  });
}

export function verifyInitData(initData: string): number | null {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  const age = Date.now() / 1000 - Number(params.get('auth_date'));
  if (!hash || !Number.isFinite(age) || age < -60 || age >= 86400) return null;

  const dataCheckString = Array.from(params.entries())
    .filter(([key]) => key !== 'hash')
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');

  const secretKey = createHmac('sha256', 'WebAppData')
    .update(config.botToken)
    .digest();
  const calculated = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (calculated !== hash) return null;

  try {
    const user = JSON.parse(params.get('user') ?? '{}') as { id?: number };
    const id = Number(user.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

function resolveUserId(req: IncomingMessage): number | null {
  const initData = String(req.headers['x-telegram-init-data'] ?? '');
  if (initData) return verifyInitData(initData);
  // A tunnel also connects from loopback. Never authorize demo IDs by IP alone.
  if (process.env.ALLOW_DEMO !== 'true' || config.webAppUrl.startsWith('https://')) return null;
  const id = Number(req.headers['x-demo-user-id']);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function buildState(userId: number) {
  const cars = getCars(userId).map((car) => {
    const { border } = computeCarBorder(car);
    return { ...car, border };
  });
  return {
    user: { id: userId },
    stats: getUserStats(userId),
    cars,
  };
}

async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  res.setHeader('Cache-Control', 'private, no-store');
  const method = req.method ?? 'GET';

  if (url.pathname === '/api/settings') {
    const init = String(req.headers['x-telegram-init-data'] ?? '');
    const owner = init ? verifyInitData(init) : null;
    const verified = owner !== null;
    if (method === 'POST') {
      if (!verified) return sendJson(res, 401, { error: 'Откройте приложение заново в Telegram' });
      let data;
      try { data = JSON.parse(await readBody(req)); } catch { data = null; }
      if (!data || !saveAlerts(owner, data)) return sendJson(res, 400, { error: 'Некорректные настройки' });
    }
    return sendJson(res, 200, {
      verified: Boolean(verified), alerts: verified ? getAlerts(owner) : null,
      botName: bot.isInited() ? bot.botInfo.username : process.env.BOT_USERNAME || '',
      support: process.env.SUPPORT_EMAIL || '',
    });
  }
  if (method === 'GET' && url.pathname === '/api/state') {
    const userId = resolveUserId(req);
    if (!userId) return sendJson(res, 401, { error: 'unauthorized' });
    upsertUser(userId);
    return sendJson(res, 200, buildState(userId));
  }

  if (method === 'GET' && url.pathname === '/api/border') {
    return sendJson(res, 200, getBorderState());
  }

  let body: Record<string, unknown> = {};
  if (method === 'POST') {
    try {
      body = JSON.parse((await readBody(req)) || '{}') as Record<string, unknown>;
    } catch {
      return sendJson(res, 400, { error: 'invalid json' });
    }
  }

  const userId = resolveUserId(req);
  if (!userId) return sendJson(res, 401, { error: 'unauthorized' });
  upsertUser(userId);

  if (method === 'POST' && url.pathname === '/api/cars') {
    const plates = parsePlateList(String(body.plates ?? ''));
    let added = 0;
    let existed = 0;
    for (const p of plates) {
      if (findCar(userId, p.countryCode, p.plate)) {
        existed += 1;
      } else {
        addCar(userId, p.countryCode, p.plate);
        added += 1;
      }
    }
    return sendJson(res, 200, { ...buildState(userId), added, existed });
  }

  if (method === 'POST' && url.pathname === '/api/notify') {
    const car = findCarById(Number(body.carId));
    if (!car || car.ownerId !== userId) {
      return sendJson(res, 404, { error: 'car not found' });
    }
    setNotify(car.id, Boolean(body.value));
    return sendJson(res, 200, buildState(userId));
  }

  if (method === 'POST' && url.pathname === '/api/remove') {
    const car = findCarById(Number(body.carId));
    if (!car || car.ownerId !== userId) {
      return sendJson(res, 404, { error: 'car not found' });
    }
    removeCar(car.id);
    return sendJson(res, 200, buildState(userId));
  }

  if (method === 'POST' && url.pathname === '/api/border-config') {
    const car = findCarById(Number(body.carId));
    if (!car || car.ownerId !== userId) {
      return sendJson(res, 404, { error: 'car not found' });
    }
    const checkpointId = String(body.checkpointId ?? '').trim();
    if (!getBorderCheckpoint(checkpointId)) {
      return sendJson(res, 400, { error: 'Выберите пункт пропуска' });
    }
    const queuePos = body.queuePos == null ? null : Number(body.queuePos);
    if (queuePos != null && (!Number.isInteger(queuePos) || queuePos < 1 || queuePos > 999999)) {
      return sendJson(res, 400, { error: 'Введите место от 1 до 999999' });
    }
    setCarBorder(car.id, checkpointId, queuePos);
    return sendJson(res, 200, buildState(userId));
  }

  if (method === 'POST' && url.pathname === '/api/car-config') {
    const car = findCarById(Number(body.carId));
    if (!car || car.ownerId !== userId) {
      return sendJson(res, 404, { error: 'car not found' });
    }
    if (typeof body.note === 'string') {
      setCarNote(car.id, body.note);
    }
    if (body.notifyMode === 'default' || body.notifyMode === 'custom' || body.notifyMode === 'off') {
      setCarNotifyMode(car.id, body.notifyMode);
    }
    if (body.documents && typeof body.documents === 'object') {
      setCarDocuments(
        car.id,
        body.documents as Record<string, string>,
      );
    }
    return sendJson(res, 200, buildState(userId));
  }

  sendJson(res, 404, { error: 'not found' });
}

async function serveStatic(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
): Promise<void> {
  const relative = pathname === '/' ? '/index.html' : pathname;
  const full = resolve(ROOT, '.' + relative);
  if (!full.startsWith(ROOT + sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  try {
    const data = await readFile(full);
    const mime = MIME[extname(full).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}

export function startServer(): void {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
      } else {
        await serveStatic(req, res, url.pathname);
      }
    } catch (err) {
      console.error('Ошибка сервера:', err);
      sendJson(res, 500, { error: 'internal error' });
    }
  });

  server.listen(config.port, '127.0.0.1', () => {
    console.log(`🌐 Веб-приложение: http://localhost:${config.port}`);
  });
}
