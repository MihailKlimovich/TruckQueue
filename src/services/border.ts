import {
  getBorderCheckpoint,
  getBorderCheckpoints,
  upsertBorderCheckpoint,
} from '../repo.js';
import type { BorderCheckpoint, Car, CarBorder } from '../types.js';

const BY_TOKEN = 'bts47d5f-6420-4f74-8f78-42e8e4370cc4';
const BY_CHECKPOINT_URL =
  'https://belarusborder.by/info/checkpoint?token=' + BY_TOKEN;
const BY_STATS_URL =
  'https://belarusborder.by/info/monitoring/statistics?token=test&checkpointId=';
const PL_SOAP_URL = 'https://granica.gov.pl/Services/czasyService/soap_granica.php';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/120.0 Safari/537.36';

// Пункты пропуска РБ → код пункта на польской стороне (SOAP granica.gov.pl)
const PL_UNITS: Record<string, string> = {
  Козловичи: 'koroszczyn',
  Берестовица: 'bobrowniki',
  Брузги: 'kuznica',
};

interface ByCheckpoint {
  id: string;
  name: string;
  countTruck: number;
  countLive: number;
  countPriority: number;
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': BROWSER_UA,
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} для ${url}`);
  }
  return res.json();
}

async function fetchByCheckpoints(): Promise<ByCheckpoint[]> {
  const data = (await fetchJson(BY_CHECKPOINT_URL)) as {
    result?: Array<Record<string, unknown>>;
  };
  const rows = Array.isArray(data.result) ? data.result : [];
  return rows.map((r) => ({
    id: String(r.id ?? ''),
    name: String(r.name ?? ''),
    countTruck: Number(r.countTruck ?? 0),
    countLive: Number(r.countLiveQueue ?? 0),
    countPriority: Number(r.countPriority ?? 0),
  }));
}

async function fetchByStats(
  checkpointId: string,
): Promise<{ truckLastHour: number | null; truckLastDay: number | null }> {
  const data = (await fetchJson(BY_STATS_URL + checkpointId)) as Record<
    string,
    unknown
  >;
  const toNum = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  return {
    truckLastHour: toNum(data.truckLastHour),
    truckLastDay: toNum(data.truckLastDay),
  };
}

function warsawNow(): {
  rok: string;
  miesiac: string;
  dzien: string;
  godzina: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type: string): string =>
    parts.find((p) => p.type === type)?.value ?? '';
  return {
    rok: get('year'),
    miesiac: get('month'),
    dzien: get('day'),
    godzina: get('hour'),
  };
}

function soapEnvelope(unit: string, t: ReturnType<typeof warsawNow>): string {
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/" ` +
    `xmlns:ns1="granicaServiceOriginal" xmlns:xsd="http://www.w3.org/2001/XMLSchema" ` +
    `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ` +
    `SOAP-ENV:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">\n` +
    `<SOAP-ENV:Body>\n<ns1:getCzasyWszystko>\n<dane_in_wszystko xsi:type="ns1:getCzasyReq">\n` +
    `<jednostka xsi:type="xsd:string">${unit}</jednostka>\n` +
    `<rok xsi:type="xsd:string">${t.rok}</rok>\n` +
    `<miesiac xsi:type="xsd:string">${t.miesiac}</miesiac>\n` +
    `<dzien xsi:type="xsd:string">${t.dzien}</dzien>\n` +
    `<godzina xsi:type="xsd:string">${t.godzina}</godzina>\n` +
    `</dane_in_wszystko>\n</ns1:getCzasyWszystko>\n</SOAP-ENV:Body>\n</SOAP-ENV:Envelope>`
  );
}

async function fetchPlWait(unit: string): Promise<string | null> {
  const res = await fetch(PL_SOAP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      SOAPAction: 'getCzasyWszystko',
      'User-Agent': BROWSER_UA,
    },
    body: soapEnvelope(unit, warsawNow()),
  });
  if (!res.ok) return null;
  const xml = await res.text();
  const match = xml.match(
    /<czas_ciezarowe_wyjazd[^>]*>([^<]*)<\/czas_ciezarowe_wyjazd>/,
  );
  if (!match) return null;
  const value = match[1].trim();
  return value === '-' ? null : value;
}

