import { queueDay } from '../src/common/queue-day';
import {
  clearDatabase,
  client,
  createAccount,
  startApp,
  TestApp,
} from './helpers';

describe('Senha no celular (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(() => clearDatabase(t.prisma));
  afterAll(() => t.app.close());

  // Sem conta: é assim que o celular abre.
  const open = (token: string) => client(t.url).get(`/public/tickets/${token}`);

  it('mostra só a senha do endereço, e ele não vaza nem fica guardado', async () => {
    const { token } = await createAccount(t);
    const http = client(t.url, token);
    await http.post('/tickets');
    const { publicToken } = (await http.post('/tickets')).body.data;

    const res = await open(publicToken as string);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      code: 'A002',
      priority: false,
      status: 'WAITING',
      position: 2,
      estimatedWait: 6,
      counter: null,
      callCount: 0,
    });
    expect(res.headers).toMatchObject({
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex',
      'cache-control': 'no-store',
    });
  });

  it('cada senha tem um segredo diferente', async () => {
    const { token } = await createAccount(t);
    const http = client(t.url, token);
    const issued = await Promise.all(
      Array.from({ length: 10 }, () => http.post('/tickets')),
    );
    const tokens = issued.map(({ body }) => body.data.publicToken as string);
    expect(new Set(tokens).size).toBe(10);
  });

  it('senha de outro dia acabou, mesmo que ninguém a tenha finalizado', async () => {
    const { userId, counterIds } = await createAccount(t);
    const publicToken = 'a'.repeat(22);
    await t.prisma.ticket.create({
      data: {
        code: 'A001',
        number: 1,
        day: '2020-01-01',
        status: 'CALLING',
        counterId: counterIds[0],
        userId,
        publicToken,
      },
    });
    expect((await open(publicToken)).body.data).toMatchObject({
      status: 'EXPIRED',
      position: null,
      counter: null,
    });
  });

  it('endereço que não existe ou fora do formato é 404, inclusive o número e o id da senha', async () => {
    const { userId } = await createAccount(t);
    const { id } = await t.prisma.ticket.create({
      data: { code: 'A001', number: 1, day: queueDay(), userId },
    });
    for (const token of ['b'.repeat(22), 'A001', id, 'null', '%00', '..%2f']) {
      const res = await open(token);
      expect(res.status).toBe(404);
      expect(res.headers['cache-control']).toBe('no-store');
    }
  });
});
