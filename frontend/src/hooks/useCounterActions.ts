"use client";

import { useCallback, useRef, useState } from "react";
import type { CounterView, StaffState } from "@/types";
import { ApiError, isUncertain } from "@/lib/api";
import { isSessionError } from "@/lib/messages";
import { counterService } from "@/services/queue";

/* Depois de chamar, os botões ficam travados por este tempo: um clique repetido não chama de novo. */
const CALL_LOCK_MS = 800;

const ACTIONS = {
  call: {
    send: counterService.callNext,
    checking: "Conferindo se a chamada valeu",
    notDone: "A chamada não foi feita. Tente de novo.",
    locks: true,
  },
  callTicket: {
    send: counterService.callTicket,
    checking: "Conferindo se a chamada valeu",
    notDone: "A chamada não foi feita. Tente de novo.",
    locks: true,
  },
  recall: {
    send: counterService.recall,
    checking: "Conferindo se a chamada valeu",
    notDone: "A senha não foi chamada de novo. Tente outra vez.",
    locks: true,
  },
  noShow: {
    send: counterService.noShow,
    checking: "Conferindo se a senha saiu da fila",
    notDone: "A senha continua em atendimento. Tente de novo.",
    locks: false,
  },
  finish: {
    send: counterService.finish,
    checking: "Conferindo se o atendimento foi finalizado",
    notDone: "O atendimento não foi finalizado. Tente de novo.",
    locks: false,
  },
};

export type CounterAction = keyof typeof ACTIONS;

/* "unknown": a resposta se perdeu e nem conferir deu. As ações seguem travadas. */
interface Pending {
  action: CounterAction;
  step: "sending" | "checking" | "unknown";
  /* O balcão como a tela mostrava no clique. */
  sent: CounterView;
}

interface Options {
  token: string | null;
  counter: CounterView;
  applyCounter: (counter: CounterView) => void;
  refetch: () => Promise<void>;
  check: () => Promise<StaffState>;
}

/* As ações do balcão, uma por vez. O erro de uma ação fica na tela até a próxima. */
export function useCounterActions({
  token,
  counter,
  applyCounter,
  refetch,
  check,
}: Options) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<unknown>(null);
  const busyRef = useRef(false);

  const release = useCallback(() => {
    busyRef.current = false;
    setPending(null);
  }, []);

  /* A resposta não chegou. Repetir às cegas poderia chamar outra pessoa: antes, pergunta ao
     servidor se a versão do balcão andou. */
  const verify = useCallback(
    async (action: CounterAction, sent: CounterView) => {
      setPending({ action, step: "checking", sent });
      try {
        const { counters } = await check();
        const now = counters.find(({ id }) => id === sent.id);
        if (now && now.version === sent.version) {
          setError(new Error(ACTIONS[action].notDone));
        }
        release();
      } catch (error) {
        if (isSessionError(error)) {
          setError(error);
          release();
        } else {
          setPending({ action, step: "unknown", sent });
        }
      }
    },
    [check, release],
  );

  const run = useCallback(
    async (action: CounterAction, extra?: { ticketId: string }) => {
      if (!token || busyRef.current) return;
      busyRef.current = true;
      setError(null);
      setPending({ action, step: "sending", sent: counter });
      const lock =
        ACTIONS[action].locks &&
        new Promise((resolve) => setTimeout(resolve, CALL_LOCK_MS));

      try {
        applyCounter(await ACTIONS[action].send(token, counter, extra));
      } catch (error) {
        if (isUncertain(error)) return verify(action, counter);
        setError(changedMessage(error) ?? error);
        if (error instanceof ApiError && error.counter) {
          applyCounter(error.counter);
        }
      }
      // O aviso ao vivo traz a fila; se a conexão caiu, esta busca traz.
      void refetch();
      await lock;
      release();
    },
    [token, counter, applyCounter, refetch, verify, release],
  );

  return {
    /* A ação em andamento; enquanto houver uma, as outras esperam. */
    busy: pending?.action ?? null,
    checking:
      pending?.step === "checking" ? ACTIONS[pending.action].checking : null,
    /* Só existe quando não deu para conferir. */
    checkAgain:
      pending?.step === "unknown"
        ? () => void verify(pending.action, pending.sent)
        : null,
    error,
    run,
  };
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
