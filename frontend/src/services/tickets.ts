import type { TicketResponse } from "@/types";
import { ACTION_TIMEOUT_MS, api } from "@/lib/api";

export const ticketService = {
  createTicket: (token: string) =>
    api<TicketResponse>("/tickets", {
      method: "POST",
      token,
      timeout: ACTION_TIMEOUT_MS,
    }),
};
