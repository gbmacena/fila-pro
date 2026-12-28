import type { CounterView, StaffState } from "@/types";

/* Um balcão para os testes; `code` é a senha em atendimento. */
export function counter(
  number: number,
  { code, ...extra }: Partial<CounterView> & { code?: string } = {},
): CounterView {
  return {
    id: `balcao-${number}`,
    number,
    active: true,
    version: 0,
    inUse: false,
    current: code
      ? {
          id: `senha-${code}`,
          code,
          priority: false,
          callCount: 1,
          calledAt: null,
          stale: false,
        }
      : null,
    ...extra,
  };
}

export function staffState(
  counters: CounterView[],
  waiting: string[] = [],
  absent: string[] = [],
): StaffState {
  return {
    counters,
    next: waiting.map((code, index) => ({
      id: `senha-${code}`,
      code,
      priority: false,
      position: index + 1,
      estimatedWait: (index + 1) * 3,
    })),
    total: waiting.length,
    averageTime: 3,
    noShows: absent.map((code) => ({
      id: `senha-${code}`,
      code,
      priority: false,
      calledAt: null,
    })),
  };
}
