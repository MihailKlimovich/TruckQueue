export type CarStatus = 'waiting' | 'called' | 'passed';

export type NotifyMode = 'default' | 'custom' | 'off';

export interface Car {
  id: number;
  ownerId: number;
  plate: string;
  countryCode: string;
  notify: boolean;
  status: CarStatus;
  position: number | null;
  createdAt: string;
  calledAt: string | null;
  checkpointId: string | null;
  queuePos: number | null;
  queuePosAt: string | null;
  note: string;
  notifyMode: NotifyMode;
  documents: Record<string, string>;
}

export interface BorderDetails {
  address: string;
  phone: string;
  countAll: number | null;
  countCar: number | null;
  countBus: number | null;
  countMotorcycle: number | null;
  countBookings: number | null;
  countPassedSCC: number | null;
  carLastHour: number | null;
  carLastDay: number | null;
  busLastHour: number | null;
  busLastDay: number | null;
  motorcycleLastHour: number | null;
  motorcycleLastDay: number | null;
}

export interface BorderCheckpoint {
  details: BorderDetails | null;
  checkpointId: string;
  name: string;
  countTruck: number;
  countLive: number;
  countPriority: number;
  truckLastHour: number | null;
  truckLastDay: number | null;
  plWaitHours: string | null;
  updatedAt: string;
  estimateDays: number | null;
}

export interface CarBorder {
  checkpointId: string;
  checkpointName: string;
  queuePos: number;
  queuePosAt: string;
  countTruck: number;
  estimatedPos: number | null;
  correctionFactor: number;
  minDays: number | null;
  maxDays: number | null;
  forecastNote: string;
  estimateDays: number | null;
  estimatedAt: string | null;
  estimateByText: string | null;
  estimatePlText: string | null;
}
