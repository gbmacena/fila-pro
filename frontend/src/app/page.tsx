import Link from "next/link";
import { Logo } from "@/components/logo";
import { Plate } from "@/components/plate";
import { PlateExample } from "@/components/plate-example";
import { Button } from "@/components/ui/button";
import styles from "./home.module.css";

const PLACES = [
  ["Restaurante", "o prato"],
  ["Clínica", "a consulta"],
  ["Laboratório", "a coleta"],
  ["Lanchonete", "o lanche"],
  ["Cartório", "a certidão"],
  ["Oficina", "o carro pronto"],
];

const FACTS = [
  [
    "O que a tela precisa ter?",
    "Um navegador. Abra o endereço da tela pública, coloque em tela cheia e pronto. Funciona deitada ou em pé.",
  ],
  [
    "Quem espera precisa de conta?",
    "Não. A tela pública abre sem login, em uma TV, em um monitor ou no celular. Só o atendente entra com usuário e senha.",
  ],
  [
    "Dá para chamar sem o mouse?",
    "Dá. No painel do atendente, a tecla F2 chama a próxima senha.",
  ],
  [
    "E se a internet cair?",
    "A placa apaga e a tela avisa para confirmar a senha com o atendente, em vez de mostrar um número velho como se fosse o atual. Quando a internet volta, ela se atualiza sozinha.",
  ],
  [
    "Quantas filas cabem em uma conta?",
    "Uma. As senhas seguem em ordem de chegada: A001, A002, A003.",
  ],
];

function Strip({ codes, vertical }: { codes: string[]; vertical?: boolean }) {
  return (
    <ol className={`tira ${vertical ? "tira-em-pe" : "tira-deitada"}`}>
      {codes.map((code) => (
        <li key={code} className="bilhete">
          <span className="num">{code}</span>
        </li>
      ))}
    </ol>
  );
}

export default function Home() {
  return (
    <>
      <div className={styles.first}>
        <header className="barra">
          <Logo />
          <nav aria-label="Principal">
            <Link className={`link ${styles.hideSmall}`} href="/dashboard">
              Painel
            </Link>
            <Link className={`link ${styles.hideSmall}`} href="/register">
              Criar conta
            </Link>
            <Link className="link" href="/login">
              Entrar
            </Link>
          </nav>
        </header>
        <PlateExample className={styles.sign} />
        <section className={styles.offer}>
          <h1>
            <span>Chame a próxima senha.</span>{" "}
            <span>A tela mostra na hora.</span>
          </h1>
          <div>
            <p>
              O FilaPro gera as senhas, organiza a fila e põe o número atual em
              uma tela que se lê de longe.
            </p>
            <div className={styles.buttons}>
              <Button variant="sign" size="lg" asChild>
                <Link href="/register">Criar conta</Link>
              </Button>
              <Link className="link" href="/login">
                Entrar como atendente
              </Link>
            </div>
          </div>
        </section>
      </div>

      <main>
        <section className={styles.path}>
          <h2>O caminho da senha A043</h2>
          <ol>
            <li>
              <div className={styles.single} aria-hidden="true">
                <div>
                  <span className="num">A043</span>
                </div>
              </div>
              <div>
                <h3>Alguém chega</h3>
                <p>O atendente gera a senha e informa o número.</p>
              </div>
            </li>
            <li>
              <div className={styles.line} aria-hidden="true">
                <Strip codes={["A042", "A043", "A044", "A045"]} vertical />
              </div>
              <div>
                <h3>Espera a vez</h3>
                <p>
                  A fila segue a ordem de chegada, com o tempo de espera
                  estimado pelos atendimentos já feitos.
                </p>
              </div>
            </li>
            <li>
              <div className={styles.screen} aria-hidden="true">
                <p>
                  <span>Chamando agora</span>
                  <span>É a sua vez</span>
                </p>
                <Plate code="A043" state="chamando" />
                <Strip codes={["A044", "A045", "A046", "A047", "A048"]} />
              </div>
              <div>
                <h3>É chamado</h3>
                <p>
                  A placa inverte as cores, o número sobe e a tela escreve
                  “Chamando agora”. Dá para perceber sem distinguir cores.
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section className={styles.places}>
          <h2>Serve onde há gente esperando</h2>
          <dl>
            {PLACES.map(([place, wait]) => (
              <div key={place}>
                <dt>{place}</dt>
                <dd>esperando {wait}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={styles.facts}>
          <h2>Antes de ligar a tela</h2>
          <dl>
            {FACTS.map(([question, answer]) => (
              <div key={question}>
                <dt>{question}</dt>
                <dd>{answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className={styles.end}>
        <div className={styles.start}>
          <h2>Comece pela senha A001</h2>
          <Button variant="sign" size="lg" asChild>
            <Link href="/register">Criar conta</Link>
          </Button>
        </div>
        <nav aria-label="Rodapé">
          <Logo />
          <div>
            <Link className="link" href="/login">
              Entrar
            </Link>
            <Link className="link" href="/dashboard">
              Painel do atendente
            </Link>
          </div>
        </nav>
      </footer>
    </>
  );
}
