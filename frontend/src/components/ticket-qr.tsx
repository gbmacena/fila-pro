import { QRCodeSVG } from "qrcode.react";

export const ticketUrl = (publicToken: string) =>
  `${window.location.origin}/s/${publicToken}`;

/* Preto no branco, com a borda livre que o leitor precisa. */
export function TicketQr({
  publicToken,
  className,
}: {
  publicToken: string;
  className?: string;
}) {
  return (
    <QRCodeSVG
      value={ticketUrl(publicToken)}
      title="QR code para acompanhar a senha pelo celular"
      size={200}
      marginSize={4}
      className={className}
    />
  );
}
