# FilaPro

Senha e fila de atendimento em tempo real, para restaurante, clínica, oficina ou qualquer lugar com balcão. A pessoa retira a senha, o atendente chama a próxima e a tela pública mostra na hora.

[Site](https://fila-pro.vercel.app/) · [Documentação da API](https://fila-pro-backend.onrender.com/api)

## Telas

### Página inicial

![Página inicial, com a mesma fila em um restaurante, uma clínica e uma oficina](previews/landing-page.png)

### Painel do atendente

![Painel do atendente, com a senha atual, o botão que chama a próxima e a fila de espera](previews/dashboard.png)

### Tela pública

![Tela pública chamando a senha A043](previews/public-panel.png)

## O que faz

- Gera senhas em sequência, recomeçando em A001 a cada dia
- Chama a próxima senha e finaliza o atendimento
- Mostra a senha atual e as próximas em uma TV, sem login
- Estima a espera pela média dos últimos atendimentos

## Como funciona

1. O estabelecimento cria uma conta e entra nela no aparelho da entrada, em `/queue-entry`.
2. A pessoa toca no aparelho e recebe a senha, a posição e a espera estimada.
3. O atendente chama a próxima pelo painel.
4. A API grava a chamada e avisa o painel e a TV por WebSocket.

Cada conta tem uma fila e um atendimento por vez.

## Decisões técnicas

- **Dois atendentes não chamam a mesma senha.** A condição vai na própria gravação: se os dois clicam juntos, só um consegue.
- **O dia segue o horário de Brasília.** A numeração recomeça à meia-noite daqui, seja qual for o fuso do servidor.
- **A TV volta sozinha.** Se a internet cai, ela tenta reconectar até conseguir e recebe a fila atualizada.
- **Atendimento esquecido aberto não estraga a estimativa.** Tempos longos demais ficam fora da média.

## Tecnologias

- **Frontend:** Next.js 16, TypeScript, Tailwind CSS e Socket.IO
- **Backend:** NestJS, TypeScript, Prisma, PostgreSQL, Socket.IO, JWT e Swagger
- **Qualidade:** Jest, ESLint e GitHub Actions

## Como rodar

Você precisa do Node.js 20.9 ou mais novo e do PostgreSQL.

```bash
git clone https://github.com/gbmacena/fila-pro.git
cd fila-pro
```

### Backend

```bash
cd backend
npm install
cp .env.example .env
```

Preencha no `.env`:

| Variável | O que é |
| --- | --- |
| `DATABASE_URL` | Endereço do banco: `postgresql://usuario:senha@localhost:5432/fila_pro` |
| `JWT_SECRET` | Segredo que assina o login. Gere com `openssl rand -hex 32` |
| `PORT` | `3001` |
| `CORS_ORIGINS` | Endereço do site: `http://localhost:3000` |

```bash
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

A documentação das rotas abre em `http://localhost:3001/api`. O servidor não aplica migrações sozinho: em produção, rode `npx prisma migrate deploy` antes de iniciar cada versão nova.

### Frontend

Em outro terminal:

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

O site abre em `http://localhost:3000`.

### Testes

```bash
npm run test       # em backend e em frontend
npm run test:e2e   # só em backend
```

Os testes e2e apagam todos os dados do banco em `DATABASE_URL`. Use um banco só para testes.

## Licença

MIT. Veja o arquivo [LICENSE](LICENSE).

## Autor

Desenvolvido por **Gabriel Macena**
