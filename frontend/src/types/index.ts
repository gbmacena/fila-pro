// API Types
export interface User {
  id: string;
  username: string;
  email: string;
}

export interface AuthResponse {
  access_token: string;
  user: User;
}

export type RegisterResponse = AuthResponse;

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  timestamp: string;
}

/* `version` soma 1 a cada ação: toda ação manda a versão que a tela estava mostrando. */
export interface CounterView {
  id: string;
  number: number;
  active: boolean;
  version: number;
  /* Há uma tela conectada neste balcão. */
  inUse: boolean;
  current: null | {
    id: string;
    code: string;
    priority: boolean;
    callCount: number;
    calledAt: string | null;
    /* Senha de outro dia, ainda aberta. */
    stale: boolean;
  };
}

/* O que o painel do atendente recebe. */
export interface StaffState {
  counters: CounterView[];
  next: {
    id: string;
    code: string;
    priority: boolean;
    position: number;
    estimatedWait: number;
  }[];
  total: number;
  averageTime: number;
  /* Chamadas hoje que não vieram; a última primeiro. */
  noShows: {
    id: string;
    code: string;
    priority: boolean;
    calledAt: string | null;
  }[];
}

/* O que a tela pública recebe. A última chamada vem primeiro. */
export interface PanelState {
  calls: { code: string; counter: number; callCount: number }[];
  next: { code: string }[];
  total: number;
}

/* A posição vem nula quando a senha foi gerada, mas a conta da fila falhou. */
export interface TicketResponse {
  code: string;
  priority: boolean;
  /* O segredo que abre a senha no celular: /s/<publicToken>. */
  publicToken: string;
  position: number | null;
  estimatedWait: number | null;
}

/* O que o celular de quem espera recebe. */
export interface TicketView {
  code: string;
  priority: boolean;
  /* EXPIRED é senha de outro dia. */
  status: "WAITING" | "CALLING" | "NO_SHOW" | "DONE" | "EXPIRED";
  /* Só em WAITING. */
  position: number | null;
  estimatedWait: number | null;
  /* Só em CALLING. */
  counter: number | null;
  callCount: number;
}

// Context Types
export interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (username: string, password: string) => Promise<void>;
  register: (
    username: string,
    email: string,
    password: string,
  ) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
  isLoading: boolean;
}
