import type { Bot, Context } from 'grammy';
import { fleetKeyboard } from '../keyboards.js';
import { getCars, getUserStats } from '../repo.js';
import { formatCar } from '../utils/format.js';

function renderQueue(ownerId: number): string {
  const stats = getUserStats(ownerId);
  const lines = [
    '🚚 <b>Очередь</b>',
    '',
    '<i>Ваша статистика:</i>',
    `🚛 в автопарке: <b>${stats.fleet}</b>`,
    `🟡 в очереди: <b>${stats.waiting}</b>`,
    `🟢 вызваны в ПП: <b>${stats.called}</b>`,
  ];

  const cars = getCars(ownerId).filter(
    (c) => c.status === 'waiting' && c.position != null,
  );
  if (cars.length > 0) {
    lines.push('', '<i>Ваши машины в очереди:</i>');
    lines.push(...cars.map(formatCar));
  }

  return lines.join('\n');
}

export function registerQueueHandlers(bot: Bot): void {
  bot.callbackQuery('queue', async (ctx: Context) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(renderQueue(ctx.from!.id), {
      parse_mode: 'HTML',
      reply_markup: fleetKeyboard(),
    });
  });

  bot.command('queue', async (ctx) => {
    await ctx.reply(renderQueue(ctx.from!.id), {
      parse_mode: 'HTML',
      reply_markup: fleetKeyboard(),
    });
  });
}