export function estimateDays(
  queue: number,
  truckLastDay: number | null,
): number | null {
  if (!truckLastDay || truckLastDay <= 0 || queue <= 0) return null;
  return queue / truckLastDay;
}

export function formatDuration(days: number | null): string {
  if (days == null || !Number.isFinite(days) || days < 0) return '—';
  const totalHours = Math.round(days * 24);
  const d = Math.floor(totalHours / 24);
  const h = totalHours % 24;
  if (d <= 0) return `${h} ч`;
  return `${d} дн ${h} ч`;
}

export function formatPlWait(value: string | null): string {
  if (!value) return 'нет данных';
  return value.endsWith(' ч') ? value : `${value} ч`;
}

export async function refreshBorderData(): Promise<void> {
  const checkpoints = await fetchByCheckpoints();
  for (const cp of checkpoints) {
    let stats: { truckLastHour: number | null; truckLastDay: number | null } = {
      truckLastHour: null,
      truckLastDay: null,
    };
    try {
      stats = await fetchByStats(cp.id);
    } catch (err) {
      console.error(`Статистика ${cp.name} недоступна:`, (err as Error).message);
    }

    let plWaitHours: string | null = null;
    const plUnit = PL_UNITS[cp.name];
    if (plUnit) {
      try {
        plWaitHours = await fetchPlWait(plUnit);
      } catch (err) {
        console.error(`Польская сторона ${plUnit} недоступна:`, (err as Error).message);
      }
    }

    upsertBorderCheckpoint(cp.id, cp.name, {
      countTruck: cp.countTruck,
      countLive: cp.countLive,
      countPriority: cp.countPriority,
      truckLastHour: stats.truckLastHour,
      truckLastDay: stats.truckLastDay,
      plWaitHours,
    });
  }
}

export function getBorderState(): {
  checkpoints: BorderCheckpoint[];
  updatedAt: string | null;
} {
  const rows = getBorderCheckpoints().map((cp) => ({
    ...cp,
    estimateDays: estimateDays(
      cp.countLive > 0 ? cp.countLive : cp.countTruck,
      cp.truckLastDay,
    ),
  }));
  const updatedAt =
    rows.length > 0
      ? rows.reduce((max, r) => (r.updatedAt > max ? r.updatedAt : max), '')
      : null;
  return { checkpoints: rows, updatedAt };
}

function byTimeText(date: Date): string {
  const parts = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Minsk',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string): string =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${get('weekday')} ${get('day')}.${get('month')}, ${get('hour')}:${get('minute')}`;
}

function plTimeText(date: Date): string {
  const parts = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Warsaw',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string): string =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${get('hour')}:${get('minute')}`;
}

export function computeCarBorder(
  car: Car,
): { car: Car; border: CarBorder | null } {
  if (!car.checkpointId || car.queuePos == null || car.queuePos < 1) {
    return { car, border: null };
  }
  const checkpoint = getBorderCheckpoint(car.checkpointId);
  if (!checkpoint) return { car, border: null };

  const passedDays = car.queuePosAt
    ? Math.max(
        0,
        (Date.now() - Date.parse(car.queuePosAt + 'Z')) / (24 * 60 * 60 * 1000),
      )
    : 0;
  const passed = (checkpoint.truckLastDay ?? 0) * passedDays;
  const estimatedPos = Math.max(1, Math.round(car.queuePos - passed));
  const days = estimateDays(estimatedPos, checkpoint.truckLastDay);
  const estimatedAt = days != null ? new Date(Date.now() + days * 86400_000) : null;

  return {
    car,
    border: {
      checkpointId: checkpoint.checkpointId,
      checkpointName: checkpoint.name,
      queuePos: car.queuePos,
      queuePosAt: car.queuePosAt ?? '',
      countTruck: checkpoint.countTruck,
      estimatedPos,
      estimateDays: days,
      estimatedAt: estimatedAt ? estimatedAt.toISOString() : null,
      estimateByText: estimatedAt ? byTimeText(estimatedAt) : null,
      estimatePlText: estimatedAt ? plTimeText(estimatedAt) : null,
    },
  };
}

export function listCheckpointNames(): string[] {
  return getBorderCheckpoints().map((cp) => cp.name);
}
