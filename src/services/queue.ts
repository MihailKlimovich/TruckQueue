import { shouldNotify } from './alerts.js';
import type { Api } from 'grammy';
import { getQueue, setCarStatus } from '../repo.js';
import type { Car } from '../types.js';

export interface CallResult {
  called: Car[];
}

export function callNextCars(api: Api, count = 1): CallResult {
  const waiting = getQueue().slice(0, count);
  const called: Car[] = [];
  for (const car of waiting) {
    setCarStatus(car.id, 'called');
    if (shouldNotify(car, 'called')) {
      api
        .sendMessage(
          car.ownerId,
          `🔔 Машина <b>${car.countryCode} ${car.plate}</b> вызвана на пункт пропуска (ПП)!\n\n` +
            `Время вызова: ${new Date().toLocaleString('ru-RU')}`,
          { parse_mode: 'HTML' },
        )
        .catch(() => {});
    }
    called.push(car);
  }
  return { called };
}

export function callCarById(api: Api, car: Car): void {
  setCarStatus(car.id, 'called');
  if (shouldNotify(car, 'called')) {
    api
      .sendMessage(
        car.ownerId,
        `🔔 Машина <b>${car.countryCode} ${car.plate}</b> вызвана на пункт пропуска (ПП)!\n\n` +
          `Время вызова: ${new Date().toLocaleString('ru-RU')}`,
        { parse_mode: 'HTML' },
      )
      .catch(() => {});
  }
}
