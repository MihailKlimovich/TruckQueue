import type { Bot } from 'grammy';
import {
  findCar,
  getBorderCheckpoints,
  getCars,
  setCarBorder,
} from '../repo.js';
import {
  computeCarBorder,
  formatDuration,
  formatPlWait,
  getBorderState,
} from '../services/border.js';
import { escapeHtml } from '../utils/format.js';
import { parsePlateList } from '../utils/plate.js';

function splitPlateRest(arg: string): { plate: string; rest: string } {
  const match = arg.match(/^(.+?)\s+([А-Яа-яЁё][\s\S]*)$/);
  if (match) return { plate: match[1].trim(), rest: match[2].trim() };
  return { plate: arg.trim(), rest: '' };
}

function resolveCheckpoint(name: string) {
  const normalized = name.trim().toLowerCase();
  return (
    getBorderCheckpoints().find(
      (cp) => cp.name.toLowerCase() === normalized,
    ) ?? null
  );
}

function range(min: number | null, max: number | null): string {
  if (min == null || max == null || formatDuration(min) === formatDuration(max)) return '';
  return ` (при разном темпе ${formatDuration(min)} — ${formatDuration(max)})`;
}

function renderBorder(ownerId: number): string {
  const { checkpoints, updatedAt } = getBorderState();
  const lines = ['🌐 <b>Граница — текущая обстановка</b>', ''];

  if (checkpoints.length === 0) {
    lines.push('Данные ещё не загружены. Попробуйте через минуту.');
  } else {
    for (const cp of checkpoints) {
      const est =
        cp.estimateDays != null
          ? `≈ ${formatDuration(cp.estimateDays)}`
          : 'нет данных';
      const pl =
        cp.plWaitHours != null
          ? ` · 🇵🇱 ${formatPlWait(cp.plWaitHours)}`
          : '';
      lines.push(
        `📍 <b>${escapeHtml(cp.name)}</b>: 🚚 ${cp.countTruck} в очереди` +
          (cp.countPriority ? ` (${cp.countPriority} приоритет)` : '') +
          `\n   ⏳ ожидание ${est}${range(cp.minDays, cp.maxDays)}${pl}\n   ${cp.forecastNote}`,
      );
    }
  }

  if (updatedAt) {
    lines.push('', `<i>Обновлено: ${updatedAt} UTC</i>`);
  }

  const withBorder = getCars(ownerId)
    .map((car) => computeCarBorder(car))
    .filter((r) => r.border != null);

  if (withBorder.length > 0) {
    lines.push('', '🚛 <b>Мои машины на границе:</b>');
    for (const { car, border } of withBorder) {
      const b = border!;
      const est =
        b.estimateDays != null ? formatDuration(b.estimateDays) : 'нет данных';
      lines.push(
        `• <b>${escapeHtml(`${car.countryCode} ${car.plate}`)}</b> — ${escapeHtml(b.checkpointName)}` +
          `\n   Введено № ${b.queuePos}` +
          (b.estimatedPos == null ? '' : ` → ≈ № ${b.estimatedPos}`) +
          (b.estimateDays == null ? `\n   ${b.forecastNote}` : `, осталось ≈ ${est}${range(b.minDays, b.maxDays)}`) +
          (b.correctionFactor === 1 ? '' : `\n   Поправка по уточнениям ×${b.correctionFactor.toFixed(2)}`),
      );
    }
  }

  lines.push(
    '',
    '<a href="https://mon.declarant.by/zone">Проверить вызов у Белтаможсервиса</a>',
    '<a href="https://booking.declarant.by/">Личный кабинет СЭО</a>',
    'Позиция и время рассчитаны ботом. Для уточнения введите текущее место командой /setpos.',
  );
  return lines.join('\n');
}

export function registerBorderHandlers(bot: Bot): void {
  bot.command('border', async (ctx) => {
    await ctx.reply(renderBorder(ctx.from!.id), {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    });
  });

  bot.command('setpoint', async (ctx) => {
    const arg = ctx.match?.trim();
    if (!arg) {
      await ctx.reply(
        'Укажите машину и пункт пропуска: <code>/setpoint WX 1234A Козловичи</code>',
        { parse_mode: 'HTML' },
      );
      return;
    }
    const { plate, rest } = splitPlateRest(arg);
    const parsed = parsePlateList(plate);
    if (!rest || parsed.length !== 1) {
      await ctx.reply(
        'Формат: <code>/setpoint WX 1234A Козловичи</code>.\nДоступные пункты:\n' +
          getBorderCheckpoints()
            .map((cp) => `• ${escapeHtml(cp.name)}`)
            .join('\n'),
        { parse_mode: 'HTML' },
      );
      return;
    }
    const checkpoint = resolveCheckpoint(rest);
    if (!checkpoint) {
      await ctx.reply(
        'Пункт не найден. Доступные:\n' +
          getBorderCheckpoints()
            .map((cp) => `• ${escapeHtml(cp.name)}`)
            .join('\n'),
        { parse_mode: 'HTML' },
      );
      return;
    }
    const car = findCar(
      ctx.from!.id,
      parsed[0].countryCode,
      parsed[0].plate,
    );
    if (!car) {
      await ctx.reply('Такая машина не найдена в вашем автопарке.');
      return;
    }
    setCarBorder(car.id, checkpoint.checkpointId, null);
    await ctx.reply(
      `✅ Для машины <b>${escapeHtml(`${car.countryCode} ${car.plate}`)}</b> задан пункт <b>${escapeHtml(checkpoint.name)}</b>.`,
      { parse_mode: 'HTML' },
    );
  });

  bot.command('setpos', async (ctx) => {
    const arg = ctx.match?.trim();
    const match = arg ? arg.match(/^(.+?)\s+(\d{1,6})$/) : null;
    if (!match) {
      await ctx.reply(
        'Укажите машину и номер в очереди: <code>/setpos WX 1234A 2311</code>',
        { parse_mode: 'HTML' },
      );
      return;
    }
    const parsed = parsePlateList(match[1]);
    const position = Number(match[2]);
    if (position < 1) {
      await ctx.reply('Место в очереди должно быть больше нуля.');
      return;
    }
    if (parsed.length !== 1) {
      await ctx.reply('Укажите ровно один номер машины.');
      return;
    }
    const ownerId = ctx.from!.id;
    const car = findCar(ownerId, parsed[0].countryCode, parsed[0].plate);
    if (!car) {
      await ctx.reply('Такая машина не найдена в вашем автопарке.');
      return;
    }
    const checkpoint = getBorderCheckpoints().find((cp) => cp.checkpointId === car.checkpointId)?.checkpointId;
    if (!checkpoint) {
      await ctx.reply(
        'Сначала укажите пункт пропуска: <code>/setpoint WX 1234A Козловичи</code>',
        { parse_mode: 'HTML' },
      );
      return;
    }
    setCarBorder(car.id, checkpoint, position);
    const checkpointName =
      getBorderCheckpoints().find((c) => c.checkpointId === checkpoint)?.name ??
      '';
    await ctx.reply(
      `✅ Для машины <b>${escapeHtml(`${car.countryCode} ${car.plate}`)}</b> задана позиция <b>${position}</b> (${escapeHtml(checkpointName)}).\n\n` +
        'Бот будет отслеживать движение очереди и показывать расчётное время до вызова.',
      { parse_mode: 'HTML' },
    );
  });
}
