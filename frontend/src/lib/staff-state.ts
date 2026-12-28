import type { CounterView, StaffState } from "@/types";

/*
 * Junta o estado que chegou ao que a tela já sabe. Um aviso lido antes da minha ação pode
 * chegar depois dela: em cada balcão vale a maior versão.
 */
export function mergeStaffState(
  prev: StaffState | null,
  incoming: StaffState,
): StaffState {
  const known = new Map(prev?.counters.map((item) => [item.id, item]));
  return withoutOpen({
    ...incoming,
    counters: incoming.counters.map((item) => newest(known.get(item.id), item)),
  });
}

/* Resultado de uma ação: a resposta traz só o balcão. */
export function mergeCounter(
  state: StaffState,
  counter: CounterView,
): StaffState {
  const isNew = !state.counters.some(({ id }) => id === counter.id);
  return withoutOpen({
    ...state,
    counters: isNew
      ? [...state.counters, counter].sort((a, b) => a.number - b.number)
      : state.counters.map((item) =>
          item.id === counter.id ? newest(item, counter) : item,
        ),
  });
}

const newest = (known: CounterView | undefined, incoming: CounterView) =>
  known && known.version > incoming.version
    ? // Entrar e sair de um balcão não muda a versão: a presença é sempre a que chegou.
      { ...known, inUse: incoming.inUse }
    : incoming;

/* Quem já foi chamado sai da fila, mesmo que a lista seja de antes da chamada. */
function withoutOpen(state: StaffState): StaffState {
  const open = new Set(state.counters.map(({ current }) => current?.id));
  const next = state.next.filter(({ id }) => !open.has(id));
  return {
    ...state,
    next,
    total: state.total - (state.next.length - next.length),
  };
}
