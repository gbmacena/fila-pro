import { STORAGE_KEYS } from "./config";

/* Identifica esta aba para o servidor. Recarregar a página mantém; abrir outra aba, não. */
export function tabId(): string {
  let id = sessionStorage.getItem(STORAGE_KEYS.TAB);
  if (!id) {
    // crypto.randomUUID só existe em HTTPS e em localhost; na rede local do balcão pode faltar.
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    sessionStorage.setItem(STORAGE_KEYS.TAB, id);
  }
  return id;
}
