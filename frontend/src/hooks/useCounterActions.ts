"use client";

import { useCallback, useRef, useState } from "react";
import type { CounterView } from "@/types";
import { ApiError } from "@/lib/api";
import { counterService } from "@/services/queue";

/* Depois de chamar, o botão fica travado por este tempo: um clique repetido não pula ninguém. */
const CALL_LOCK_MS = 800;

const ACTIONS = {
  call: counterService.callNext,
  finish: counterService.finish,
};

export type CounterAction = keyof typeof ACTIONS;

interface Options {
  token: string | null;
  counter: CounterView;
  applyCounter: (counter: CounterView) => void;
  refetch: () => Promise<void>;
}

/* As ações do balcão, uma por vez. O erro de uma ação fica na tela até a próxima. */
export function useCounterActions({
  token,
  counter,
  applyCounter,
  refetch,
}: Options) {
  const [busy, setBusy] = useState<CounterAction | null>(null);
  const [error, setError] = useState<unknown>(null);
  const busyRef = useRef(false);

  const run = useCallback(
    async (action: CounterAction) => {
      if (!token || busyRef.current) return;
      busyRef.current = true;
      setBusy(action);
      setError(null);
      const lock =
        action === "call"
          ? new Promise((resolve) => setTimeout(resolve, CALL_LOCK_MS))
          : null;

      try {
        applyCounter(await ACTIONS[action](token, counter));
      } catch (error) {
        setError(changedMessage(error) ?? error);
        if (error instanceof ApiError && error.counter) {
          applyCounter(error.counter);
        }
      }
      // O aviso ao vivo traz a fila; sem ele, busca.
      await Promise.all([lock, refetch()]);
      busyRef.current = false;
      setBusy(null);
    },
    [token, counter, applyCounter, refetch],
  );

  return { busy, error, run };
}

function changedMessage(error: unknown): Error | null {
  if (!(error instanceof ApiError) || error.code !== "COUNTER_CHANGED") {
    return null;
  }
  const code = error.counter?.current?.code;
  return new Error(
    code
      ? `Este balcão já tinha mudado. A senha atual é ${code}.`
      : "Este balcão já tinha mudado. Ninguém está em atendimento.",
  );
}
