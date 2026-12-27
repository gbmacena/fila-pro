import { io, Socket } from "socket.io-client";
import { QueueState } from "@/types";
import { API_CONFIG } from "@/lib/config";

type QueueUpdateCallback = (data: QueueState) => void;

export type ConnectionStatus = "online" | "reconnecting" | "offline";

export class WebSocketService {
  private socket: Socket | null = null;
  private reconnectDelay = 1000;
  private maxReconnectDelay = 5000;
  private refusedRetryDelay = 3000;

  connect(token?: string, userId?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.socket?.connected) {
        resolve();
        return;
      }

      const WS_URL = API_CONFIG.WS_URL;

      try {
        this.socket = io(WS_URL, {
          auth: token ? { token } : userId ? { userId } : undefined,
          timeout: 5000,
          reconnection: true,
          // A TV fica ligada sem ninguém por perto: nunca desiste de voltar.
          reconnectionAttempts: Infinity,
          reconnectionDelay: this.reconnectDelay,
          reconnectionDelayMax: this.maxReconnectDelay,
        });

        this.socket.on("connect", () => {
          console.log("Conectado ao WebSocket");
          resolve();
        });

        this.socket.on("disconnect", (reason) => {
          console.log("Desconectado do WebSocket:", reason);

          // Quando é o servidor que encerra, o socket.io não tenta de novo.
          // Na tela pública (sem token) ninguém está por perto para recarregar.
          if (reason === "io server disconnect" && !token) {
            const socket = this.socket;
            setTimeout(() => {
              if (socket && this.socket === socket) socket.connect();
            }, this.refusedRetryDelay);
          }
        });

        this.socket.on("connect_error", (error) => {
          console.error("Erro de conexão WebSocket:", error);
        });
      } catch {
        reject(new Error("Erro ao inicializar WebSocket"));
      }
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  /* Avisa quando a conexão cai, volta ou é recusada pelo servidor. Chamar logo após connect(). */
  onConnectionChange(callback: (status: ConnectionStatus) => void): void {
    const socket = this.socket;
    if (!socket) return;

    socket.on("connect", () => callback("online"));
    socket.on("disconnect", (reason) => {
      if (reason === "io client disconnect") return;
      callback(socket.active ? "reconnecting" : "offline");
    });
    socket.on("connect_error", () =>
      callback(socket.active ? "reconnecting" : "offline"),
    );
  }

  onQueueUpdate(callback: QueueUpdateCallback): void {
    if (!this.socket) {
      console.warn("WebSocket não conectado");
      return;
    }

    this.socket.on("queueUpdate", callback);
  }

  onPublicQueueUpdate(callback: QueueUpdateCallback): void {
    if (!this.socket) {
      console.warn("WebSocket não conectado");
      return;
    }

    this.socket.on("publicQueueUpdate", callback);
  }

  offQueueUpdate(callback?: QueueUpdateCallback): void {
    if (!this.socket) return;

    if (callback) {
      this.socket.off("queue_update", callback);
    } else {
      this.socket.off("queue_update");
    }
  }

  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }

  getConnectionState(): string {
    if (!this.socket) return "disconnected";
    return this.socket.connected ? "connected" : "connecting";
  }
}

export const webSocketService = new WebSocketService();
