# FilaPro

Senha e fila de atendimento em tempo real, para restaurante, clínica, oficina ou qualquer lugar com balcão. A pessoa retira a senha, o atendente chama a próxima e a tela pública mostra na hora.

[Site](https://fila-pro.vercel.app/) · [Documentação da API](https://fila-pro-backend.onrender.com/api)

O site no ar ainda é a versão anterior, com um balcão só.

## Telas

### Tela pública

![Tela pública com três balcões chamando: A042 no balcão 1, P002 no balcão 2 e A043 no balcão 3](previews/public-panel.png)

### Painel do atendente

![Painel do balcão 2 atendendo a senha A038, com P001 como próxima e sete pessoas na fila](previews/dashboard.png)

### No celular

![Três telas de celular: a senha com QR code, a espera e o aviso de que chegou a vez](previews/phone.png)

## O que faz

- Vários balcões chamando da mesma fila
- Senha comum e preferencial, recomeçando em A001 e P001 a cada dia
- Chama de novo, marca quem não veio e chama essa pessoa depois
- Mostra as chamadas em uma TV, sem login
- QR code para acompanhar a senha pelo celular
- Imprime a senha em papel de 80 ou 58 mm
- Estima a espera pela média dos últimos atendimentos

## Como funciona

1. O estabelecimento cria uma conta, e cada computador escolhe o seu balcão.
2. A pessoa retira a senha no aparelho da entrada, aberto em "Retirar senha".
3. O atendente chama a próxima pelo painel.
4. A API grava a chamada e avisa os painéis, a TV e o celular por WebSocket.

[Desenho da arquitetura](docs/arquitetura.svg)

## Decisões técnicas

- **Dois balcões não chamam a mesma senha.** A consulta trava a senha escolhida, e o outro balcão pula para a seguinte.
- **Clique duplo não chama duas pessoas.** Cada balcão tem uma versão, e a API recusa um pedido repetido.
- **O dia segue o horário de Brasília.** A numeração recomeça à meia-noite daqui, seja qual for o fuso do servidor.
- **A TV volta sozinha.** Se a internet cai, ela tenta reconectar até conseguir e recebe a fila atualizada.
- **O link do celular não dá para adivinhar.** Cada senha tem um endereço aleatório.

## Tecnologias

- **Frontend:** Next.js 16, TypeScript, Tailwind CSS e Socket.IO
- **Backend:** NestJS, TypeScript, Prisma, PostgreSQL, Socket.IO, JWT e Swagger
- **Qualidade:** Jest, Playwright, ESLint, Docker e GitHub Actions

## Como rodar

```bash
git clone https://github.com/gbmacena/fila-pro.git
cd fila-pro
docker compose up --build
```

O site abre em `http://localhost:3000` e a documentação das rotas em `http://localhost:3001/api`.

### Sem Docker

Você precisa do Node.js 20.9 ou mais novo e do PostgreSQL.

```bash
cd backend
npm install
cp .env.example .env         # preencha DATABASE_URL e JWT_SECRET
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

### Testes

```bash
npm run test           # em backend e em frontend
npm run test:e2e       # só em backend
npm run test:browser   # só em frontend
```

Os testes e2e apagam todos os dados do banco em `DATABASE_URL`. Use um banco só para testes, com `test` ou `e2e` no nome.

## Licença

MIT. Veja o arquivo [LICENSE](LICENSE).

## Autor

Desenvolvido por **Gabriel Macena**
