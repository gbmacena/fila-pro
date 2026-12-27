/* O servidor responde alguns erros em inglês. Aqui viram frases que dizem o que fazer. */
const MESSAGES: Record<string, string> = {
  Unauthorized: "Sua sessão terminou. Entre de novo para continuar.",
  "Credenciais inválidas": "Usuário ou senha não conferem.",
  "Username or email already exists":
    "Já existe uma conta com esse usuário ou e-mail.",
  "No tickets in queue": "Não há ninguém na fila para chamar.",
  "Internal server error":
    "O servidor não respondeu como esperado. Tente de novo.",
  "Erro interno do servidor.":
    "O servidor não respondeu como esperado. Tente de novo.",
  "Erro de rede. Verifique sua conexão.":
    "Não foi possível falar com o servidor. Verifique a internet e tente de novo.",
  "ThrottlerException: Too Many Requests":
    "Muitas ações em pouco tempo. Espere um minuto e tente de novo.",
  "Usuário não autenticado": "Entre com a conta do local para gerar senhas.",
};

export function readableError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return (
    MESSAGES[message] || message || "Algo deu errado. Tente de novo."
  );
}

export function isSessionError(message: string | null): boolean {
  return message === "Unauthorized" || !!message?.startsWith("Sessão expirada");
}

export function formatWait(minutes: number | undefined): string {
  const total = minutes || 0;
  if (total < 60) return `${total} ${total === 1 ? "minuto" : "minutos"}`;
  const rest = total % 60;
  return `${Math.floor(total / 60)}h${rest > 0 ? ` ${rest}min` : ""}`;
}
