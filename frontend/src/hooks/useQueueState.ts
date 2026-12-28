"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CounterView, StaffState } from "@/types";
import { ACTION_TIMEOUT_MS } from "@/lib/api";
import { mergeCounter, mergeStaffState } from "@/lib/staff-state";
import { tabId } from "@/lib/tab-id";
import { queueService } from "@/services/queue";
import { openSocket, type ConnectionStatus } from "@/services/socket";

/* "busy": já estava aberto em outra tela. "taken": outra tela assumiu. */
export type SeatConflict = "busy" | "taken";

/*
 * O estado da fila e dos balcões, sempre o mais novo entre HTTP, avisos e respostas das ações.
 * Com `counterId`, o servidor também sabe que esta tela está naquele balcão.
 */
export function useQueueState(token: string | null, counterId?: string) {
  const [state, setState] = useState<StaffState | null>(null);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<unknown>(null);
  const [conflict, setConflict] = useState<SeatConflict | null>(null);
  const [claims, setClaims] = useState(0);
  const updates = useRef(0);
  const takingOver = useRef(false);

  const load = useCallback(
    (timeout?: number): Promise<StaffState> => {
      const before = updates.current;
      return queueService.getState(token ?? "", timeout).then((data) => {
        setError(null);
        // Um aviso que chegou no meio do caminho é mais novo que esta resposta.
        if (updates.current === before) {
          setState((prev) => mergeStaffState(prev, data));
        }
        return data;
      });
    },
    [token],
  );
  const refetch = useCallback(
    (): Promise<void> => load().then(() => {}, setError),
    [load],
  );
  /* Depois de uma resposta perdida: diz o que ficou gravado, ou lança. */
  const check = useCallback(() => load(ACTION_TIMEOUT_MS), [load]);

  const applyCounter = useCallback((counter: CounterView) => {
    setState((prev) => prev && mergeCounter(prev, counter));
  }, []);

  /* Fica com o balcão mesmo que outra tela esteja nele. */
  const takeOver = useCallback(() => {
    takingOver.current = true;
    setClaims((count) => count + 1);
  }, []);

  useEffect(() => {
    if (token) void refetch();
  }, [token, refetch]);

  useEffect(() => {
    if (!token) return;
    return openSocket({
      auth: () => ({
        token,
        ...(counterId && {
          counterId,
          tabId: tabId(),
          takeOver: takingOver.current,
        }),
      }),
      onStatus: (status) => {
        setConnection(status);
        if (status === "online") {
          // Só vale uma vez: senão, uma reconexão tomaria o balcão de volta sozinha.
          if (counterId) takingOver.current = false;
          // Se o balcão continuar ocupado, o servidor avisa em seguida.
          setConflict(null);
        }
        // A recusa pode ser a sessão que terminou: a resposta por HTTP diz.
        if (status === "refused") void refetch();
      },
      on: {
        queueUpdate: (data: StaffState) => {
          updates.current++;
          setError(null);
          setState((prev) => mergeStaffState(prev, data));
        },
        counterBusy: () => setConflict("busy"),
        counterTaken: () => setConflict("taken"),
      },
    });
  }, [token, counterId, claims, refetch]);

  return {
    state,
    connection,
    error,
    conflict,
    refetch,
    check,
    applyCounter,
    takeOver,
  };
}
