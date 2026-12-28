import { useState } from "react";
import { createPortal } from "react-dom";
import { TicketQr, ticketUrl } from "@/components/ticket-qr";
import type { TicketResponse } from "@/types";
import styles from "./ticket-slip.module.css";

const DATE_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

/* A senha em papel. Não aparece na tela; ao imprimir, só ela sai. Use com `window.print()`. */
export function TicketSlip({ ticket }: { ticket: TicketResponse }) {
  const [issuedAt] = useState(() => new Date());

  return createPortal(
    <div className={styles.slip}>
      <p className={styles.kind}>
        {ticket.priority ? "Senha preferencial" : "Senha"}
      </p>
      <p
        className={styles.code}
        style={{ "--n": ticket.code.length } as React.CSSProperties}
      >
        {ticket.code}
      </p>
      <p>{DATE_FORMAT.format(issuedAt)}</p>
      <TicketQr publicToken={ticket.publicToken} className={styles.qr} />
      <p>Acompanhe pelo celular</p>
      <p className={styles.address}>
        {ticketUrl(ticket.publicToken).replace(/^https?:\/\//, "")}
      </p>
    </div>,
    document.body,
  );
}
