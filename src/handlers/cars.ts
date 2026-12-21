import type { Bot, Context } from 'grammy';
import { fleetKeyboard } from '../keyboards.js';
import {
  addCar,
  findCar,
  getCars,
  getUserStats,
  removeCar,
  setNotify,
} from '../repo.js';
import { formatCar } from '../utils/format.js';
import { parsePlateList } from '../utils/plate.js';

const pendingAdd = new Set<number>();

function renderFleet(ownerId: number): string {
  const cars = getCars(ownerId);
  if (cars.length === 0) {
    return '🚛 <b>Мой автопарк</b>\n\nУ вас пока нет машин. Нажмите «➕ Добавить машину».';
  }
  const lines = cars.map(formatCar);
  return `🚛 <b>Мой автопарк</b>\n\n${lines.join('\n')}`;
}

export function registerCarHandlers(bot: Bot): void {
  bot.callbackQuery('fleet', async (ctx: Context) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(renderFleet(ctx.from!.id), {
      parse_mode: 'HTML',
      reply_markup: fleetKeyboard(),
    });
  });

  bot.callbackQuery('add_prompt', async (ctx: Context) => {
    await ctx.answerCallbackQuery();
    pendingAdd.add(ctx.from!.id);
    await ctx.reply(
      'Отправьте номер(а) машин. Можно несколько через запятую или с новой строки.\n\n' +
        'Формат: <b>WX 1234A</b> или с кодом страны <b>MD ABC 123</b>.',
      { parse_mode: 'HTML' },
    );
  });

  bot.command('fleet', async (ctx) => {
    await ctx.reply(renderFleet(ctx.from!.id), {
      parse_mode: 'HTML',
      reply_markup: fleetKeyboard(),
    });
  });

  bot.command('add', async (ctx) => {
    const arg = ctx.match?.trim();
    if (!arg) {
      pendingAdd.add(ctx.from!.id);
      await ctx.reply(
        'Отправьте номер(а) машин. Можно несколько через запятую или с новой строки.\n\n' +
          'Формат: <b>WX 1234A</b> или с кодом страны <b>MD ABC 123</b>.',
        { parse_mode: 'HTML' },
      );
      return;
    }
    await processAdd(ctx, ctx.from!.id, arg);
  });

  bot.on('message:text', async (ctx: Context) => {
    const userId = ctx.from?.id;
    const text = ctx.message?.text;
    if (!userId || !text || !pendingAdd.has(userId)) return;
    if (text.startsWith('/')) return;
    pendingAdd.delete(userId);
    await processAdd(ctx, userId, text);
  });

  bot.command('notify', async (ctx) => {
    const arg = ctx.match?.trim();
    if (!arg) {
      await ctx.reply(
        'Укажите номер машины: <code>/notify WX 1234A</code>',
        { parse_mode: 'HTML' },
      );
      return;
    }
    const ownerId = ctx.from!.id;
    const parsed = parsePlateList(arg);
    if (parsed.length !== 1) {
      await ctx.reply('Укажите ровно один номер машины.');
      return;
    }
    const car = findCar(ownerId, parsed[0].countryCode, parsed[0].plate);
    if (!car) {
      await ctx.reply('Такая машина не найдена в вашем автопарке.');
      return;
    }
    setNotify(car.id, !car.notify);
    const state = car.notify ? 'выключены' : 'включены';
    await ctx.reply(
      `🔔 Для машины <b>${car.countryCode} ${car.plate}</b> уведомления ${state}.`,
      { parse_mode: 'HTML' },
    );
  });

  bot.command('remove', async (ctx) => {
    const arg = ctx.match?.trim();
    if (!arg) {
      await ctx.reply('Укажите номер машины: <code>/remove WX 1234A</code>', {
        parse_mode: 'HTML',
      });
      return;
    }
    const ownerId = ctx.from!.id;
    const parsed = parsePlateList(arg);
    if (parsed.length !== 1) {
      await ctx.reply('Укажите ровно один номер машины.');
      return;
    }
    const car = findCar(ownerId, parsed[0].countryCode, parsed[0].plate);
    if (!car) {
      await ctx.reply('Такая машина не найдена в вашем автопарке.');
      return;
    }
    removeCar(car.id);
    await ctx.reply(
      `🗑 Машина <b>${car.countryCode} ${car.plate}</b> убрана из автопарка.`,
      { parse_mode: 'HTML' },
    );
  });
}

async function processAdd(
  ctx: Context,
  ownerId: number,
  text: string,
): Promise<void> {
  const parsed = parsePlateList(text);
  if (parsed.length === 0) {
    await ctx.reply('Не удалось распознать номера. Пример: <b>WX 1234A</b>', {
      parse_mode: 'HTML',
    });
    return;
  }

  const added: string[] = [];
  const existed: string[] = [];
  for (const p of parsed) {
    const existing = findCar(ownerId, p.countryCode, p.plate);
    const car = existing ?? addCar(ownerId, p.countryCode, p.plate);
    const label = `${car.countryCode} ${car.plate}`;
    if (existing) {
      existed.push(label);
    } else {
      added.push(label);
    }
  }

  const parts: string[] = [];
  if (added.length) {
    parts.push(`✅ Добавлено: ${added.map((s) => `<b>${s}</b>`).join(', ')}`);
  }
  if (existed.length) {
    parts.push(
      `ℹ️ Уже были в парке: ${existed.map((s) => `<b>${s}</b>`).join(', ')}`,
    );
  }

  const stats = getUserStats(ownerId);
  parts.push(
    `\n🚛 в автопарке: ${stats.fleet}`,
  );

  await ctx.reply(parts.join('\n'), {
    parse_mode: 'HTML',
    reply_markup: fleetKeyboard(),
  });
}
