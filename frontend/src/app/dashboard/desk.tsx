"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CounterView, StaffState } from "@/types";
import { NoShows } from "@/components/no-shows";
import { Plate } from "@/components/plate";
import { TicketSlip } from "@/components/ticket-slip";
import { Button } from "@/components/ui/button";
import { useCounterActions } from "@/hooks/useCounterActions";
import type { SeatConflict, useQueueState } from "@/hooks/useQueueState";
import { useTicket } from "@/hooks/useTicket";
import { formatWait, isSessionError, readableError } from "@/lib/messages";
import styles from "./dashboard.module.css";

interface DeskProps {
  token: string;
  state: StaffState;
  counter: CounterView;
  isLost: boolean;
  loadError: unknown;
  conflict: SeatConflict | null;
  queue: Pick<
    ReturnType<typeof useQueueState>,
    "applyCounter" | "refetch" | "check" | "takeOver"
  >;
  onLeave: () => void;
}

/* O painel de um balcão: a senha dele, as ações e a fila de todos. */
export function Desk({
  token,
  state,
  counter,
  isLost,
  loadError,
  conflict,
  queue,
  onLeave,
}: DeskProps) {
  const {
    busy,
    checking,
    checkAgain,
    error: actionError,
    run,
  } = useCounterActions({ token, counter, ...queue });
  const {
    ticket,
    createTicket,
    isLoading: isIssuing,
    error: issueError,
    reset: resetTicket,
  } = useTicket(token, { onSuccess: () => void queue.refetch() });
  const [calling, setCalling] = useState<string | null>(null);
  const [skippedId, setSkippedId] = useState<string | null>(null);

  const { next, total, counters, noShows } = state;
  const { current } = counter;
  const canCall = next.length > 0 && !conflict;
  const nextCode = next[0]?.code ?? null;
  const others = counters.filter(
    ({ id, active, current }) => id !== counter.id && (active || current),
  );

  /* Só vira recado quando a senha aparece mesmo em Não vieram. */
  const skipped = noShows.find(({ id }) => id === skippedId);

  const act = useCallback(
    (...args: Parameters<typeof run>) => {
      resetTicket();
      setSkippedId(null);
      void run(...args);
    },
    [resetTicket, run],
  );

  const callNext = useCallback(() => {
    if (!canCall || busy) return;
    setCalling(nextCode);
    act("call");
  }, [canCall, busy, nextCode, act]);

  const noShow = () => {
    act("noShow");
    setSkippedId(current?.id ?? null);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "F2") return;
      event.preventDefault();
      if (!event.repeat) callNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [callNext]);

  const issue = async (priority: boolean) => {
    setSkippedId(null);
    try {
      await createTicket(priority);
    } catch {
      // O hook guarda o erro e a tela mostra.
    }
  };

  const error = actionError ?? (checkAgain ? null : loadError);
  const sessionEnded = isSessionError(error) || isSessionError(issueError);
  const isUnsure = !!checking || !!checkAgain;
  const isDoing = (action: typeof busy) => busy === action && !isUnsure;
  const isCalling = isDoing("call");
  const buttonCode = isCalling ? calling : nextCode;

  return (
    <main className={styles.body}>
      <section
        className={styles.desk}
        data-estado={conflict ? "apagada" : "normal"}
        aria-label="Atendimento"
      >
        <div className={styles.deskHead}>
          <h1>Balcão {counter.number}</h1>
          <p>
            {current &&
              (current.stale
                ? "senha de outro dia, ainda aberta"
                : current.callCount > 1
                  ? `chamada ${current.callCount} vezes`
                  : "em atendimento")}
          </p>
        </div>

        {current ? (
          <Plate code={current.code} state={conflict ? "apagada" : "normal"} />
        ) : (
          <div className={styles.empty}>
            <p>Ninguém em atendimento</p>
          </div>
        )}

        {conflict ? (
          <div className={styles.actions}>
            <p className={styles.conflict} role="alert">
              {conflict === "taken"
                ? "Este balcão foi aberto em outra tela."
                : "Este balcão já está aberto em outra tela."}
            </p>
            <div className={styles.second}>
              <Button size="lg" onClick={queue.takeOver}>
                {conflict === "taken" ? "Assumir de volta" : "Assumir"}
              </Button>
              <Button variant="outline" size="lg" onClick={onLeave}>
                Escolher outro
              </Button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            {sessionEnded ? (
              <div className="aviso" role="alert">
                <span>{readableError(new Error("Unauthorized"))}</span>
                <Link className="link" href="/login">
                  Entrar de novo
                </Link>
              </div>
            ) : (
              <>
                {!!error && (
                  <div className="aviso" role="alert">
                    <span>{readableError(error)}</span>
                  </div>
                )}
                {checking && (
                  <p className={styles.checking} role="status">
                    {checking}
                  </p>
                )}
                {checkAgain && (
                  <div className="aviso" role="alert">
                    <span>
                      Sem resposta do servidor. Confira antes de chamar outra
                      pessoa.
                    </span>
                    <button type="button" className="link" onClick={checkAgain}>
                      Conferir de novo
                    </button>
                  </div>
                )}
                {isLost && !error && !checking && !checkAgain && (
                  <div className="aviso" role="alert">
                    <span>
                      A conexão ao vivo caiu. Tentando reconectar; a fila se
                      atualiza sozinha na volta.
                    </span>
                  </div>
                )}
              </>
            )}

            {/* O que mexe na senha atual fica junto dela. Some a senha, os botões só apagam:
                se a linha sumisse, um clique repetido cairia em "Chamar próxima". */}
            <div className={styles.current}>
              <Button
                variant="outline"
                size="lg"
                onClick={() => act("recall")}
                disabled={!current || current.stale || busy !== null}
              >
                {isDoing("recall") ? "Chamando" : "Chamar de novo"}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={noShow}
                disabled={!current || current.stale || busy !== null}
              >
                Não veio
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => act("finish")}
                disabled={!current || busy !== null}
              >
                {isDoing("finish") ? "Finalizando" : "Finalizar"}
              </Button>
            </div>
            <button
              type="button"
              className={styles.call}
              onClick={callNext}
              onKeyDown={(event) => {
                if (event.repeat) event.preventDefault();
              }}
              aria-disabled={!canCall || busy !== null}
              aria-keyshortcuts="F2"
            >
              <span>{isCalling ? "Chamando" : "Chamar próxima"}</span>
              {buttonCode && <strong className="num">{buttonCode}</strong>}
            </button>
            <div className={styles.issue}>
              <Button
                variant="ticket"
                size="lg"
                onClick={() => issue(false)}
                disabled={isIssuing}
              >
                {isIssuing ? "Gerando" : "Gerar senha"}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => issue(true)}
                disabled={isIssuing}
              >
                Gerar preferencial
              </Button>
            </div>
            {!!issueError && !sessionEnded && (
              <div className="aviso" role="alert">
                <span>{readableError(issueError)}</span>
              </div>
            )}
            <div className={styles.notes}>
              <div className={styles.issuedRow}>
                <p className={styles.issued} role="status">
                  {ticket ? (
                    <>
                      <strong>{ticket.code}</strong> gerada.
                    </>
                  ) : skipped ? (
                    `${skipped.code} saiu da fila. Ela está em Não vieram.`
                  ) : (
                    `Senha nova entra como ${total + 1}ª da fila.`
                  )}
                </p>
                {ticket && (
                  <>
                    <button
                      type="button"
                      className="link"
                      onClick={() => window.print()}
                    >
                      Imprimir
                    </button>
                    <TicketSlip key={ticket.publicToken} ticket={ticket} />
                  </>
                )}
              </div>
              <p className={styles.hint}>
                {canCall ? (
                  <>
                    Tecla <kbd>F2</kbd> chama a próxima
                  </>
                ) : (
                  "Ninguém na fila para chamar."
                )}
              </p>
            </div>
          </div>
        )}
      </section>

      <section className={styles.queue} aria-label="Fila de espera">
        <div className={styles.queueHead}>
          <h2>Fila de espera</h2>
          <p>
            {total} {total === 1 ? "pessoa" : "pessoas"}
          </p>
        </div>

        <div className={styles.scroll}>
          {next.length > 0 ? (
            <ol className="tira tira-em-pe">
              {next.map((item, index) => (
                <li key={item.id} className={`bilhete ${styles.row}`}>
                  <span className="num">{item.code}</span>
                  <p>
                    {index === 0
                      ? "é a próxima"
                      : `cerca de ${formatWait(item.estimatedWait)}`}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <div className={styles.blank}>
              <p>Ninguém esperando</p>
              <p>Quando alguém chegar, gere uma senha.</p>
            </div>
          )}
          {total > next.length && next.length > 0 && (
            <p className={styles.rest}>
              E mais {total - next.length} depois destas.
            </p>
          )}
        </div>

        {noShows.length > 0 && (
          <NoShows
            tickets={noShows}
            isDisabled={busy !== null || !!conflict}
            onCall={(ticketId) => act("callTicket", { ticketId })}
          />
        )}

        {others.length > 0 && (
          <div className={styles.others}>
            <h3>Outros balcões</h3>
            <ul>
              {others.map(({ id, number, current }) => (
                <li key={id}>
                  <span>Balcão {number}</span>{" "}
                  <strong>{current?.code ?? "livre"}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </main>
  );
}
