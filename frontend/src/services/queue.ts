import type { QueueState } from "@/types";
import { ACTION_TIMEOUT_MS, api } from "@/lib/api";

const action = (path: string, token: string) =>
  api<QueueState>(path, { method: "POST", token, timeout: ACTION_TIMEOUT_MS });

export const queueService = {
  getAdminState: (token: string) => api<QueueState>("/queue/state", { token }),
  callNext: (token: string) => action("/queue/call-next", token),
  finish: (token: string) => action("/queue/finish", token),
};
