"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Wifi, WifiOff } from "lucide-react";
import { CounterPicker } from "@/components/counter-picker";
import { Logo } from "@/components/logo";
import { useAuth } from "@/contexts/AuthContext";
import { useCounter } from "@/hooks/useCounter";
import { useQueueState } from "@/hooks/useQueueState";
import { isSessionError, readableError } from "@/lib/messages";
import { Desk } from "./desk";
import styles from "./dashboard.module.css";

export default function DashboardPage() {
  return (
    // O balcão vem do endereço, que só existe no navegador.
    <Suspense fallback={<Waiting>Abrindo o painel</Waiting>}>
      <Dashboard />
    </Suspense>
  );
}

function Waiting({ children }: { children: string }) {
  return (
    <div className={styles.page}>
      <header className="barra">
        <Logo />
      </header>
      <p className={styles.wait} role="status">
        {children}
      </p>
    </div>
  );
}

function Dashboard() {
  const { user, token, logout, isAuthenticated, isLoading } = useAuth();
  // O balcão só é conhecido depois da lista; a conexão é refeita dizendo qual é.
  const [seat, setSeat] = useState<string>();
  const queue = useQueueState(token, seat);
  const { state, connection, error, conflict, refetch, applyCounter } = queue;
  const { counter, isEntering, notice, choose, leave } = useCounter(
    state?.counters,
  );
  if (counter?.id !== seat) setSeat(counter?.id);
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) return <Waiting>Abrindo o painel</Waiting>;
  if (!isAuthenticated || !token) return null;
  if ((!state && !error) || isEntering) {
    return <Waiting>Buscando os balcões</Waiting>;
  }

  const isLost = connection === "reconnecting" || connection === "refused";

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  return (
    <div className={state && counter ? styles.page : "pagina-bilhete"}>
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
          {counter && (
            <button type="button" className="link" onClick={leave}>
              Trocar balcão
            </button>
          )}
          <a
            className={`link ${styles.tv}`}
            href="/queue-entry"
            target="_blank"
            rel="noopener noreferrer"
          >
            Retirar senha
            <span className="sr-only"> (abre em outra aba)</span>
          </a>
          <a
            className={`link ${styles.tv}`}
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

      {!state ? (
        <main>
          <div className="fala">
            <h1>Os balcões não carregaram</h1>
          </div>
          <div className="bilhetao">
            <div className="aviso" role="alert">
              <span>{readableError(error)}</span>
              {isSessionError(error) ? (
                <Link className="link" href="/login">
                  Entrar de novo
                </Link>
              ) : (
                <button
                  type="button"
                  className="link"
                  onClick={() => void refetch()}
                >
                  Carregar de novo
                </button>
              )}
            </div>
          </div>
        </main>
      ) : counter ? (
        <Desk
          // Trocar de balcão começa do zero: aviso e erro eram do outro.
          key={counter.id}
          token={token}
          state={state}
          counter={counter}
          isLost={isLost}
          loadError={error}
          conflict={conflict}
          queue={queue}
          onLeave={leave}
        />
      ) : (
        <CounterPicker
          token={token}
          counters={state.counters}
          notice={notice}
          onChoose={(number, takeOver) => {
            if (takeOver) queue.takeOver();
            choose(number);
          }}
          applyCounter={applyCounter}
          refetch={refetch}
        />
      )}
    </div>
  );
}
