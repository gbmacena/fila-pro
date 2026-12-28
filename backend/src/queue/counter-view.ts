import { Prisma } from '@prisma/client';
import { queueDay } from '../common/queue-day';
import type { CounterPresence } from './counter-presence';

// Tudo o que a CounterView precisa do banco, inclusive a senha aberta, de qualquer dia.
export const COUNTER_SELECT = {
  id: true,
  number: true,
  active: true,
  version: true,
  tickets: {
    where: { status: 'CALLING' },
    select: {
      id: true,
      code: true,
      priority: true,
      callCount: true,
      calledAt: true,
      day: true,
    },
  },
} satisfies Prisma.CounterSelect;

type CounterRow = Prisma.CounterGetPayload<{ select: typeof COUNTER_SELECT }>;

export interface CounterView {
  id: string;
  number: number;
  active: boolean;
  version: number;
  // Há uma tela conectada neste balcão.
  inUse: boolean;
  current: null | {
    id: string;
    code: string;
    priority: boolean;
    callCount: number;
    calledAt: Date | null;
    stale: boolean;
  };
}

export function toCounterView(
  { tickets, ...counter }: CounterRow,
  presence: CounterPresence,
) {
  const [open] = tickets;
  return {
    ...counter,
    inUse: presence.isInUse(counter.id),
    current: open
      ? {
          id: open.id,
          code: open.code,
          priority: open.priority,
          callCount: open.callCount,
          calledAt: open.calledAt,
          // Senha de outro dia que ninguém finalizou: o painel mostra, a TV não.
          stale: open.day !== queueDay(),
        }
      : null,
  } satisfies CounterView;
}
