import Link from "next/link";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export function HomeHeader() {
  return (
    <header className="barra">
      <Logo />
      <nav aria-label="Principal">
        <Link className="link max-[640px]:hidden!" href="/dashboard">
          Painel
        </Link>
        <Link className="link max-[640px]:hidden!" href="/register">
          Criar conta
        </Link>
        <Link className="link" href="/login">
          Entrar
        </Link>
      </nav>
    </header>
  );
}

export function HomeActions({ variant }: { variant: "default" | "sign" }) {
  return (
    <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
      <Button variant={variant} size="lg" asChild>
        <Link href="/register">Criar conta</Link>
      </Button>
      <Link className="link" href="/login">
        Entrar como atendente
      </Link>
    </div>
  );
}

export function HomeFooter() {
  return (
    <footer className="barra flex-wrap py-3">
      <Logo />
      <nav aria-label="Rodapé">
        <Link className="link" href="/login">
          Entrar
        </Link>
        <Link className="link" href="/dashboard">
          Painel
        </Link>
      </nav>
    </footer>
  );
}
