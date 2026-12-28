import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { AddressInfo } from 'net';
import { Server } from 'http';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { JWT_SECRET } from '../src/common/constants/app.constants';
import { PrismaService } from '../src/prisma/prisma.service';

export interface TestApp {
  app: INestApplication;
  prisma: PrismaService;
  url: string;
}

const noLimit = {
  increment: () =>
    Promise.resolve({
      totalHits: 0,
      timeToExpire: 0,
      isBlocked: false,
      timeToBlockExpire: 0,
    }),
};

// Porta aberta de verdade: os testes de concorrência mandam pedidos juntos.
export async function startApp({ limits = false } = {}): Promise<TestApp> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (!limits) builder.overrideProvider(ThrottlerStorage).useValue(noLimit);

  const app = (await builder.compile()).createNestApplication();
  setupApp(app);
  await app.listen(0, '127.0.0.1');

  const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
  return {
    app,
    prisma: app.get(PrismaService),
    url: `http://127.0.0.1:${port}`,
  };
}

export async function clearDatabase(prisma: PrismaService) {
  await prisma.user.deleteMany();
}

let accounts = 0;

// Direto no banco: não gasta tempo com bcrypt nem esbarra no limite do cadastro.
export async function createAccount({ prisma }: TestApp, counters = 1) {
  const username = `conta-${++accounts}`;
  const user = await prisma.user.create({
    data: {
      username,
      email: `${username}@exemplo.com.br`,
      password: 'x',
      counters: {
        create: Array.from({ length: counters }, (_, i) => ({ number: i + 1 })),
      },
    },
    include: { counters: { orderBy: { number: 'asc' } } },
  });
  const token = new JwtService({ secret: JWT_SECRET }).sign({
    sub: user.id,
    username,
  });
  return {
    userId: user.id,
    token,
    counterIds: user.counters.map(({ id }) => id),
  };
}

export function client(url: string, token?: string) {
  const send = (method: 'get' | 'post' | 'patch', path: string) => {
    const req = request(url)[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  return {
    get: (path: string) => send('get', path),
    post: (path: string, body?: object) => send('post', path).send(body),
    patch: (path: string, body?: object) => send('patch', path).send(body),
  };
}

export interface CounterBody {
  id: string;
  number: number;
  active: boolean;
  version: number;
  current: null | {
    id: string;
    code: string;
    callCount: number;
    stale: boolean;
  };
}
