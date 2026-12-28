import type { TicketResponse, TicketView } from "@/types";
import { ACTION_TIMEOUT_MS, api } from "@/lib/api";

export const ticketService = {
  createTicket: (token: string, priority = false) =>
    api<TicketResponse>("/tickets", {
      method: "POST",
      token,
      body: { priority },
      timeout: ACTION_TIMEOUT_MS,
    }),
  getPublic: (ticketToken: string) =>
    api<TicketView>(`/public/tickets/${encodeURIComponent(ticketToken)}`),
};
