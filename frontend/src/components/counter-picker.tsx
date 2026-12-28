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
  onChoose: (number: number) => void;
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
            {counters.map((counter) => (
              <li
                key={counter.id}
                className={`bilhete ${styles.row}`}
                data-ativo={counter.active}
              >
                <span className="num" aria-hidden="true">
                  {counter.number}
                </span>
                {counter.active ? (
                  <button
                    type="button"
                    className={styles.choose}
                    onClick={() => onChoose(counter.number)}
                  >
                    <span className="sr-only">Balcão {counter.number}. </span>
                    {counter.current
                      ? `${counter.current.code} em atendimento`
                      : "Livre"}
                  </button>
                ) : (
                  <p>Desativado</p>
                )}
                {!counter.current && (
                  <button
                    type="button"
                    className={`link ${styles.toggle}`}
                    disabled={busy}
                    onClick={() => setActive(counter, !counter.active)}
                  >
                    {counter.active ? "Desativar" : "Reativar"}
                    <span className="sr-only"> balcão {counter.number}</span>
                  </button>
                )}
              </li>
            ))}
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
