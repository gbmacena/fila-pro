import type { Metadata } from "next";
import { TicketStatus } from "./ticket-status";

export const metadata: Metadata = {
  title: "Sua senha",
  robots: { index: false, follow: false },
};

export default async function TicketPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <TicketStatus ticketToken={token} />;
}
