import type { Bot, Context } from 'grammy';
import { mainMenu } from '../keyboards.js';

const WELCOME = `<b>🚛 TIR Queue Bot</b>

Бот для водителей, которые стоят в очереди на границе.

Нажмите <b>«🚛 Открыть приложение»</b>, чтобы загрузить страницу с автопарком и очередью.

<i>Что умеет бот:</i>
➕ Добавляйте машины в автопарк
🚚 Следите за очередью на пункт пропуска
🌐 Получайте актуальные данные о границе (очередь, время ожидания)
🔔 Получайте уведомления, когда машину вызвали в ПП

<i>Команды:</i>
/add — добавить машину (можно несколько через запятую)
/fleet — мой автопарк
/queue — состояние очереди
/border — очередь и время ожидания на границе
/setpoint &lt;номер&gt; &lt;пункт&gt; — указать пункт пропуска машины
/setpos &lt;номер&gt; &lt;позиция&gt; — указать номер машины в очереди
/notify &lt;номер&gt; — вкл/выкл «звонить мне по этой машине»
/remove &lt;номер&gt; — убрать машину
/help — помощь

Выберите действие:`;

export function registerStart(bot: Bot): void {
  bot.command('start', async (ctx) => {
    await ctx.reply(WELCOME, { parse_mode: 'HTML', reply_markup: mainMenu() });
  });

  bot.command('help', async (ctx) => {
    await ctx.reply(WELCOME, { parse_mode: 'HTML', reply_markup: mainMenu() });
  });

  bot.callbackQuery('menu', async (ctx: Context) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(WELCOME, { parse_mode: 'HTML', reply_markup: mainMenu() });
  });
}
