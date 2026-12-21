import type { Car, CarStatus } from '../types.js';

export const STATUS_LABELS: Record<CarStatus, string> = {
  waiting: '🟡 в очереди',
  called: '🟢 вызвана в ПП',
  passed: '⚪ проехала',
};

export function statusLabel(car: Car): string {
  if (car.status === 'waiting' && car.position == null) {
    return '⚪ не в 30';
  }
  return STATUS_LABELS[car.status];
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatCar(car: Car): string {
  const pos = car.position != null ? ` · поз. ${car.position}` : '';
  const notify = car.notify ? ' 🔔' : '';
  const plate = escapeHtml(`${car.countryCode} ${car.plate}`);
  return `• <b>${plate}</b> — ${statusLabel(car)}${pos}${notify}`;
}
