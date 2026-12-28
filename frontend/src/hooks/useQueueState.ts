"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CounterView, StaffState } from "@/types";
import { mergeCounter, mergeStaffState } from "@/lib/staff-state";
import { queueService } from "@/services/queue";
import { openSocket, type ConnectionStatus } from "@/services/socket";

/* O estado da fila e dos balcões, sempre o mais novo entre HTTP, avisos e respostas das ações. */
export function useQueueState(token: string | null) {
  const [state, setState] = useState<StaffState | null>(null);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<unknown>(null);
  const updates = useRef(0);

  const refetch = useCallback((): Promise<void> => {
    if (!token) return Promise.resolve();
    const before = updates.current;
    return queueService.getState(token).then((data) => {
      setError(null);
      // Um aviso que chegou no meio do caminho é mais novo que esta resposta.
      if (updates.current === before) {
        setState((prev) => mergeStaffState(prev, data));
      }
    }, setError);
  }, [token]);

  const applyCounter = useCallback((counter: CounterView) => {
    setState((prev) => prev && mergeCounter(prev, counter));
  }, []);

  useEffect(() => {
    if (!token) return;
    const close = openSocket({
      auth: { token },
      onStatus: (status) => {
        setConnection(status);
        // A recusa pode ser a sessão que terminou: a resposta por HTTP diz.
        if (status === "refused") void refetch();
      },
      on: {
        queueUpdate: (data: StaffState) => {
          updates.current++;
          setError(null);
          setState((prev) => mergeStaffState(prev, data));
        },
      },
    });
    void refetch();
    return close;
  }, [token, refetch]);

  return { state, connection, error, refetch, applyCounter };
}
