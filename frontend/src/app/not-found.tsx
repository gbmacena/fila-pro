import Link from "next/link";
import { Logo } from "@/components/logo";
import { Plate } from "@/components/plate";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex h-dvh min-h-[30rem] flex-col">
      <header className="barra">
        <Logo />
      </header>
      <main className="grid flex-1 grid-rows-[minmax(15rem,1fr)_auto]">
        <Plate code="404" />
        <div className="flex flex-wrap items-center justify-between gap-6 px-[var(--margem)] py-8">
          <h1 className="text-3xl">Esta página não está na fila.</h1>
          <Button size="lg" asChild>
            <Link href="/">Ir para o início</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
