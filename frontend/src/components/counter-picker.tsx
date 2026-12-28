"use client";

import { useState } from "react";
import type { CounterView } from "@/types";
import { Button } from "@/components/ui/button";
import { readableError } from "@/lib/messages";
import { counterService } from "@/services/queue";
import styles from "./counter-picker.module.css";

interface CounterPickerProps {
  token: string;
  counters: CounterView[];
  /* Por que a pessoa voltou para cá, quando não foi ela que pediu. */
  notice: string | null;
  onChoose: (number: number, takeOver: boolean) => void;
  applyCounter: (counter: CounterView) => void;
  refetch: () => Promise<void>;
}

export function CounterPicker({
  token,
  counters,
  notice,
  onChoose,
  applyCounter,
  refetch,
}: CounterPickerProps) {
  /* Balcão aberto em outra tela que a pessoa tocou: pede confirmação na própria linha. */
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const run = async (action: () => Promise<CounterView>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      applyCounter(await action());
    } catch (error) {
      setError(error);
      await refetch();
    } finally {
      setBusy(false);
    }
  };

  const setActive = (counter: CounterView, active: boolean) =>
    void run(() => counterService.setActive(token, counter, active));

  return (
    <main>
      <div className={`fala ${styles.question}`}>
        <h1>Em qual balcão você está?</h1>
        <p>Este computador vai lembrar da escolha.</p>
      </div>

      <div className={styles.list}>
        {(notice || !!error) && (
          <div className="aviso" role="alert">
            <span>{error ? readableError(error) : notice}</span>
          </div>
        )}

        {counters.length > 0 ? (
          <ul className={`tira tira-em-pe ${styles.strip}`}>
            {counters.map((counter) => {
              const { id, number, active, inUse, current } = counter;
              if (inUse && asking === id) {
                return (
                  <li key={id} className={`bilhete ${styles.ask}`}>
                    <p role="alert">
                      O balcão {number} está aberto em outra tela. Se você
                      assumir, ela sai dele.
                    </p>
                    <div>
                      <Button autoFocus onClick={() => onChoose(number, true)}>
                        Assumir
                      </Button>
                      <Button variant="outline" onClick={() => setAsking(null)}>
                        Escolher outro
                      </Button>
                    </div>
                  </li>
                );
              }

              return (
                <li
                  key={id}
                  className={`bilhete ${styles.row}`}
                  data-ativo={active}
                >
                  <span className="num" aria-hidden="true">
                    {number}
                  </span>
                  {active ? (
                    <button
                      type="button"
                      className={styles.choose}
                      onClick={() =>
                        inUse ? setAsking(id) : onChoose(number, false)
                      }
                    >
                      <span className="sr-only">Balcão {number}. </span>
                      {inUse
                        ? "Aberto em outra tela"
                        : current
                          ? `${current.code} em atendimento`
                          : "Livre"}
                      {inUse && current && (
                        <span className={styles.detail}>
                          {current.code} em atendimento
                        </span>
                      )}
                    </button>
                  ) : (
                    <p>Desativado</p>
                  )}
                  {!current && !inUse && (
                    <button
                      type="button"
                      className={`link ${styles.toggle}`}
                      disabled={busy}
                      onClick={() => setActive(counter, !active)}
                    >
                      {active ? "Desativar" : "Reativar"}
                      <span className="sr-only"> balcão {number}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.none}>Nenhum balcão ainda</p>
        )}

        <Button
          variant="outline"
          size="lg"
          disabled={busy}
          onClick={() => void run(() => counterService.create(token))}
        >
          Adicionar balcão
        </Button>
        <p className={styles.hint}>
          Desative o balcão que não vai abrir: a espera estimada conta todos os
          ativos.
        </p>
      </div>
    </main>
  );
}
