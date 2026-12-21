import { InlineKeyboard } from 'grammy';
import { config } from './config.js';

export function mainMenu(): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  // Telegram разрешает в web_app-кнопке только HTTPS-ссылки
  if (config.webAppUrl.startsWith('https://')) {
    keyboard.webApp('🚛 Открыть приложение', config.webAppUrl).row();
  }
  keyboard
    .text('📋 Мой автопарк', 'fleet')
    .text('🚚 Очередь', 'queue')
    .row()
    .text('➕ Добавить машину', 'add_prompt');
  return keyboard;
}

export function fleetKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('🚚 Очередь', 'queue')
    .text('➕ Добавить машину', 'add_prompt')
    .row()
    .text('🏠 Меню', 'menu');
}
