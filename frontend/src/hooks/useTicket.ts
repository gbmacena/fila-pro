import { useState, useCallback } from "react";
import { TicketResponse } from "@/types";
import { ticketService } from "@/services/tickets";
import { STORAGE_KEYS } from "@/lib/config";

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

export const useTicket = (options: UseTicketOptions = {}): UseTicketReturn => {
  const { onSuccess, onError } = options;

  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const createTicket = useCallback(
    async (priority = false): Promise<TicketResponse | null> => {
      try {
        setIsLoading(true);
        setError(null);

        const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
        if (!token) {
          throw new Error("Usuário não autenticado");
        }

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
    [onSuccess, onError],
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
