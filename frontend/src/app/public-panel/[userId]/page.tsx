"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { WifiOff } from "lucide-react";
import { Plate } from "@/components/plate";
import { openSocket, type ConnectionStatus } from "@/services/socket";
import type { PanelState } from "@/types";
import { cn } from "@/lib/utils";
import styles from "./panel.module.css";

/* Tempo em que a placa fica invertida depois de uma chamada. */
const CALL_HIGHLIGHT_MS = 8000;

/* Cada chamada é única: a mesma senha chamada de novo também é novidade. */
const callKey = ({ counter, code, callCount }: PanelState["calls"][number]) =>
  `${counter} ${code} ${callCount}`;

export default function PublicPanel() {
  const params = useParams();
  const userId = params.userId as string;
  const [queue, setQueue] = useState<PanelState | null>(null);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const [justCalled, setJustCalled] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!userId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const close = openSocket({
      auth: () => ({ userId }),
      onStatus: setConnection,
      on: {
        publicQueueUpdate: (data: PanelState) => {
          const keys = data.calls.map(callKey);
          // O primeiro estado recebido não é uma chamada: as senhas já estavam lá.
          const isNew = keys.some((key) => seen.current?.has(key) === false);
          if (isNew || data.calls.length === 0) {
            clearTimeout(timer);
            setJustCalled(isNew);
          }
          if (isNew) {
            timer = setTimeout(() => setJustCalled(false), CALL_HIGHLIGHT_MS);
          }
          seen.current = new Set(keys);
          setQueue(data);
        },
      },
    });

    return () => {
      clearTimeout(timer);
      close();
    };
  }, [userId]);

  const isLost = connection === "reconnecting" || connection === "refused";
  const [current, ...others] = queue?.calls ?? [];
  const next = queue?.next ?? [];
  const total = queue?.total ?? 0;
  const state = isLost ? "apagada" : justCalled ? "chamando" : "normal";

  const isEmpty = !current && total === 0;

  let label = "Só um instante";
  let message = "Conectando à fila";
  if (isLost) {
    message = "Aguarde o atendente";
  } else if (justCalled) {
    label = "Chamando agora";
  } else if (current) {
    label = others.length > 0 ? "Última chamada" : "Senha atual";
  } else if (queue) {
    label = "Nenhuma chamada agora";
    message = isEmpty ? "Ninguém na fila" : "Aguarde a próxima chamada";
  }

  return (
    <main className={styles.screen} data-estado={state} data-vazia={isEmpty}>
      <p className="sr-only" role="status">
        {isLost
          ? "Sem conexão. Confirme sua senha com o atendente."
          : current
            ? justCalled
              ? `Senha ${current.code}, balcão ${current.counter}. É a sua vez.`
              : `${label}: ${current.code}, balcão ${current.counter}.`
            : `${message}.`}
      </p>

      <header className={styles.head} data-estado={state}>
        {isLost ? (
          <>
            <h1 className={styles.lost}>
              <WifiOff aria-hidden="true" />
              Sem conexão. Confirme sua senha com o atendente.
            </h1>
            <p className={styles.lostNote}>Tentando reconectar</p>
          </>
        ) : (
          <>
            <h1>{label}</h1>
            {justCalled && <p>É a sua vez</p>}
          </>
        )}
      </header>

      {current ? (
        <div className={styles.now} data-estado={state}>
          {/* A chave refaz a subida do número quando a mesma senha é chamada de novo. */}
          <Plate key={callKey(current)} code={current.code} state={state} />
          <p className={styles.where}>
            Balcão <strong className="num">{current.counter}</strong>
          </p>
        </div>
      ) : (
        <div className={styles.message} data-estado={state}>
          <p>{message}</p>
        </div>
      )}

      {others.length > 0 && (
        <section className={styles.counters} aria-label="Outros balcões">
          <h2>Nos balcões</h2>
          <ul>
            {[...others]
              .sort((a, b) => a.counter - b.counter)
              .map((call) => (
                <li key={call.counter}>
                  <span className="num">{call.counter}</span>
                  <strong className="num">{call.code}</strong>
                </li>
              ))}
          </ul>
        </section>
      )}

      {!isEmpty && (
        <section className={styles.next} aria-label="Próximas senhas">
          <div className={styles.heading}>
            <h2>Próximas</h2>
            <p>{total === 0 ? "ninguém na fila" : `${total} na fila`}</p>
          </div>
          <ol
            key={next[0]?.code}
            className={cn(
              "tira tira-deitada",
              styles.strip,
              justCalled && styles.advance,
            )}
          >
            {next.map((ticket) => (
              <li key={ticket.code} className="bilhete">
                <span
                  className="num"
                  style={{ "--n": ticket.code.length } as React.CSSProperties}
                >
                  {ticket.code}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}
