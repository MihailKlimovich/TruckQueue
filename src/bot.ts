import { Bot } from 'grammy';
import { config } from './config.js';
import { registerHandlers } from './handlers/index.js';
import { upsertUser } from './repo.js';

export const bot = new Bot(config.botToken);

bot.use(async (ctx, next) => {
  if (ctx.from) {
    upsertUser(ctx.from.id, ctx.from.username, ctx.from.first_name);
  }
  await next();
});

registerHandlers(bot);

bot.catch((err) => {
  console.error('Ошибка обработки обновления:', err.error);
});
