"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { WifiOff } from "lucide-react";
import { CallGrid } from "@/components/call-grid";
import { arrangeCalls, trackCalls, type CallTimes } from "@/lib/panel-calls";
import { openSocket, type ConnectionStatus } from "@/services/socket";
import type { PanelState } from "@/types";
import { cn } from "@/lib/utils";
import styles from "./panel.module.css";

export default function PublicPanel() {
  const params = useParams();
  const userId = params.userId as string;
  const [queue, setQueue] = useState<PanelState | null>(null);
  const [times, setTimes] = useState<CallTimes | null>(null);
  const [now, setNow] = useState(0);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");

  useEffect(() => {
    if (!userId) return;
    return openSocket({
      auth: () => ({ userId }),
      onStatus: setConnection,
      on: {
        publicQueueUpdate: (data: PanelState) => {
          const received = Date.now();
          setNow(received);
          setTimes((known) => trackCalls(known, data.calls, received));
          setQueue(data);
        },
      },
    });
  }, [userId]);

  const { isCalling, recent, large, small, nextChange } = arrangeCalls(
    queue?.calls ?? [],
    times ?? {},
    now,
  );

  useEffect(() => {
    if (!Number.isFinite(nextChange)) return;
    const timer = setTimeout(() => setNow(nextChange), nextChange - Date.now());
    return () => clearTimeout(timer);
  }, [nextChange]);

  const isLost = connection === "reconnecting" || connection === "refused";
  const current = large[0];
  const next = queue?.next ?? [];
  const total = queue?.total ?? 0;
  const state = isLost ? "apagada" : isCalling ? "chamando" : "normal";

  const isEmpty = !current && total === 0;

  let label = "Só um instante";
  let message = "Conectando à fila";
  if (isLost) {
    message = "Aguarde o atendente";
  } else if (isCalling) {
    label = "Chamando agora";
  } else if (current) {
    label = small.length > 0 ? "Última chamada" : "Senha atual";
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
            ? isCalling
              ? recent
                  .map(
                    ({ code, counter }) => `Senha ${code}, balcão ${counter}.`,
                  )
                  .join(" ")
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
            {isCalling && <p>É a sua vez</p>}
          </>
        )}
      </header>

      {current ? (
        <CallGrid calls={large} state={state} />
      ) : (
        <div className={styles.message} data-estado={state}>
          <p>{message}</p>
        </div>
      )}

      {small.length > 0 && (
        <section className={styles.counters} aria-label="Outros balcões">
          <h2>Nos balcões</h2>
          <ul>
            {small.map((call) => (
              <li key={call.counter} data-nova={call.isNew}>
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
              isCalling && styles.advance,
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
