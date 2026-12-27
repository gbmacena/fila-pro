import Link from "next/link";

/* A marca é a própria tela: a senha chamada em cima, as próximas embaixo. */
export function Logo() {
  return (
    <Link href="/" className="marca" aria-label="FilaPro, página inicial">
      <svg viewBox="0 0 26 26" aria-hidden="true">
        <path fill="var(--placa)" d="M0 0h26v15H0z" />
        <path fill="var(--papel)" d="M0 18h7v8H0zm9.5 0h7v8h-7zM19 18h7v8h-7z" />
      </svg>
      <span>FilaPro</span>
    </Link>
  );
}
