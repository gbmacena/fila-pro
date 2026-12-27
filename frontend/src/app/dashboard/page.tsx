"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Wifi, WifiOff } from "lucide-react";
import { Logo } from "@/components/logo";
import { Plate } from "@/components/plate";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useQueueState } from "@/hooks/useQueueState";
import { useTicket } from "@/hooks/useTicket";
import { formatWait, isSessionError, readableError } from "@/lib/messages";
import styles from "./dashboard.module.css";

/* Depois de chamar, o botão fica travado por este tempo: um clique repetido não pula ninguém. */
const CALL_LOCK_MS = 800;

export default function Dashboard() {
  const { user, token, logout, isAuthenticated, isLoading } = useAuth();
  const { queueState, connection, hasData, error, callNext, finish, refetch } =
    useQueueState(token);
  const {
    ticket,
    createTicket,
    isLoading: isIssuing,
    error: issueError,
    reset: resetTicket,
  } = useTicket({
    onSuccess: async () => {
      await refetch();
    },
  });
  const [busy, setBusy] = useState<"call" | "finish" | null>(null);
  const [calling, setCalling] = useState<string | null>(null);
  const busyRef = useRef(false);
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/");
    }
  }, [isAuthenticated, isLoading, router]);

  const { current, next, total } = queueState;
  const canCall = hasData && next.length > 0;
  const nextCode = next[0]?.code ?? null;

  // Uma ação por vez: segurar a tecla ou clicar duas vezes não pula senhas.
  const run = useCallback(
    async (kind: "call" | "finish", action: () => Promise<void>) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(kind);
      resetTicket();
      const lock =
        kind === "call"
          ? new Promise((resolve) => setTimeout(resolve, CALL_LOCK_MS))
          : null;
      try {
        await action();
        await refetch();
      } catch {
        // O hook guarda o erro e a tela mostra.
      } finally {
        await lock;
        busyRef.current = false;
        setBusy(null);
      }
    },
    [refetch, resetTicket],
  );

  const handleCallNext = useCallback(() => {
    if (!canCall || busyRef.current) return;
    setCalling(nextCode);
    void run("call", callNext);
  }, [canCall, nextCode, run, callNext]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "F2") return;
      event.preventDefault();
      if (!event.repeat) handleCallNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleCallNext]);

  const handleCreateTicket = async () => {
    try {
      await createTicket();
    } catch {
      // O hook guarda o erro e a tela mostra.
    }
  };

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  if (isLoading) {
    return (
      <div className={styles.page}>
        <header className="barra">
          <Logo />
        </header>
        <p className={styles.wait} role="status">
          Abrindo o painel
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const isLost = connection === "reconnecting" || connection === "offline";
  const sessionEnded = isSessionError(error) || isSessionError(issueError);
  const buttonCode = busy === "call" ? calling : nextCode;

  return (
    <div className={styles.page}>
      <header className="barra">
        <Logo />
        <div className="grupo">
          <span className={styles.live} role="status">
            {isLost ? (
              <WifiOff aria-hidden="true" color="var(--placa)" />
            ) : (
              <Wifi aria-hidden="true" />
            )}
            <span>
              {isLost
                ? "Sem conexão"
                : connection === "online"
                  ? "Ao vivo"
                  : "Conectando"}
            </span>
          </span>
          <span className={styles.user} title={user?.username}>
            {user?.username}
          </span>
          <a
            className="link"
            href={`/public-panel/${user?.id}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Tela pública
            <span className="sr-only"> (abre em outra aba)</span>
          </a>
          <button type="button" className="link" onClick={handleLogout}>
            Sair
          </button>
        </div>
      </header>

      <main className={styles.body}>
        <section
          className={styles.desk}
          data-estado={!hasData && error ? "apagada" : "normal"}
          aria-label="Atendimento"
        >
          <div className={styles.deskHead}>
            <h1>Senha atual</h1>
            <p>{current ? "em atendimento no balcão" : ""}</p>
          </div>

          {current ? (
            <Plate code={current} />
          ) : (
            <div className={styles.empty}>
              <p>
                {hasData
                  ? "Balcão livre"
                  : error
                    ? "A fila não carregou"
                    : "Carregando a fila"}
              </p>
            </div>
          )}

          <div className={styles.actions}>
            {sessionEnded ? (
              <div className="aviso" role="alert">
                <span>{readableError("Unauthorized")}</span>
                <Link className="link" href="/login">
                  Entrar de novo
                </Link>
              </div>
            ) : (
              <>
                {error && (
                  <div className="aviso" role="alert">
                    <span>{readableError(error)}</span>
                    {!hasData && (
                      <button
                        type="button"
                        className="link"
                        onClick={() => void refetch()}
                      >
                        Carregar de novo
                      </button>
                    )}
                  </div>
                )}
                {isLost && !error && (
                  <div className="aviso" role="alert">
                    <span>
                      {connection === "offline"
                        ? "O servidor encerrou a conexão ao vivo. Recarregue a página para religar."
                        : "A conexão ao vivo caiu. Tentando reconectar; a fila se atualiza sozinha na volta."}
                    </span>
                    {connection === "offline" && (
                      <button
                        type="button"
                        className="link"
                        onClick={() => window.location.reload()}
                      >
                        Recarregar página
                      </button>
                    )}
                  </div>
                )}
              </>
            )}

            <button
              type="button"
              className={styles.call}
              onClick={handleCallNext}
              onKeyDown={(event) => {
                if (event.repeat) event.preventDefault();
              }}
              aria-disabled={!canCall || busy !== null}
              aria-keyshortcuts="F2"
            >
              <span>{busy === "call" ? "Chamando" : "Chamar próxima"}</span>
              {buttonCode && <strong className="num">{buttonCode}</strong>}
            </button>
            <div className={styles.second}>
              <Button
                variant="ticket"
                size="lg"
                onClick={handleCreateTicket}
                disabled={isIssuing}
              >
                {isIssuing ? "Gerando" : "Gerar senha"}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => void run("finish", finish)}
                disabled={!current || busy !== null}
              >
                {busy === "finish" ? "Finalizando" : "Finalizar atendimento"}
              </Button>
            </div>
            {issueError && !sessionEnded && (
              <div className="aviso" role="alert">
                <span>{readableError(issueError)}</span>
              </div>
            )}
            <div className={styles.notes}>
              <p className={styles.issued} role="status">
                {ticket ? (
                  <>
                    <strong>{ticket.code}</strong> gerada. Diga ao cliente.
                  </>
                ) : hasData ? (
                  `Senha nova entra como ${total + 1}ª da fila.`
                ) : (
                  ""
                )}
              </p>
              <p className={styles.hint}>
                {hasData && !canCall ? (
                  "Ninguém na fila para chamar."
                ) : (
                  <>
                    Tecla <kbd>F2</kbd> chama a próxima
                  </>
                )}
              </p>
            </div>
          </div>
        </section>

        <section className={styles.queue} aria-label="Fila de espera">
          <div className={styles.queueHead}>
            <h2>Fila de espera</h2>
            {hasData && (
              <p>
                {total} {total === 1 ? "pessoa" : "pessoas"}
              </p>
            )}
          </div>

          <div className={styles.scroll}>
            {next.length > 0 ? (
              <ol className="tira tira-em-pe">
                {next.map((item, index) => (
                  <li key={item.code} className={`bilhete ${styles.row}`}>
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
                <p>
                  {hasData
                    ? "Ninguém esperando"
                    : error
                      ? "Lista indisponível"
                      : "Buscando as senhas"}
                </p>
                <p>
                  {hasData
                    ? "Quando alguém chegar, gere uma senha."
                    : error
                      ? "Ela aparece aqui quando a fila carregar."
                      : "Pode levar alguns segundos."}
                </p>
              </div>
            )}
            {total > next.length && next.length > 0 && (
              <p className={styles.rest}>
                E mais {total - next.length} depois destas.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
