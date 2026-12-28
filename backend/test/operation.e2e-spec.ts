import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppLogger } from '../src/common/logging/request-log';
import {
  clearDatabase,
  client,
  createAccount,
  startApp,
  TestApp,
} from './helpers';

const until = async (condition: () => boolean) => {
  for (let i = 0; i < 200 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

describe('Operação (e2e)', () => {
  let t: TestApp;

  beforeEach(async () => {
    // Uma aplicação por teste: a contagem dos limites começa do zero.
    t = await startApp({ limits: true });
    await clearDatabase(t.prisma);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await t.app.close();
    delete process.env.TRUST_PROXY;
  });

  const limitOf = (res: request.Response) =>
    Number(res.headers['x-ratelimit-limit']);
  const leftOf = (res: request.Response) =>
    Number(res.headers['x-ratelimit-remaining']);

  describe('limite de pedidos', () => {
    it('conta por conta, e uma conta não gasta o limite da outra', async () => {
      const [a, b] = [await createAccount(t), await createAccount(t)];
      const get = (token: string) => client(t.url, token).get('/counters');

      await get(a.token);
      const second = await get(a.token);
      expect([limitOf(second), leftOf(second)]).toEqual([600, 598]);
      expect(leftOf(await get(b.token))).toBe(599);
    });

    it('token forjado conta por IP: não gasta o limite da conta', async () => {
      const { userId, token } = await createAccount(t);
      const forged = new JwtService({ secret: 'outro' }).sign({ sub: userId });

      const res = await client(t.url, forged).get('/counters');
      expect([res.status, limitOf(res), leftOf(res)]).toEqual([401, 100, 99]);
      expect(leftOf(await client(t.url, token).get('/counters'))).toBe(599);
    });

    it('rotas abertas contam por IP, com ou sem conta', async () => {
      const { userId, token } = await createAccount(t);
      const paths = [`/queue/public-state/${userId}`, '/public/tickets/x'];
      for (const path of paths) {
        expect(limitOf(await client(t.url).get(path))).toBe(300);
        const logged = await client(t.url, token).get(path);
        expect([limitOf(logged), leftOf(logged)]).toEqual([300, 298]);
      }
      const login = await client(t.url, token).post('/auth/login', {});
      expect(limitOf(login)).toBe(100);
    });

    it('passou do limite: 429 com o tempo de espera', async () => {
      const wrong = { username: 'ana', password: 'x' };
      const send = () => client(t.url).post('/auth/login', wrong);
      for (let i = 0; i < 10; i++) {
        await Promise.all(Array.from({ length: 10 }, send));
      }
      const res = await send();
      expect(res.status).toBe(429);
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    });

    it('sem TRUST_PROXY, o visitante não escolhe o próprio IP; com 1, vale o que o proxy viu', async () => {
      const from = (url: string, ip: string) =>
        request(url).get('/health').set('X-Forwarded-For', ip);
      await from(t.url, '1.1.1.1');
      expect(leftOf(await from(t.url, '2.2.2.2'))).toBe(98);

      await t.app.close();
      process.env.TRUST_PROXY = '1';
      t = await startApp({ limits: true });
      await from(t.url, '1.1.1.1');
      expect(leftOf(await from(t.url, '2.2.2.2'))).toBe(99);
      // O que o visitante escreveu fica à esquerda e não conta.
      expect(leftOf(await from(t.url, '9.9.9.9, 2.2.2.2'))).toBe(98);
    });
  });

  describe('/health', () => {
    it('confere o banco', async () => {
      const res = await client(t.url).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ status: 'ok', database: 'ok' });
    });

    it.each([
      ['fora', () => Promise.reject(new Error('database down'))],
      ['parado', () => new Promise(() => {})],
    ])('banco %s é 503, em até 2 segundos', async (_, answer) => {
      jest
        .spyOn(t.prisma, '$queryRaw')
        .mockImplementation(answer as () => never);
      const start = Date.now();
      const res = await client(t.url).get('/health');
      expect(res.status).toBe(503);
      expect(res.body.database).toBe('unavailable');
      expect(Date.now() - start).toBeLessThan(2500);
    });
  });

  describe('registro', () => {
    let lines: string[];

    beforeEach(() => {
      lines = [];
      process.env.NODE_ENV = 'production';
      Logger.overrideLogger(new AppLogger());
      process.env.NODE_ENV = 'test';
      for (const stream of [process.stdout, process.stderr]) {
        jest.spyOn(stream, 'write').mockImplementation((text) => {
          lines.push(String(text));
          return true;
        });
      }
    });
    afterEach(() => Logger.overrideLogger(false));

    const logged = () =>
      lines.map(
        (line) =>
          JSON.parse(line) as {
            message: string;
            requestId: string;
            context: string;
          },
      );

    it('uma linha por pedido, com o padrão da rota e nenhum segredo', async () => {
      const { token, userId } = await createAccount(t);
      const http = client(t.url, token);
      const { publicToken } = (await http.post('/tickets')).body.data;
      const res = await client(t.url).get(`/public/tickets/${publicToken}`);
      await client(t.url).get(`/queue/public-state/${userId}`);
      await client(t.url).get('/health');
      await client(t.url).get(`/public/tickets/${publicToken}/x`);
      await until(() => lines.length >= 4);

      expect(
        logged().map(({ message }) => message.replace(/\d+ms$/, 'ms')),
      ).toEqual([
        'POST /tickets 201 ms',
        'GET /public/tickets/:token 200 ms',
        'GET /queue/public-state/:userId 200 ms',
        'GET (sem rota) 404 ms',
      ]);
      expect(logged()[1].requestId).toBe(res.headers['x-request-id']);
      const text = lines.join('');
      for (const secret of [publicToken, token, userId]) {
        expect(text).not.toContain(secret);
      }
    });

    it('o erro leva o número do pedido e não mostra o segredo da senha', async () => {
      const publicToken = 'c'.repeat(22);
      // Um erro de verdade do Prisma, com a tabela fora do lugar.
      await t.prisma.$executeRaw`ALTER TABLE "Ticket" RENAME TO "TicketX"`;
      try {
        const res = await client(t.url)
          .get(`/public/tickets/${publicToken}`)
          .set('X-Request-Id', 'pedido-1');
        expect(res.status).toBe(500);
        expect(res.headers['x-request-id']).toBe('pedido-1');
      } finally {
        await t.prisma.$executeRaw`ALTER TABLE "TicketX" RENAME TO "Ticket"`;
      }
      await until(() => lines.length >= 2);

      expect(logged().map(({ requestId }) => requestId)).toEqual([
        'pedido-1',
        'pedido-1',
      ]);
      expect(lines.join('')).not.toContain(publicToken);
    });

    it('X-Request-Id estranho é trocado', async () => {
      for (const id of ['a b', 'x'.repeat(65), '{"a":1}']) {
        const res = await client(t.url).get('/health').set('X-Request-Id', id);
        expect(res.headers['x-request-id']).toMatch(/^[\da-f-]{36}$/);
      }
    });
  });
});
