import { Plate, type PlateState } from "@/components/plate";
import { callKey, type PanelCall } from "@/lib/panel-calls";
import styles from "./call-grid.module.css";

/* As senhas grandes da tela pública, cada uma com o seu balcão. De 1 a 4. */
export function CallGrid({
  calls,
  state,
}: {
  calls: PanelCall[];
  state: PlateState;
}) {
  return (
    <ul className={styles.grid} data-estado={state} data-total={calls.length}>
      {calls.map((call) => (
        // A chave refaz a subida do número quando a mesma senha é chamada de novo.
        <li key={callKey(call)} className={styles.call}>
          <div className={styles.body}>
            <Plate code={call.code} state={state} />
            <p className={styles.where}>
              Balcão <strong className="num">{call.counter}</strong>
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
