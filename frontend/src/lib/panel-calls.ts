import type { PanelState } from "@/types";

export type PanelCall = PanelState["calls"][number];

/* Tempo em que uma chamada fica em destaque, contado de quando a tela a recebeu. */
export const CALL_HIGHLIGHT_MS = 8000;
/* Mais que isso na área grande, e ninguém lê de longe. */
const MAX_LARGE = 4;

/* Até quando cada chamada fica em destaque. Zero: já estava lá quando a tela abriu. */
export type CallTimes = Record<string, number>;

/* Cada chamada é única: a mesma senha chamada de novo também é novidade. */
export const callKey = ({ counter, code, callCount }: PanelCall) =>
  `${counter} ${code} ${callCount}`;

/* Chegou um estado: guarda as chamadas dele e começa a contar o tempo das novas. */
export function trackCalls(
  known: CallTimes | null,
  calls: PanelCall[],
  now: number,
): CallTimes {
  return Object.fromEntries(
    calls.map((call) => {
      const key = callKey(call);
      return [key, known ? (known[key] ?? now + CALL_HIGHLIGHT_MS) : 0];
    }),
  );
}

/* Quem aparece grande e quem vai para "Nos balcões". `calls` traz a última chamada primeiro. */
export function arrangeCalls(
  calls: PanelCall[],
  times: CallTimes,
  now: number,
) {
  const isNew = (call: PanelCall) => times[callKey(call)] > now;
  const recent = calls.filter(isNew);
  const large = (recent.length > 0 ? recent : calls).slice(
    0,
    recent.length > 0 ? MAX_LARGE : 1,
  );

  return {
    isCalling: recent.length > 0,
    recent,
    large: [...large].sort(byCounter),
    small: calls
      .filter((call) => !large.includes(call))
      .map((call) => ({ ...call, isNew: isNew(call) }))
      .sort(byCounter),
    /* Quando o próximo destaque termina. */
    nextChange: Math.min(...recent.map((call) => times[callKey(call)])),
  };
}

const byCounter = (a: PanelCall, b: PanelCall) => a.counter - b.counter;
