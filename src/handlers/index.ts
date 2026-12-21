import type { Bot } from 'grammy';
import { registerAdminHandlers } from './admin.js';
import { registerBorderHandlers } from './border.js';
import { registerCarHandlers } from './cars.js';
import { registerQueueHandlers } from './queue.js';
import { registerStart } from './start.js';

export function registerHandlers(bot: Bot): void {
  registerStart(bot);
  registerCarHandlers(bot);
  registerQueueHandlers(bot);
  registerBorderHandlers(bot);
  registerAdminHandlers(bot);
}
