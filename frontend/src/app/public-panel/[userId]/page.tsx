"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { WifiOff } from "lucide-react";
import { Plate } from "@/components/plate";
import { webSocketService, type ConnectionStatus } from "@/services/socket";
import { QueueState } from "@/types";
import { cn } from "@/lib/utils";
import styles from "./panel.module.css";

/* Tempo em que a placa fica invertida depois de uma chamada. */
const CALL_HIGHLIGHT_MS = 8000;

export default function PublicPanel() {
  const params = useParams();
  const userId = params.userId as string;
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [connection, setConnection] = useState<ConnectionStatus | "connecting">(
    "connecting",
  );
  const [justCalled, setJustCalled] = useState(false);
  const lastCode = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!userId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    webSocketService
      .connect(undefined, userId)
      .catch(() => setConnection("offline"));
    webSocketService.onConnectionChange(setConnection);

    webSocketService.onPublicQueueUpdate((data: QueueState) => {
      // O primeiro estado recebido não é uma chamada: a senha já estava lá.
      const isFirst = lastCode.current === undefined;
      if (!isFirst && data.current !== lastCode.current) {
        clearTimeout(timer);
        setJustCalled(data.current !== null);
        timer = setTimeout(() => setJustCalled(false), CALL_HIGHLIGHT_MS);
      }
      lastCode.current = data.current;
      setQueue(data);
    });

    return () => {
      clearTimeout(timer);
      webSocketService.disconnect();
    };
  }, [userId]);

  const isLost = connection === "reconnecting" || connection === "offline";
  const current = queue?.current ?? null;
  const next = queue?.next.slice(0, 5) ?? [];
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
    label = "Senha atual";
  } else if (queue) {
    label = "Balcão livre";
    message = isEmpty ? "Ninguém na fila" : "Aguarde a próxima chamada";
  }

  return (
    <main className={styles.screen} data-estado={state} data-vazia={isEmpty}>
      <p className="sr-only" role="status">
        {isLost
          ? "Sem conexão. Confirme sua senha no balcão."
          : current
            ? justCalled
              ? `Senha ${current}, dirija-se ao balcão.`
              : `Senha atual: ${current}.`
            : `${message}.`}
      </p>

      <header className={styles.head} data-estado={state}>
        {isLost ? (
          <>
            <h1 className={styles.lost}>
              <WifiOff aria-hidden="true" />
              Sem conexão. Confirme sua senha no balcão.
            </h1>
            <p className={styles.lostNote}>
              {connection === "offline"
                ? "Recarregue esta página"
                : "Tentando reconectar"}
            </p>
          </>
        ) : (
          <>
            <h1>{label}</h1>
            {justCalled && <p>Dirija-se ao balcão</p>}
          </>
        )}
      </header>

      {current ? (
        <Plate code={current} state={state} />
      ) : (
        <div className={styles.message} data-estado={state}>
          <p>{message}</p>
        </div>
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
