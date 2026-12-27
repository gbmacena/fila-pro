import { Plate, type PlateState } from "@/components/plate";
import { cn } from "@/lib/utils";
import styles from "./preview.module.css";

/* A partir de uma senha, as que vêm depois dela: A043, A044, A045... */
export function codesAfter(code: string, count: number): string[] {
  const start = Number(code.slice(1));
  return Array.from(
    { length: count },
    (_, i) => `A${String(start + i + 1).padStart(3, "0")}`,
  );
}

interface TvPreviewProps {
  code: string;
  state?: PlateState;
  /* Sem senha chamada: mostra a frase no lugar da placa. */
  message?: string;
  next?: string[];
  upright?: boolean;
  className?: string;
}

export function TvPreview({
  code,
  state = "normal",
  message,
  next = codesAfter(code, 5),
  upright,
  className,
}: TvPreviewProps) {
  const title =
    state === "apagada"
      ? "Sem conexão. Confirme sua senha com o atendente."
      : state === "chamando"
        ? "Chamando agora"
        : message
          ? "Nenhuma chamada agora"
          : "Senha atual";

  return (
    <div
      className={cn(styles.tv, upright && styles.tvUpright, className)}
      role="img"
      aria-label={`Exemplo da tela pública. ${title}${message ? `. ${message}` : ` ${code}`}`}
    >
      <div className={styles.screen} data-estado={state} aria-hidden="true">
        <div className={styles.head}>
          <span>{title}</span>
          {state === "chamando" && <span>É a sua vez</span>}
        </div>
        {message ? (
          <div className={styles.message}>{message}</div>
        ) : (
          <Plate code={code} state={state} />
        )}
        <div className={styles.next}>
          <span>Próximas</span>
          <ol
            className={cn(
              "tira",
              upright ? "tira-em-pe" : "tira-deitada",
              styles.strip,
            )}
          >
            {next.map((item) => (
              <li key={item} className="bilhete">
                <span className="num">{item}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

export function DeskPreview({
  code,
  className,
}: {
  code: string;
  className?: string;
}) {
  const next = codesAfter(code, 11);

  return (
    <div
      className={cn(styles.desk, className)}
      role="img"
      aria-label={`Exemplo do painel do atendente, com a senha ${code} em atendimento e ${next[0]} como próxima`}
    >
      <div className={styles.deskIn} aria-hidden="true">
        <div className={styles.work}>
          <div>
            <b>Senha atual</b>
            <Plate code={code} />
          </div>
          <div className={styles.actions}>
            <span className={styles.call}>
              Chamar próxima
              <span className="num">{next[0]}</span>
            </span>
            <span className={styles.small}>Gerar senha</span>
            <span className={styles.small}>Finalizar atendimento</span>
          </div>
        </div>
        <div className={styles.line}>
          <b>Fila de espera</b>
          <ol className={cn("tira tira-em-pe", styles.deskStrip)}>
            {next.map((item, index) => (
              <li key={item} className="bilhete">
                <span className="num">{item}</span>
                <span className={styles.wait}>
                  {index === 0
                    ? "é a próxima"
                    : `cerca de ${(index + 1) * 4} minutos`}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
