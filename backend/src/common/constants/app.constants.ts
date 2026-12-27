export const JWT_SECRET = process.env.JWT_SECRET;
export const JWT_EXPIRES_IN = '12h';

export const CORS_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim())
  : ['http://localhost:3000', 'http://localhost:3001'];

export const TICKET_CODE_PREFIX = 'A';
export const TICKET_CODE_LENGTH = 3;

export const QUEUE_TIME_ZONE = 'America/Sao_Paulo';

export const DEFAULT_AVERAGE_TIME = 3;
export const AVERAGE_TIME_SAMPLE = 20;
// Atendimento acima disso é senha esquecida aberta e não entra na média.
export const MAX_SERVICE_MINUTES = 120;

export enum TicketStatus {
  WAITING = 'WAITING',
  CALLING = 'CALLING',
  DONE = 'DONE',
}

export enum QueueEvents {
  QUEUE_UPDATE = 'queueUpdate',
  PUBLIC_QUEUE_UPDATE = 'publicQueueUpdate',
}
