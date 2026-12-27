# Fila-Pro

Um sistema completo de gerenciamento de filas em tempo real, desenvolvido com tecnologias modernas para facilitar o controle de atendimentos em estabelecimentos como bancos, restaurantes e clínicas.

## 📋 Descrição

O Fila-Pro é uma aplicação web que permite aos usuários gerenciar filas de atendimento de forma eficiente. Inclui funcionalidades de autenticação, criação de tickets, acompanhamento em tempo real via WebSocket, painel público para visualização e um dashboard administrativo.

## Previews

### Página inicial

![Página inicial, com a mesma fila em um restaurante, uma clínica e uma oficina](previews/landing-page.png)

### Painel do atendente

![Painel do atendente, com a senha atual, o botão que chama a próxima e a fila de espera](previews/dashboard.png)

### Tela pública

![Tela pública chamando a senha A043](previews/public-panel.png)

## ✨ Funcionalidades

- **Autenticação JWT**: Sistema seguro de login e registro de usuários
- **Gerenciamento de Filas**: Criação e controle de filas por usuário
- **Tickets em Tempo Real**: Geração de códigos e acompanhamento da posição na fila. A numeração recomeça em A001 a cada dia, no horário de Brasília
- **WebSocket Integration**: Atualizações em tempo real do status da fila
- **Painel Público**: Visualização da fila sem necessidade de login
- **Retirada de senha**: A página `/queue-entry` gera a senha em um aparelho que já entrou na conta
- **Dashboard Administrativo**: Controle completo das operações da fila
- **API RESTful**: Backend robusto com NestJS
- **Interface Responsiva**: Frontend moderno com Next.js e Tailwind CSS

## 🌐 Acesso Online

