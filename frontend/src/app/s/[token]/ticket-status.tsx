"use client";

import { useEffect } from "react";
import { Logo } from "@/components/logo";
import { Plate } from "@/components/plate";
import { Button } from "@/components/ui/button";
import { useTicketStatus } from "@/hooks/useTicketStatus";
import { formatWait, readableError } from "@/lib/messages";
import type { TicketView } from "@/types";
import styles from "./ticket.module.css";

/* A senha no celular de quem espera: quantos faltam e, na hora, qual balcão. */
export function TicketStatus({ ticketToken }: { ticketToken: string }) {
  const { ticket, wasPassed, isMissing, error, isLost, refetch } =
    useTicketStatus(ticketToken);

  const isCalling = ticket?.status === "CALLING" && !isLost;
  const title = isCalling ? `Sua vez: balcão ${ticket.counter}` : "Sua senha";
  useEffect(() => {
    document.title = title;
  }, [title]);

  const state = isLost ? "apagada" : isCalling ? "chamando" : "normal";

  return (
    <div className={styles.page} data-estado={state}>
      <header className="barra">
        <Logo />
      </header>
      {ticket && !isMissing ? (
        <main className={styles.body}>
          <h1>{isCalling ? "Sua vez" : "Sua senha"}</h1>
          {/* A chave refaz a subida do número quando a mesma senha é chamada de novo. */}
          <Plate
            key={ticket.callCount}
            code={ticket.code}
            state={state}
            className={styles.plate}
          />
          <div className={styles.news} role="status">
            {isLost ? (
              <p className={styles.main}>
                Sem conexão. Acompanhe pela tela do local.
              </p>
            ) : (
              <News ticket={ticket} wasPassed={wasPassed} />
            )}
          </div>
        </main>
      ) : (
        <main className={styles.body}>
          <div className={styles.message} role="status">
            {isMissing ? (
              <>
                <h1>Senha não encontrada</h1>
                <p>Confira o endereço ou retire outra.</p>
              </>
            ) : error ? (
              <>
                <h1>Não deu para buscar a sua senha</h1>
                <p>{readableError(error)}</p>
                <Button size="lg" onClick={() => void refetch()}>
                  Buscar de novo
                </Button>
              </>
            ) : (
              <h1>Buscando a sua senha</h1>
            )}
          </div>
        </main>
      )}
    </div>
  );
}

function News({
  ticket,
  wasPassed,
}: {
  ticket: TicketView;
  wasPassed: boolean;
}) {
  switch (ticket.status) {
    case "WAITING":
      return (
        <>
          <p className={styles.main}>
            {ticket.position === 1
              ? "Você é a próxima pessoa"
              : `${ticket.position}ª da fila`}
          </p>
          <p>Cerca de {formatWait(ticket.estimatedWait)}</p>
          {wasPassed && (
            <p className={styles.passed}>
              Uma senha preferencial entrou na frente. Você agora é a{" "}
              {ticket.position}ª da fila.
            </p>
          )}
          <p className={styles.note}>
            Deixe esta página aberta. Com a tela bloqueada, ela não avisa.
          </p>
        </>
      );
    case "CALLING":
      return (
        <>
          <p className={styles.counter}>
            Balcão <strong className="num">{ticket.counter}</strong>
          </p>
          {ticket.callCount > 1 && <p>Chamando de novo</p>}
        </>
      );
    case "NO_SHOW":
      return (
        <>
          <p className={styles.main}>Chamamos e ninguém apareceu</p>
          <p>Fale com o atendente.</p>
        </>
      );
    case "DONE":
      return <p className={styles.main}>Atendimento finalizado</p>;
    case "EXPIRED":
      return <p className={styles.main}>Esta senha já foi encerrada</p>;
  }
}
