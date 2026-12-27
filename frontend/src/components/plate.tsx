import { cn } from "@/lib/utils";

export type PlateState = "normal" | "chamando" | "apagada";

interface PlateProps {
  code: string;
  state?: PlateState;
  className?: string;
}

/* Placa com a senha atual. A troca de `key` refaz a subida do número a cada chamada. */
export function Plate({ code, state = "normal", className }: PlateProps) {
  return (
    <div className={cn("placa", className)} data-estado={state}>
      <span
        key={code}
        className="num"
        style={{ "--n": code.length } as React.CSSProperties}
      >
        {code}
      </span>
    </div>
  );
}