- **Frontend Deploy**: [https://fila-pro.vercel.app/](https://fila-pro.vercel.app/)
- **Backend**: [https://fila-pro-backend.onrender.com/](https://fila-pro-backend.onrender.com/)
- **Backend API Docs (Swagger)**: [https://fila-pro-backend.onrender.com/api](https://fila-pro-backend.onrender.com/api)

## 🛠️ Tecnologias Utilizadas

### Backend

- **NestJS**: Framework Node.js para aplicações escaláveis
- **TypeScript**: Tipagem estática para maior robustez
- **Prisma**: ORM para PostgreSQL
- **PostgreSQL**: Banco de dados relacional
- **JWT**: Autenticação baseada em tokens
- **WebSocket/Socket.io**: Comunicação em tempo real
- **Winston**: Sistema de logging estruturado

### Frontend

- **Next.js 16**: Framework React com App Router
- **TypeScript**: Tipagem estática
- **Tailwind CSS**: Framework CSS utilitário
- **Context API**: Gerenciamento de estado global

### DevOps & Qualidade

- **Jest**: Framework de testes
- **ESLint**: Linting de código
- **GitHub Actions**: Integração contínua

## 📋 Pré-requisitos

- Node.js (versão 20.9 ou superior)
- npm ou yarn
- PostgreSQL (versão 13 ou superior)
- Git

## 🚀 Instalação e Configuração

### 1. Clone o repositório

```bash
git clone https://github.com/gbmacena/fila-pro.git
cd fila-pro
```

### 2. Configuração do Backend

```bash
cd backend
npm install
```

#### Variáveis de Ambiente

Copie o arquivo de exemplo e configure as variáveis:

```bash
cp .env.example .env
```

Edite o `.env` com suas configurações:

```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/fila_pro"

# JWT
JWT_SECRET="sua-chave-secreta-muito-segura-aqui"

# CORS
CORS_ORIGINS="http://localhost:3000"

# Application
PORT=3001
```

#### Configuração do Banco de Dados

```bash
# Execute as migrações do Prisma
npx prisma migrate deploy

# Gere o cliente Prisma
npx prisma generate
```

O servidor não aplica migrações sozinho ao subir. Em produção, rode `npx prisma migrate deploy` antes de iniciar cada versão nova.

### 3. Configuração do Frontend

```bash
cd ../frontend
npm install
```

#### Variáveis de Ambiente do Frontend

```bash
cp .env.example .env.local
```

O exemplo já aponta para a API local:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WS_URL=http://localhost:3001
```

## ▶️ Como Executar

### Desenvolvimento

#### Backend

```bash
cd backend
npm run start:dev
```

#### Frontend

```bash
cd frontend
npm run dev
```

A aplicação estará disponível em:

- Frontend: http://localhost:3000
- Backend API: http://localhost:3001
- Documentação API: http://localhost:3001/api (Swagger)

## 🧪 Testes

### Backend

```bash
cd backend

# Testes unitários
npm run test

# Testes e2e
npm run test:e2e

# Cobertura de testes
npm run test:cov
```

Os testes e2e apagam todos os dados do banco em `DATABASE_URL`. Use um banco só para testes.

### Frontend

```bash
cd frontend

# Testes unitários
npm run test
```

## 📁 Estrutura do Projeto

```
fila-pro/
├── backend/
│   ├── src/
│   │   ├── auth/          # Módulo de autenticação
│   │   ├── common/        # Utilitários compartilhados
│   │   ├── prisma/        # Configuração do Prisma
│   │   ├── queue/         # Lógica da fila
│   │   ├── tickets/       # Gerenciamento de tickets
│   │   └── ...
│   ├── prisma/
│   │   ├── schema.prisma  # Schema do banco
│   │   └── migrations/    # Migrações
│   └── test/              # Testes e2e
├── frontend/
│   ├── src/
│   │   ├── app/           # Páginas Next.js
│   │   ├── components/    # Componentes React
│   │   ├── contexts/      # Contextos globais
│   │   ├── hooks/         # Hooks customizados
│   │   ├── services/      # Serviços de API
│   │   └── types/         # Tipos TypeScript
│   └── public/            # Assets estáticos
├── .github/
│   └── workflows/         # Integração contínua
└── README.md
```

## 🔧 Scripts Disponíveis

### Backend

- `npm run start` - Compila e inicia
- `npm run start:prod` - Inicia a versão já compilada
- `npm run start:dev` - Inicia em modo desenvolvimento
- `npm run build` - Compila TypeScript
- `npm run test` - Executa testes unitários
- `npm run test:e2e` - Executa testes e2e
- `npm run lint` - Executa ESLint

### Frontend

- `npm run dev` - Inicia servidor de desenvolvimento
- `npm run build` - Compila para produção
- `npm run start` - Inicia servidor de produção
- `npm run lint` - Executa ESLint
- `npm run test` - Executa testes

### Integração contínua

O GitHub Actions roda em cada PR para a `main` e em cada push na `main`:

- Lint e testes do backend e do frontend
- Testes e2e do backend com PostgreSQL
- Build do backend

## 📝 API Documentation

A documentação completa da API está disponível via Swagger em `/api` quando o backend estiver rodando.

### Endpoints Principais

#### Autenticação

- `POST /auth/login` - Login de usuário
- `POST /auth/register` - Registro de novo usuário

#### Filas

- `GET /queue/state` - Estado atual da fila
- `POST /queue/call-next` - Chamar próximo ticket
- `POST /queue/finish` - Finalizar atendimento
- `GET /queue/public-state/:userId` - Estado público da fila, sem login
- `GET /queue/my-position/:ticketCode` - Verificar posição na fila

#### Tickets

- `POST /tickets` - Criar novo ticket

## 🔒 Segurança

- Autenticação JWT com tokens que valem 12 horas
- CORS configurado para origens específicas
- Validação de entrada com DTOs
- Logs estruturados para auditoria
- Variáveis de ambiente para configurações sensíveis

## 📄 Licença

Este projeto está sob a licença MIT. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.
