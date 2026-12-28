"use client";

import { useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { ticketService } from "@/services/tickets";
import { TicketResponse } from "@/types";
import { formatWait, isSessionError, readableError } from "@/lib/messages";

export default function QueueEntry() {
  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [loading, setLoading] = useState<"common" | "priority" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);

  const takeTicket = async (kind: "common" | "priority") => {
    setLoading(kind);
    setError(null);
    setNeedsLogin(false);
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setNeedsLogin(true);
        setError("Este aparelho ainda não entrou em nenhuma conta.");
        return;
      }

      const response = await ticketService.createTicket(
        token,
        kind === "priority",
      );
      setTicket(response);
    } catch (error: unknown) {
      setNeedsLogin(isSessionError(error));
      setError(readableError(error));
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="pagina-bilhete">
      <header className="barra">
        <Logo />
        <Link className="link" href="/dashboard">
          Ir para o painel
        </Link>
      </header>
      <main>
        <div className="fala">
          <h1>
            {ticket ? "Agora é só esperar a chamada" : "Retire sua senha"}
          </h1>
          <p>
            {ticket
              ? "Anote ou fotografe o número. Ele aparece na tela quando chegar a sua vez."
              : "Você recebe um número e a posição na fila."}
          </p>
        </div>

        {ticket ? (
          <div className="bilhetao cresce" role="status">
            <p className="text-xl font-extrabold">
              {ticket.priority ? "Sua senha preferencial" : "Sua senha"}
            </p>
            <p
              className="num my-7"
              style={{
                fontSize: `min(${ticket.code.length > 4 ? "7.6rem" : "9.4rem"}, ${ticket.code.length > 4 ? 25 : 30}vw)`,
              }}
            >
              {ticket.code}
            </p>
            {ticket.position !== null && (
              <>
                <div className="picote" />
                <dl className="grid gap-2 text-xl">
                  <div className="flex justify-between gap-4">
                    <dt>Posição na fila</dt>
                    <dd className="font-extrabold">{ticket.position}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt>Espera estimada</dt>
                    <dd className="font-extrabold">
                      {formatWait(ticket.estimatedWait)}
                    </dd>
                  </div>
                </dl>
              </>
            )}
            <Button
              variant="outline"
              size="lg"
              className="mt-7 w-full"
              onClick={() => setTicket(null)}
            >
              Retirar outra senha
            </Button>
          </div>
        ) : (
          <div className="bilhetao">
            <p className="text-xl font-extrabold">Toque para entrar na fila</p>
            <div className="picote" />
            {error && (
              <div className="aviso mb-5" role="alert">
                <span>{error}</span>
                {needsLogin && (
                  <Link className="link" href="/login">
                    Entrar na conta
                  </Link>
                )}
              </div>
            )}
            <Button
              size="lg"
              className="min-h-28 w-full text-3xl"
              onClick={() => takeTicket("common")}
              disabled={loading !== null}
            >
              {loading === "common" ? "Gerando senha" : "Gerar minha senha"}
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="mt-4 min-h-16 w-full"
              onClick={() => takeTicket("priority")}
              disabled={loading !== null}
              aria-describedby="preferencial"
            >
              {loading === "priority" ? "Gerando senha" : "Senha preferencial"}
            </Button>
            <p id="preferencial" className="mt-3">
              Para quem tem direito a atendimento prioritário.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
