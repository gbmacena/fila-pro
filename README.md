# FilaPro

Senha e fila de atendimento em tempo real, para qualquer lugar com balcão. A pessoa retira a senha, os balcões chamam da mesma fila, e a chamada aparece na TV e no celular de quem espera.

[Site](https://fila-pro.vercel.app/) · [Documentação da API](https://fila-pro-backend.onrender.com/api)

O endereço acima ainda tem a versão anterior, com um atendimento por vez. Para ver a versão deste repositório, [rode com Docker](#como-rodar).

![Tela pública com três balcões chamando: A042 no balcão 1, P002 no balcão 2 e A043 no balcão 3](previews/public-panel.png)

## O que faz

- Até 20 balcões por conta, cada um em um computador, chamando da mesma fila
- Senha comum (A001) e preferencial (P001), com numeração que recomeça a cada dia
- Chamar de novo, marcar quem não veio e chamar essa pessoa depois
- TV sem login, com até quatro chamadas em destaque
- QR code para acompanhar a senha no celular, sem instalar nada
- Impressão da senha em papel de 80 ou 58 mm
- Espera estimada pela média dos últimos 20 atendimentos e pelo número de balcões ativos

![Painel do balcão 2 atendendo a senha A038, com P001 como próxima e sete pessoas na fila](previews/dashboard.png)

![Três telas de celular: a senha com QR code, a espera e o aviso de que chegou a vez](previews/phone.png)

## Como funciona

[![As partes do sistema, dois balcões chamando juntos e uma resposta que se perde](docs/arquitetura.svg)](docs/arquitetura.svg)

O desenho editável está em [docs/arquitetura.excalidraw](docs/arquitetura.excalidraw), que abre em excalidraw.com.

Quando alguém clica em "Chamar próxima":

1. O painel manda o balcão e a versão dele que está na tela.
2. A API abre uma transação e soma 1 nessa versão. Se ela já tinha mudado, recusa com 409 e devolve o estado atual.
3. Ainda na transação, finaliza a senha aberta no balcão e chama a primeira livre da fila.
4. Depois de gravar, responde ao painel e manda o estado novo às telas por WebSocket.

O WebSocket só avisa. Tudo que muda a fila passa por HTTP.

**Tecnologias:** Next.js 16, React 19 e Tailwind CSS no site; NestJS 11, Prisma, Socket.IO e JWT na API; PostgreSQL 16; Jest, Playwright, Docker Compose e GitHub Actions.

## Banco

```mermaid
erDiagram
    User ||--o{ Counter : "tem"
    User ||--o{ Ticket : "tem"
    Counter |o--o{ Ticket : "atende"

    User {
        text id PK
        text username UK
        text email UK
        text password "hash bcrypt"
    }
    Counter {
        text id PK
        text userId FK
        int number "1 a 20"
        boolean active
        int version "soma 1 a cada ação"
    }
    Ticket {
        text id PK
        text userId FK
        text counterId FK "vazio até a chamada"
        text code "A001 ou P001"
        int number
        boolean priority
        text day "dia em Brasília"
        enum status "WAITING, CALLING, DONE, NO_SHOW"
        text publicToken UK "endereço no celular"
        int callCount
        timestamp calledAt
        timestamp finishedAt
    }
```

`User` é a conta do estabelecimento, `Counter` é o balcão e `Ticket` é a senha. O PostgreSQL garante estas regras mesmo que o código erre:

- **Uma senha aberta por balcão:** índice único em `counterId`, só para as linhas com status `CALLING`.
- **Senha em atendimento sempre tem balcão:** um `CHECK` recusa `CALLING` sem `counterId`.
- **Número único por dia:** conta, dia e código não se repetem juntos.
- **Número de balcão único na conta:** duas telas que criam um balcão ao mesmo tempo não ficam com o mesmo número.

As duas primeiras estão no SQL da migração [`counters`](backend/prisma/migrations/20261228110000_counters/migration.sql), porque o schema do Prisma não as representa.

## Decisões técnicas

### Dois balcões, senhas diferentes

Dois atendentes que clicam juntos leem a mesma primeira pessoa da fila. A consulta usa `FOR UPDATE SKIP LOCKED`: trava a linha escolhida e pula as que outra transação travou. Uma trava na conta inteira também resolveria, mas os balcões esperariam uns pelos outros. Redis traria mais um serviço e duas fontes de verdade. O custo é depender de um recurso do PostgreSQL, em SQL escrito à mão.

### Versão no balcão contra clique repetido

Um clique duplo ou um pedido repetido chamaria duas pessoas. Cada ação manda a versão que a tela mostrava, e o servidor só aceita se ela ainda for a atual. Travar o botão ajuda, mas não cobre a resposta que se perde no caminho. Descartei uma tabela com o identificador de cada pedido porque ela precisaria de limpeza. Com a versão, uma tela atrasada é recusada mesmo quando a intenção era boa, e a pessoa precisa clicar de novo.

### Preferencial sempre na frente

A fila ordena pela preferência e depois pelo número. Intercalar, por exemplo duas comuns para cada preferencial, exigiria uma regra que muda de lugar para lugar. A ordem ficou fácil de explicar, mas muitas preferenciais seguidas fazem a senha comum esperar mais.

### Endereço secreto para cada senha

A página do celular não tem login. Com `A001` ou o id no endereço, qualquer pessoa tentaria os vizinhos. Cada senha recebe 16 bytes aleatórios, que ficam fora dos registros da API. Quem tiver o link vê a senha, então a página mostra só o que é daquela senha: número, situação, posição, espera e balcão.

### Avisar depois de gravar

Se o aviso saísse dentro da transação, a TV poderia mostrar uma chamada desfeita logo depois. Depois de gravar, a API lê o estado e o envia, um envio por vez em cada conta, sem segurar a resposta de quem clicou. Mandar o estado inteiro custa mais leitura do que mandar só a mudança. Em troca, a tela que perdeu um aviso se corrige no seguinte.

### Quem está em cada balcão fica na memória

O painel avisa quando um balcão já está aberto em outra tela. Guardei isso na memória da API, porque o dado perde o sentido quando a conexão cai. Isso limita a API a uma instância. Para usar duas, a presença e os avisos teriam que passar por algo comum, como o Redis. A proteção contra chamada dupla está no banco e continuaria valendo.

### O dia vira à meia-noite de Brasília

A numeração recomeça a cada dia, seja qual for o fuso do servidor. Quem ainda esperava à meia-noite sai da fila. A senha que estava em atendimento continua no painel até ser finalizada. Um lugar que atende de madrugada precisaria de um horário de virada próprio, que não existe.

## Quando algo dá errado

| O que acontece | O que o sistema faz |
| --- | --- |
| A resposta da chamada se perde | O painel lê a fila antes de liberar os botões. Se a chamada valeu, mostra a senha; se não, pede para tentar de novo |
| Dois balcões disputam a última senha | Um chama, o outro recebe "Não há ninguém na fila" e mantém a senha que já atendia |
| O balcão já está aberto em outra tela | O painel avisa e deixa assumir |
| A internet da TV cai | A placa fica cinza, a tela pede para confirmar a senha com o atendente e tenta reconectar até conseguir |
| Uma ação do balcão passa de 5 segundos no banco | A API desfaz tudo e responde 503 |
| O banco fica fora na hora do aviso | A API tenta de novo até conseguir enviar |

## Testes

O teste de concorrência põe 10 balcões para chamar 200 senhas, 30 delas preferenciais, contra um PostgreSQL de verdade. No meio, simula cerca de 45 cliques duplos, 24 respostas perdidas e 26 conexões derrubadas. No fim, confere que nenhuma senha se repetiu ou se perdeu e que nenhum balcão teve duas abertas. Sem `SKIP LOCKED` ou sem a versão, ele falha.

Em 10 execuções seguidas, as 200 chamadas levaram de 1,19 a 1,47 segundo. Medi em um Ryzen 5 5600X com 16 GB, Node.js 20 e o banco na mesma máquina, sem rede no meio. Serve para comparar versões do código, não para prever a capacidade em produção.

Os outros testes cobrem as regras da fila, os limites de acesso, as migrações sobre dados antigos e as telas. Um teste com Playwright abre dois painéis, a TV e o celular no Chrome.

Use um banco só para testes: **os testes e2e apagam todos os dados dele**. Eles se recusam a rodar se o nome não tiver `test` ou `e2e`.

```bash
# em backend e em frontend, sem banco
npm test

# em backend
export DATABASE_URL=postgresql://usuario:senha@localhost:5432/fila_pro_test
export JWT_SECRET=segredo-de-teste
npm run test:e2e
npm run test:e2e -- concurrency   # só o de concorrência

# em frontend, com as mesmas variáveis e o Chrome instalado; usa as portas 4221 e 4222
npm run test:browser
```

## Como rodar

### Com Docker

```bash
git clone https://github.com/gbmacena/fila-pro.git
cd fila-pro
docker compose up --build
```

O site abre em `http://localhost:3000` e a documentação da API em `http://localhost:3001/api`. As migrações rodam sozinhas. Se as portas estiverem ocupadas:

```bash
API_PORT=4001 WEB_PORT=4000 docker compose up --build
```

Para testar, crie uma conta, abra a tela pública em outra janela e gere senhas pelo painel ou por "Retirar senha", no topo dele. `docker compose down -v` encerra e apaga os dados.

### Sem Docker

Precisa do Node.js 20.9 ou mais novo e do PostgreSQL, com um banco vazio criado.

```bash
cd backend
npm install
cp .env.example .env          # preencha DATABASE_URL e JWT_SECRET
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

Em outro terminal:

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

### Variáveis

| Onde | Variável | O que é |
| --- | --- | --- |
| API | `DATABASE_URL` | Endereço do PostgreSQL |
| API | `JWT_SECRET` | Segredo que assina o login. Gere com `openssl rand -hex 32` |
| API | `PORT` | Porta da API |
| API | `CORS_ORIGINS` | Endereços do site que podem usar a API, separados por vírgula |
| API | `TRUST_PROXY` | Quantos proxies ficam na frente da API; `0` no computador. O limite de pedidos por IP depende dele |
| Site | `NEXT_PUBLIC_API_URL` | Endereço da API, gravado no site durante o build |
| Site | `NEXT_PUBLIC_WS_URL` | Endereço do WebSocket, o mesmo da API |

## Limites conhecidos

- A API roda em uma instância só, porque a presença nos balcões e os avisos ficam na memória.
- O celular avisa só com a página aberta e a tela ligada.
- O navegador guarda um login por vez. Quem entra em outra conta em uma segunda aba perde a primeira ao recarregar.
- Duplicar a aba do painel não mostra o aviso de balcão ocupado. Clicar nas duas ainda chama uma pessoa só.
- Todos na conta usam o mesmo login. Não há permissões diferentes para atendente e gerente.
- Testei no Chrome e com impressão em PDF. Falta testar em outros navegadores e em uma impressora térmica.

## Licença

MIT. Veja o arquivo [LICENSE](LICENSE).

Feito por **Gabriel Macena**.
