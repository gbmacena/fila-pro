"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { TicketQr, ticketUrl } from "@/components/ticket-qr";
import { TicketSlip } from "@/components/ticket-slip";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { ticketService } from "@/services/tickets";
import { TicketResponse } from "@/types";
import { formatWait, isSessionError, readableError } from "@/lib/messages";

/* Sem isto, a pessoa seguinte leria o QR code da anterior. */
const TICKET_VISIBLE_MS = 45_000;

export default function QueueEntry() {
  // A conta com que esta aba abriu: outra aba pode ter entrado em outra depois.
  const { token, isLoading } = useAuth();
  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [loading, setLoading] = useState<"common" | "priority" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    if (!ticket) return;
    const timer = setTimeout(() => setTicket(null), TICKET_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [ticket]);

  const takeTicket = async (kind: "common" | "priority") => {
    setLoading(kind);
    setError(null);
    setNeedsLogin(false);
    try {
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
              ? "O número aparece na tela quando chegar a sua vez. Pelo celular, você vê quantos faltam."
              : "Você recebe um número e a posição na fila."}
          </p>
        </div>

        {ticket ? (
          <div className="bilhetao cresce" role="status">
            <p className="text-xl font-extrabold">
              {ticket.priority ? "Sua senha preferencial" : "Sua senha"}
            </p>
            <div className="@container my-7">
              <p
                className="num"
                style={{
                  fontSize: `min(9.4rem, 100cqw / ${0.75 + (ticket.code.length - 1) * 0.65})`,
                }}
              >
                {ticket.code}
              </p>
            </div>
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
            <div className="picote" />
            <div className="flex items-center gap-2">
              <TicketQr
                publicToken={ticket.publicToken}
                className="-ml-5 size-[200px] flex-none"
              />
              <p className="text-lg leading-snug">
                Aponte a câmera para acompanhar pelo celular
              </p>
            </div>
            <a className="link lg:hidden" href={ticketUrl(ticket.publicToken)}>
              Abrir neste aparelho
            </a>
            <div className="mt-4 grid gap-3">
              <Button
                variant="outline"
                size="lg"
                onClick={() => window.print()}
              >
                Imprimir
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => setTicket(null)}
              >
                Retirar outra senha
              </Button>
            </div>
            <TicketSlip key={ticket.publicToken} ticket={ticket} />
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
              disabled={isLoading || loading !== null}
            >
              {loading === "common" ? "Gerando senha" : "Gerar minha senha"}
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="mt-4 min-h-16 w-full"
              onClick={() => takeTicket("priority")}
              disabled={isLoading || loading !== null}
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
