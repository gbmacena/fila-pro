import type { StaffState } from "@/types";
import styles from "./no-shows.module.css";

interface NoShowsProps {
  tickets: StaffState["noShows"];
  isDisabled: boolean;
  onCall: (ticketId: string) => void;
}

/* Quem foi chamado e não veio. A pessoa pode aparecer depois, e qualquer balcão chama. */
export function NoShows({ tickets, isDisabled, onCall }: NoShowsProps) {
  return (
    <details className={styles.box}>
      <summary>Não vieram ({tickets.length})</summary>
      <ul>
        {tickets.map(({ id, code }) => (
          <li key={id}>
            <span className="num">{code}</span>
            <button
              type="button"
              className="link"
              onClick={() => onCall(id)}
              disabled={isDisabled}
              aria-label={`Chamar ${code}`}
            >
              Chamar
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
