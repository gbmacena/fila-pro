import type { ApiResponse, CounterView } from "@/types";
import { API_CONFIG, ERROR_MESSAGES } from "./config";

/* Erro de um pedido à API. `status` 0 quer dizer que nenhuma resposta válida chegou. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    /* O balcão como está no servidor, quando a ação foi recusada por ele ter mudado. */
    readonly counter?: CounterView,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/* Uma ação sem resposta neste tempo libera a tela. A leitura inicial não tem limite:
   o servidor gratuito demora a acordar. */
export const ACTION_TIMEOUT_MS = 15_000;

interface ApiOptions {
  method?: "GET" | "POST" | "PATCH";
  token?: string;
  body?: object;
  timeout?: number;
}

const MESSAGE_BY_STATUS: Record<number, string> = {
  401: ERROR_MESSAGES.UNAUTHORIZED,
  403: ERROR_MESSAGES.FORBIDDEN,
  404: ERROR_MESSAGES.NOT_FOUND,
  500: ERROR_MESSAGES.SERVER_ERROR,
};

/* Único caminho do site até a API: monta o pedido, abre o envelope e padroniza o erro. */
export async function api<T>(
  path: string,
  { method = "GET", token, body, timeout }: ApiOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_CONFIG.BASE_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
      signal: timeout ? AbortSignal.timeout(timeout) : undefined,
    });
  } catch {
    throw new ApiError(ERROR_MESSAGES.NETWORK_ERROR, 0);
  }

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new ApiError(
      // A validação devolve uma lista de textos.
      [error?.message].flat().join(" ") ||
        MESSAGE_BY_STATUS[response.status] ||
        `HTTP ${response.status}`,
      response.status,
      error?.code,
      error?.counter,
    );
  }

  // O corpo também pode se perder no caminho, ou passar do tempo.
  const result: ApiResponse<T> | null = await response.json().catch(() => null);
  if (!result?.success) throw new ApiError(ERROR_MESSAGES.NETWORK_ERROR, 0);
  return result.data;
}

/* A resposta se perdeu ou o servidor falhou: a ação pode ter valido ou não. */
export const isUncertain = (error: unknown) =>
  error instanceof ApiError && (error.status === 0 || error.status >= 500);
