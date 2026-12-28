import { HomeActions, HomeFooter, HomeHeader } from "@/components/home-frame";
import {
  ClinicRoom,
  RestaurantRoom,
  WorkshopRoom,
} from "@/components/places-scene";
import { DeskPreview, PhonePreview, TvPreview } from "@/components/preview";
import styles from "./home.module.css";

const ROOMS = [
  ["Restaurante", RestaurantRoom],
  ["Clínica", ClinicRoom],
  ["Oficina", WorkshopRoom],
] as const;

const USES = [
  ["Restaurante", "faz o pedido", "retirar o prato"],
  ["Lanchonete", "paga no caixa", "pegar o lanche"],
  ["Clínica", "chega para a consulta", "entrar no consultório"],
  ["Oficina", "deixa o carro", "buscar o carro"],
  ["Cartório", "chega com os documentos", "falar com o atendente"],
];

export default function Home() {
  return (
    <>
      <HomeHeader />
      <main>
        <section className={styles.intro}>
          <h1>Painel de senhas para qualquer lugar com fila</h1>
          <div>
            <p>
              Vários balcões chamam da mesma fila, cada um do seu computador.
              Quem espera vê o número e o balcão na tela, ou no próprio celular.
            </p>
            <HomeActions variant="default" />
          </div>
        </section>

        <div className={styles.building}>
          {ROOMS.map(([name, Room]) => (
            <section key={name} aria-label={name}>
              <h2>{name}</h2>
              <Room />
            </section>
          ))}
        </div>

        <section className={styles.uses}>
          <h2>Muda o lugar, a fila é a mesma</h2>
          <table>
            <thead>
              <tr>
                <th scope="col">Lugar</th>
                <th scope="col">A pessoa recebe a senha quando</th>
                <th scope="col">A tela chama para</th>
              </tr>
            </thead>
            <tbody>
              {USES.map(([place, start, end]) => (
                <tr key={place}>
                  <th scope="row">{place}</th>
                  <td data-rotulo="Recebe quando">{start}</td>
                  <td data-rotulo="É chamada para">{end}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className={styles.desk}>
          <div>
            <h2>Quem atende usa esta tela</h2>
            <p>
              Um botão grande chama a próxima, com o número dela já escrito. A
              tecla F2 faz o mesmo.
            </p>
            <p>
              Dois balcões podem chamar no mesmo instante: cada um recebe uma
              senha diferente. Quem não veio fica numa lista, para ser chamado
              depois.
            </p>
            <p>
              A senha preferencial passa na frente das comuns. A espera de cada
              uma sai da média dos atendimentos e do número de balcões.
            </p>
          </div>
          <DeskPreview code="A042" counter={2} className={styles.framed} />
        </section>

        <section className={styles.screens}>
          <div className={styles.wide}>
            <TvPreview
              code="A042"
              counter={2}
              others={[
                [1, "A041"],
                [3, "P002"],
              ]}
            />
          </div>
          <div className={styles.tall}>
            <TvPreview code="A042" counter={2} calling upright />
          </div>
          <div className={styles.about}>
            <h2>Quem espera vê esta</h2>
            <p>
              Abra o endereço da tela pública em uma TV, monitor, tablet ou
              celular. Ela se ajusta deitada ou em pé e não pede login.
            </p>
            <p>
              Se a internet cair, a placa apaga e a tela pede para confirmar a
              senha com o atendente. Quando a conexão volta, ela se atualiza
              sozinha.
            </p>
          </div>
        </section>

        <section className={styles.phones}>
          <div>
            <h2>Ou acompanha pelo celular</h2>
            <p>
              A senha vem com um QR code, na tela ou impressa. A página mostra
              quantos faltam e, na hora, qual é o balcão.
            </p>
            <p>
              Não precisa instalar nada nem criar conta. Só precisa ficar
              aberta: com o celular bloqueado, ela não avisa.
            </p>
          </div>
          <div className={styles.pair}>
            <PhonePreview code="A045" />
            <PhonePreview code="A042" counter={2} />
          </div>
        </section>

        <section className={styles.end}>
          <h2>Crie a conta e gere a senha A001</h2>
          <HomeActions variant="sign" />
        </section>
      </main>
      <HomeFooter />
    </>
  );
}
