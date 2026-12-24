import { refreshAlerts } from './services/alerts.js';
import { bot } from './bot.js';
import { config } from './config.js';
import { startServer } from './server.js';
import { refreshBorderData } from './services/border.js';

startServer();

async function pollBorder(): Promise<void> {
  try {
    await refreshBorderData();
    console.log('🌐 Данные о границе обновлены');
  } catch (err) {
    console.error('⚠️ Не удалось обновить данные о границе:', (err as Error).message);
  }
}

pollBorder();
setInterval(() => void refreshAlerts(bot.api), 60_000);
setInterval(pollBorder, config.borderIntervalMin * 60 * 1000);

bot
  .start({
    onStart: (me) => {
      console.log(`✅ Бот запущен: @${me.username}`);
    },
  })
  .catch((err) => {
    console.error(
      '⚠️ Бот не запустился — проверьте BOT_TOKEN в .env.',
    );
    console.error(err.message);
  });
