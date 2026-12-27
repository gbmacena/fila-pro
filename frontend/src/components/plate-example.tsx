"use client";

import { useEffect, useState } from "react";
import { Plate } from "@/components/plate";

/* Mostra uma chamada, uma única vez, ao abrir a página. Quem pediu menos movimento vê a placa parada. */
export function PlateExample({ className }: { className?: string }) {
  const [step, setStep] = useState<"before" | "calling" | "after">("before");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const call = setTimeout(() => setStep("calling"), 1400);
    const rest = setTimeout(() => setStep("after"), 4200);
    return () => {
      clearTimeout(call);
      clearTimeout(rest);
    };
  }, []);

  return (
    <div
      className={className}
      data-estado={step === "calling" ? "chamando" : "normal"}
      role="img"
      aria-label="Exemplo da tela pública com a senha A042"
    >
      <p aria-hidden="true">
        <span>{step === "calling" ? "Chamando agora" : "Senha atual"}</span>
        <span>{step === "calling" ? "Dirija-se ao balcão" : ""}</span>
      </p>
      <Plate
        code={step === "before" ? "A041" : "A042"}
        state={step === "calling" ? "chamando" : "normal"}
      />
    </div>
  );
}
