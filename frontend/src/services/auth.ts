import type { AuthResponse, RegisterResponse } from "@/types";
import { api } from "@/lib/api";

export class AuthService {
  async register(
    username: string,
    email: string,
    password: string,
  ): Promise<RegisterResponse> {
    this.validateRegistrationData(username, email, password);

    return api<RegisterResponse>("/auth/register", {
      method: "POST",
      body: { username, email, password },
    });
  }

  async login(username: string, password: string): Promise<AuthResponse> {
    this.validateLoginData(username, password);

    return api<AuthResponse>("/auth/login", {
      method: "POST",
      body: { username, password },
    });
  }

  private validateRegistrationData(
    username: string,
    email: string,
    password: string,
  ): void {
    if (!username?.trim()) {
      throw new Error("Nome de usuário é obrigatório");
    }
    if (!email?.trim()) {
      throw new Error("Email é obrigatório");
    }
    if (!password?.trim()) {
      throw new Error("Senha é obrigatória");
    }
    if (password.length < 6) {
      throw new Error("Senha deve ter pelo menos 6 caracteres");
    }
  }

  private validateLoginData(username: string, password: string): void {
    if (!username?.trim()) {
      throw new Error("Nome de usuário é obrigatório");
    }
    if (!password?.trim()) {
      throw new Error("Senha é obrigatória");
    }
  }
}

export const authService = new AuthService();
