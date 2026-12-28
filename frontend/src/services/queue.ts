import type { CounterView, StaffState } from "@/types";
import { ACTION_TIMEOUT_MS, api } from "@/lib/api";

export const queueService = {
  getState: (token: string, timeout?: number) =>
    api<StaffState>("/queue/state", { token, timeout }),
};

/* O balcão em que a ação acontece, com a versão que a tela estava mostrando. */
type Target = Pick<CounterView, "id" | "version">;

const change =
  (method: "POST" | "PATCH", path = "") =>
  (token: string, { id, version }: Target, extra?: object) =>
    api<CounterView>(`/counters/${id}${path}`, {
      method,
      token,
      body: { version, ...extra },
      timeout: ACTION_TIMEOUT_MS,
    });

const update = change("PATCH");

export const counterService = {
  create: (token: string) =>
    api<CounterView>("/counters", {
      method: "POST",
      token,
      timeout: ACTION_TIMEOUT_MS,
    }),
  setActive: (token: string, counter: Target, active: boolean) =>
    update(token, counter, { active }),
  callNext: change("POST", "/call-next"),
  callTicket: change("POST", "/call-ticket"),
  recall: change("POST", "/recall"),
  noShow: change("POST", "/no-show"),
  finish: change("POST", "/finish"),
};
