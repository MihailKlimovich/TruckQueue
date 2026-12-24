import { shouldNotify } from '../services/alerts.js';
import type { Bot, CommandContext, Context } from 'grammy';
import { config } from '../config.js';
import {
  findCarsByPlate,
  getGlobalStats,
  getQueue,
  setCarStatus,
} from '../repo.js';
import { callCarById, callNextCars } from '../services/queue.js';
import type { Car } from '../types.js';
import { escapeHtml, formatCar } from '../utils/format.js';
import { normalizePlate } from '../utils/plate.js';

function isAdmin(userId: number | undefined): boolean {
  return userId != null && config.adminIds.includes(userId);
}

async function deny(ctx: CommandContext<Context>): Promise<void> {
  await ctx.reply('⛔ Эта команда доступна только администратору.');
}

function resolveCar(arg: string): Car[] {
  const normalized = normalizePlate(arg);
  return findCarsByPlate(normalized.plate);
}

async function renderAdminStats(ctx: CommandContext<Context>): Promise<void> {
  const stats = getGlobalStats();
  const queue = getQueue().slice(0, 10);
  const lines = [
    '📊 <b>Глобальная статистика</b>',
    '',
    `🚛 всего в автопарке: <b>${stats.fleet}</b>`,
    `🟡 в очереди: <b>${stats.waiting}</b>`,
    `🟢 вызваны в ПП: <b>${stats.called}</b>`,
  ];
  if (queue.length > 0) {
    lines.push('', '<i>Очередь (первые 10):</i>');
    lines.push(...queue.map(formatCar));
  }
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export function registerAdminHandlers(bot: Bot): void {
  bot.command('admin', async (ctx) => {
    if (!isAdmin(ctx.from?.id)) return deny(ctx);
    await ctx.reply(
      '<b>🛠 Админ-панель</b>\n\n' +
        '/stats — общая статистика\n' +
        '/enqueue &lt;номер&gt; — поставить машину в очередь\n' +
        '/advance [N] — продвинуть очередь, вызвать N машин (по умолч. 1)\n' +
        '/call &lt;номер&gt; — вызвать конкретную машину в ПП\n' +
        '/pass &lt;номер&gt; — отметить машину проехавшей',
      { parse_mode: 'HTML' },
    );
  });

  bot.command('stats', async (ctx) => {
    if (!isAdmin(ctx.from?.id)) return deny(ctx);
    await renderAdminStats(ctx);
  });

  bot.command('enqueue', async (ctx) => {
    if (!isAdmin(ctx.from?.id)) return deny(ctx);
    const arg = ctx.match?.trim();
    if (!arg) {
      await ctx.reply('Укажите номер: <code>/enqueue WX 1234A</code>', {
        parse_mode: 'HTML',
      });
      return;
    }
    const matches = resolveCar(arg);
    if (matches.length === 0) {
      await ctx.reply('Машина не найдена.');
      return;
    }
    if (matches.length > 1) {
      await ctx.reply(
        'Найдено несколько машин. Уточните код страны:\n' +
          matches.map((c) => `• ${c.countryCode} ${c.plate}`).join('\n'),
      );
      return;
    }
    setCarStatus(matches[0].id, 'waiting');
    const car = matches[0];
    if (shouldNotify(car, 'registered')) {
      await bot.api.sendMessage(car.ownerId, `🚛 ${car.countryCode} ${car.plate} добавлена в очередь TruckQueue.`).catch(() => {});
    }
    const pos = getQueue().findIndex((c) => c.id === car.id) + 1;
    await ctx.reply(
      `✅ Машина <b>${escapeHtml(`${car.countryCode} ${car.plate}`)}</b> поставлена в очередь (позиция ${pos}).`,
      { parse_mode: 'HTML' },
    );
  });

  bot.command('advance', async (ctx) => {
    if (!isAdmin(ctx.from?.id)) return deny(ctx);
    const raw = Number(ctx.match?.trim() || '1');
    const count = Number.isInteger(raw) && raw > 0 ? raw : 1;
    const { called } = callNextCars(bot.api, count);
    if (called.length === 0) {
      await ctx.reply('Очередь пуста — вызывать некого.');
      return;
    }
    const list = called
      .map((c) => `${c.countryCode} ${c.plate}`)
      .map(escapeHtml)
      .join(', ');
    await ctx.reply(
      `🔔 Вызваны в ПП (${called.length}):\n${list}\n\nВладельцы с включёнными уведомлениями получили сообщение.`,
      { parse_mode: 'HTML' },
    );
  });

  bot.command('call', async (ctx) => {
    if (!isAdmin(ctx.from?.id)) return deny(ctx);
    const arg = ctx.match?.trim();
    if (!arg) {
      await ctx.reply('Укажите номер: <code>/call WX 1234A</code>', {
        parse_mode: 'HTML',
      });
      return;
    }
    const matches = resolveCar(arg);
    if (matches.length === 0) {
      await ctx.reply('Машина не найдена.');
      return;
    }
    if (matches.length > 1) {
      await ctx.reply(
        'Найдено несколько машин. Уточните код страны:\n' +
          matches.map((c) => `• ${c.countryCode} ${c.plate}`).join('\n'),
      );
      return;
    }
    callCarById(bot.api, matches[0]);
    await ctx.reply(
      `🔔 Машина <b>${escapeHtml(`${matches[0].countryCode} ${matches[0].plate}`)}</b> вызвана в ПП.`,
      { parse_mode: 'HTML' },
    );
  });

  bot.command('pass', async (ctx) => {
    if (!isAdmin(ctx.from?.id)) return deny(ctx);
    const arg = ctx.match?.trim();
    if (!arg) {
      await ctx.reply('Укажите номер: <code>/pass WX 1234A</code>', {
        parse_mode: 'HTML',
      });
      return;
    }
    const matches = resolveCar(arg);
    if (matches.length === 0) {
      await ctx.reply('Машина не найдена.');
      return;
    }
    setCarStatus(matches[0].id, 'passed');
    await ctx.reply(
      `⚪ Машина <b>${escapeHtml(`${matches[0].countryCode} ${matches[0].plate}`)}</b> отмечена проехавшей.`,
      { parse_mode: 'HTML' },
    );
  });
}
