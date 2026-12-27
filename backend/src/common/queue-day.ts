import { QUEUE_TIME_ZONE } from './constants/app.constants';

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: QUEUE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Dia da fila (AAAA-MM-DD) no horário de Brasília, qualquer que seja o fuso do servidor.
export function queueDay(date = new Date()): string {
  return dayFormat.format(date);
}
