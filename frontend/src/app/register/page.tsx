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

type FieldError = { field: "password" | "confirmPassword"; message: string };

export default function Register() {
  const [formData, setFormData] = useState({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [loading, setLoading] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { register } = useAuth();
  const router = useRouter();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
    setFieldError(null);
  };

  const rejectField = (problem: FieldError) => {
    setFieldError(problem);
    document.getElementById(problem.field)?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (formData.password !== formData.confirmPassword) {
      rejectField({
        field: "confirmPassword",
        message: "As duas senhas precisam ser iguais.",
      });
      return;
    }

    if (formData.password.length < 6) {
      rejectField({
        field: "password",
        message: "Use pelo menos 6 caracteres.",
      });
      return;
    }

    setLoading(true);

    try {
      await register(formData.username, formData.email, formData.password);
      router.push("/dashboard");
    } catch (error: unknown) {
      setError(readableError(error));
    } finally {
      setLoading(false);
    }
  };

  const passwordError =
    fieldError?.field === "password" ? fieldError.message : null;
  const confirmError =
    fieldError?.field === "confirmPassword" ? fieldError.message : null;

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
          <h1>A primeira senha é a A001</h1>
          <p>
            Cada conta tem uma fila e uma tela pública com endereço próprio,
            para abrir na TV ou em outra tela.
          </p>
        </div>
        <div className="bilhetao">
          <h2 className="text-3xl">Criar conta</h2>
          <div className="picote" />
          <form onSubmit={handleSubmit}>
            <div className="campo">
              <Label htmlFor="username">Usuário</Label>
              <Input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                value={formData.username}
                onChange={handleChange}
                required
              />
            </div>
            <div className="campo">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>
            <div className="campo">
              <Label htmlFor="password">Senha da conta</Label>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="new-password"
                value={formData.password}
                onChange={handleChange}
                aria-invalid={!!passwordError}
                aria-describedby="password-note"
                required
              />
              <p
                id="password-note"
                className={passwordError ? "falha" : "ajuda"}
              >
                {passwordError ?? "Pelo menos 6 caracteres."}
              </p>
            </div>
            <div className="campo">
              <Label htmlFor="confirmPassword">Repita a senha</Label>
              <PasswordInput
                id="confirmPassword"
                name="confirmPassword"
                autoComplete="new-password"
                value={formData.confirmPassword}
                onChange={handleChange}
                aria-invalid={!!confirmError}
                aria-describedby={confirmError ? "confirm-note" : undefined}
                required
              />
              {confirmError && (
                <p id="confirm-note" className="falha">
                  {confirmError}
                </p>
              )}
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
              {loading ? "Criando conta" : "Criar conta"}
            </Button>
          </form>
          <p className="mt-4">
            Já tem conta?{" "}
            <Link className="link" href="/login">
              Entrar
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
