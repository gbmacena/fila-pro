import { io } from "socket.io-client";
import { API_CONFIG } from "@/lib/config";

/* "refused": foi o servidor que encerrou. A tela tenta de novo sozinha nos dois casos. */
export type ConnectionStatus =
  "connecting" | "online" | "reconnecting" | "refused";

const REFUSED_RETRY_MS = 3000;

interface SocketOptions {
  /* Quem é esta tela: o servidor escolhe o que ela recebe. Lido a cada conexão. */
  auth: () => Record<string, unknown>;
  onStatus: (status: ConnectionStatus) => void;
  /* O que fazer com cada aviso do servidor. */
  on: Record<string, (data: never) => void>;
}

/* Abre a conexão ao vivo e devolve a função que a encerra. Por aqui só chegam avisos. */
export function openSocket({ auth, onStatus, on }: SocketOptions): () => void {
  const socket = io(API_CONFIG.WS_URL, {
    auth: (send) => send(auth()),
    forceNew: true,
    timeout: 5000,
    // A TV fica ligada sem ninguém por perto: nunca desiste de voltar.
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
  let retry: ReturnType<typeof setTimeout>;

  socket.on("connect", () => onStatus("online"));
  socket.on("connect_error", () => onStatus("reconnecting"));
  socket.on("disconnect", (reason) => {
    if (reason === "io client disconnect") return;
    // Quando é o servidor que encerra, o socket.io não tenta de novo.
    const refused = reason === "io server disconnect";
    if (refused) retry = setTimeout(() => socket.connect(), REFUSED_RETRY_MS);
    onStatus(refused ? "refused" : "reconnecting");
  });
  for (const [event, listener] of Object.entries(on)) {
    socket.on(event, listener as (data: unknown) => void);
  }

  return () => {
    clearTimeout(retry);
    socket.disconnect();
  };
}
