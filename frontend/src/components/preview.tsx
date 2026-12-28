import { Plate, type PlateState } from "@/components/plate";
import { cn } from "@/lib/utils";
import styles from "./preview.module.css";

/* A fila depois de uma senha, com uma preferencial que passou na frente: P003, A043, A044... */
function codesAfter(code: string, count: number): string[] {
  const start = Number(code.slice(1));
  const common = Array.from(
    { length: count - 1 },
    (_, i) => `A${String(start + i + 1).padStart(3, "0")}`,
  );
  return ["P003", ...common];
}

interface TvPreviewProps {
  code: string;
  counter: number;
  calling?: boolean;
  /* Quem está nos outros balcões: [balcão, senha]. */
  others?: [number, string][];
  upright?: boolean;
}

export function TvPreview({
  code,
  counter,
  calling,
  others = [],
  upright,
}: TvPreviewProps) {
  const title = calling ? "Chamando agora" : "Última chamada";
  const state: PlateState = calling ? "chamando" : "normal";

  return (
    <div
      className={cn(styles.tv, upright && styles.tvUpright)}
      role="img"
      aria-label={`Exemplo da tela pública. ${title}: ${code}, balcão ${counter}`}
    >
      <div className={styles.screen} data-estado={state} aria-hidden="true">
        <div className={styles.head}>
          <span>{title}</span>
          {calling && <span>É a sua vez</span>}
        </div>
        <div className={styles.now}>
          <Plate code={code} state={state} />
          <div className={styles.where}>
            Balcão <strong className="num">{counter}</strong>
          </div>
        </div>
        <div className={styles.under}>
          {others.length > 0 && (
            <div className={styles.counters}>
              <span>Nos balcões</span>
              {others.map(([number, current]) => (
                <span key={number} className={styles.counter}>
                  <span className="num">{number}</span>
                  <strong className="num">{current}</strong>
                </span>
              ))}
            </div>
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
              {codesAfter(code, 5).map((item) => (
                <li key={item} className="bilhete">
                  <span className="num">{item}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

/* A senha no celular: esperando ou, com `counter`, na vez. */
export function PhonePreview({
  code,
  counter,
}: {
  code: string;
  counter?: number;
}) {
  return (
    <div
      className={styles.phone}
      role="img"
      aria-label={
        counter
          ? `Exemplo no celular: é a vez da senha ${code}, balcão ${counter}`
          : `Exemplo no celular: a senha ${code} é a 4ª da fila`
      }
    >
      <div
        className={styles.phoneIn}
        data-estado={counter ? "chamando" : "normal"}
        aria-hidden="true"
      >
        <b>{counter ? "Sua vez" : "Sua senha"}</b>
        <Plate code={code} state={counter ? "chamando" : "normal"} />
        <div className={styles.phoneNews}>
          {counter ? (
            <span className={styles.phoneCounter}>
              Balcão <strong className="num">{counter}</strong>
            </span>
          ) : (
            <>
              <strong>4ª da fila</strong>
              <span>Cerca de 8 minutos</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function DeskPreview({
  code,
  counter,
  className,
}: {
  code: string;
  counter: number;
  className?: string;
}) {
  const next = codesAfter(code, 11);

  return (
    <div
      className={cn(styles.desk, className)}
      role="img"
      aria-label={`Exemplo do painel do balcão ${counter}, com a senha ${code} em atendimento e ${next[0]} como próxima`}
    >
      <div className={styles.deskIn} aria-hidden="true">
        <div className={styles.work}>
          <div>
            <b>Balcão {counter}</b>
            <Plate code={code} />
          </div>
          <div className={styles.actions}>
            <div className={styles.row}>
              <span className={styles.small}>Chamar de novo</span>
              <span className={styles.small}>Não veio</span>
              <span className={styles.small}>Finalizar</span>
            </div>
            <span className={styles.call}>
              Chamar próxima
              <span className="num">{next[0]}</span>
            </span>
            <div className={styles.row}>
              <span className={cn(styles.small, styles.ticket)}>
                Gerar senha
              </span>
              <span className={styles.small}>Gerar preferencial</span>
            </div>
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
                    : `cerca de ${Math.ceil((index + 1) / 2) * 4} minutos`}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
