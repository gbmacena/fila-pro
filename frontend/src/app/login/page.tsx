"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/logo";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { readableError } from "@/lib/messages";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { login } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await login(username, password);
      router.push("/dashboard");
    } catch (error: unknown) {
      setError(readableError(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pagina-bilhete">
      <header className="barra">
        <Logo />
        <Link className="link" href="/">
          Voltar ao início
        </Link>
      </header>
      <main>
        <div className="fala">
          <h1>Entre e chame a próxima senha</h1>
          <p>
            Esta entrada é do atendente. Quem espera acompanha pela tela
            pública, sem conta.
          </p>
        </div>
        <div className="bilhetao">
          <h2 className="text-3xl">Entrar</h2>
          <div className="picote" />
          <form onSubmit={handleSubmit}>
            <div className="campo">
              <Label htmlFor="username">Usuário</Label>
              <Input
                id="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div className="campo">
              <Label htmlFor="password">Senha da conta</Label>
              <PasswordInput
                id="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {error && (
              <div className="aviso mt-5" role="alert">
                <span>{error}</span>
              </div>
            )}
            <Button
              type="submit"
              size="lg"
              className="mt-6 w-full"
              disabled={loading}
            >
              {loading ? "Entrando" : "Entrar"}
            </Button>
          </form>
          <p className="mt-4">
            Ainda não tem conta?{" "}
            <Link className="link" href="/register">
              Criar conta
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
