"use client";

import { useCallback, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { CounterView } from "@/types";
import { STORAGE_KEYS } from "@/lib/config";

/* Valor de ?balcao= que abre a escolha, mesmo com um balcão lembrado. */
const CHOOSING = "escolher";

const address = (value: number | typeof CHOOSING) =>
  `/dashboard?balcao=${value}`;

/*
 * Em qual balcão esta aba está. Quem manda é o endereço, para duas abas do mesmo computador
 * poderem ficar em balcões diferentes. O navegador só lembra o último usado.
 */
export function useCounter(counters: CounterView[] | undefined) {
  const router = useRouter();
  const param = useSearchParams().get("balcao");

  const counter = param
    ? counters?.find(({ number, active }) => active && `${number}` === param)
    : undefined;
  const suggested = param === null && counters && suggest(counters);

  useEffect(() => {
    if (suggested) router.replace(address(suggested.number));
  }, [suggested, router]);

  useEffect(() => {
    if (counter) {
      localStorage.setItem(STORAGE_KEYS.COUNTER, `${counter.number}`);
    }
  }, [counter]);

  const choose = useCallback(
    (number: number) => router.push(address(number)),
    [router],
  );
  const leave = useCallback(() => router.push(address(CHOOSING)), [router]);

  return {
    counter,
    isEntering: !!suggested,
    notice:
      counters && !counter && param && param !== CHOOSING
        ? noticeFor(counters, param)
        : null,
    choose,
    leave,
  };
}

/* O último usado neste computador; sem ele, o único que existir. Se estiver aberto em outra
   tela, quem decide é a pessoa. */
function suggest(counters: CounterView[]): CounterView | undefined {
  const active = counters.filter(({ active, inUse }) => active && !inUse);
  const last = localStorage.getItem(STORAGE_KEYS.COUNTER);
  return (
    active.find(({ number }) => `${number}` === last) ??
    (counters.length === 1 ? active[0] : undefined)
  );
}

function noticeFor(counters: CounterView[], param: string): string {
  return counters.some(({ number }) => `${number}` === param)
    ? `O balcão ${param} está desativado. Escolha outro ou reative.`
    : "Esse balcão não existe. Escolha um da lista.";
}
