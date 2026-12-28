import { useState, useCallback } from "react";
import { TicketResponse } from "@/types";
import { ticketService } from "@/services/tickets";

interface UseTicketOptions {
  onSuccess?: (ticket: TicketResponse) => void;
  onError?: (error: Error) => void;
}

interface UseTicketReturn {
  ticket: TicketResponse | null;
  isLoading: boolean;
  error: unknown;
  createTicket: (priority?: boolean) => Promise<TicketResponse | null>;
  reset: () => void;
}

/* O token vem de quem usa: o do navegador pode já ser de outra conta, aberta em outra aba. */
export const useTicket = (
  token: string,
  options: UseTicketOptions = {},
): UseTicketReturn => {
  const { onSuccess, onError } = options;

  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const createTicket = useCallback(
    async (priority = false): Promise<TicketResponse | null> => {
      try {
        setIsLoading(true);
        setError(null);

        const newTicket = await ticketService.createTicket(token, priority);
        setTicket(newTicket);

        onSuccess?.(newTicket);
        return newTicket;
      } catch (err) {
        setError(err);
        onError?.(err as Error);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [token, onSuccess, onError],
  );

  const reset = useCallback(() => {
    setTicket(null);
    setError(null);
  }, []);

  return {
    ticket,
    isLoading,
    error,
    createTicket,
    reset,
  };
};
