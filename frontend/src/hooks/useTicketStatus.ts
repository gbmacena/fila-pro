"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TicketView } from "@/types";
import { ApiError } from "@/lib/api";
import { openSocket, type ConnectionStatus } from "@/services/socket";
import { ticketService } from "@/services/tickets";

/* Depois disto a senha não muda mais: não há por que manter a conexão. */
const isOver = ({ status }: TicketView) =>
  status === "DONE" || status === "EXPIRED";

/* A senha de quem espera, pelo endereço secreto dela. Busca por HTTP e, se existir, ouve os avisos. */
export function useTicketStatus(ticketToken: string) {
  const [ticket, setTicket] = useState<TicketView | null>(null);
  /* A posição piorou: só acontece quando uma preferencial entra. */
  const [wasPassed, setWasPassed] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const updates = useRef(0);
  const position = useRef<number | null>(null);

  const apply = useCallback((next: TicketView) => {
    const before = position.current;
    position.current = next.position;
    if (next.position !== before) {
      setWasPassed(!!before && !!next.position && next.position > before);
    }
    setError(null);
    setTicket(next);
  }, []);

  const refetch = useCallback(() => {
    const before = updates.current;
    return ticketService.getPublic(ticketToken).then((data) => {
      // Um aviso que chegou no meio do caminho é mais novo que esta resposta.
      if (updates.current === before) apply(data);
    }, setError);
  }, [ticketToken, apply]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const isWatching = !!ticket && !isOver(ticket);

  useEffect(() => {
    if (!isWatching) return;
    // Com a tela bloqueada o celular suspende a conexão: na volta, busca de novo.
    const onVisible = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    const close = openSocket({
      auth: () => ({ ticketToken }),
      onStatus: setConnection,
      on: {
        ticketUpdate: (data: TicketView) => {
          updates.current++;
          apply(data);
        },
      },
    });
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      close();
    };
  }, [ticketToken, isWatching, refetch, apply]);

  return {
    ticket,
    wasPassed,
    isMissing: error instanceof ApiError && error.status === 404,
    /* Só importa enquanto não há senha na tela. */
    error: ticket ? null : error,
    isLost:
      isWatching && (connection === "reconnecting" || connection === "refused"),
    refetch,
  };
}
