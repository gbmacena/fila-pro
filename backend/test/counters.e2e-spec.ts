import { queueDay } from '../src/common/queue-day';
import { QueueService } from '../src/queue/queue.service';
import {
  clearDatabase,
  client,
  CounterBody,
  createAccount,
  startApp,
  TestApp,
} from './helpers';

describe('Balcões (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(() => clearDatabase(t.prisma));
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  // Conta com balcões e senhas, e os atalhos para agir nela.
  const setup = async ({ counters = 1, tickets = 0 }) => {
    const account = await createAccount(t, counters);
    const http = client(t.url, account.token);
    for (let i = 0; i < tickets; i++) await http.post('/tickets');

    const act = (
      action: string,
      counter = 1,
      version: unknown = 0,
      body: object = {},
    ) =>
      http.post(`/counters/${account.counterIds[counter - 1]}/${action}`, {
        version,
        ...body,
      });
    const counters$ = async () =>
      (await http.get('/counters')).body.data as CounterBody[];
    const statuses = async () =>
      Object.fromEntries(
        (await t.prisma.ticket.findMany({ orderBy: { number: 'asc' } })).map(
          ({ code, status }) => [code, status],
        ),
      );
    return { ...account, http, act, counters: counters$, statuses };
  };

  // Uma senha direto no banco, no estado que o teste precisa.
  const openTicket = (userId: string, counterId: string | null, extra = {}) =>
    t.prisma.ticket.create({
      data: {
        code: 'A900',
        number: 900,
        day: queueDay(),
        status: 'CALLING',
        userId,
        counterId,
        ...extra,
      },
    });

  describe('chamar', () => {
    it('dois balcões juntos levam senhas diferentes', async () => {
      const { act, statuses } = await setup({ counters: 2, tickets: 3 });

      const calls = await Promise.all([
        act('call-next', 1),
        act('call-next', 2),
      ]);

      expect(calls.map(({ status }) => status)).toEqual([200, 200]);
      expect(calls.map(({ body }) => body.data.current.code).sort()).toEqual([
        'A001',
        'A002',
      ]);
      expect(await statuses()).toEqual({
        A001: 'CALLING',
        A002: 'CALLING',
        A003: 'WAITING',
      });
    });

    it('clique duplo: uma chamada só, e o segundo recebe a senha já chamada', async () => {
      const { act, statuses } = await setup({ tickets: 3 });

      const calls = await Promise.all([act('call-next'), act('call-next')]);
      const ok = calls.find(({ status }) => status === 200)!;
      const refused = calls.find(({ status }) => status === 409)!;

      expect(refused.body).toMatchObject({
        statusCode: 409,
        code: 'COUNTER_CHANGED',
        counter: { version: 1, current: { code: 'A001' } },
      });
      expect(refused.body.counter).toEqual(ok.body.data);
      expect(await statuses()).toEqual({
        A001: 'CALLING',
        A002: 'WAITING',
        A003: 'WAITING',
      });
    });

    it('uma senha para dois balcões: quem fica sem não perde a senha atual', async () => {
      const { act, counters, http } = await setup({ counters: 2, tickets: 2 });
      await act('call-next', 1);
      await act('call-next', 2);
      await http.post('/tickets');

      const calls = await Promise.all([
        act('call-next', 1, 1),
        act('call-next', 2, 1),
      ]);

      expect(calls.map(({ status }) => status).sort()).toEqual([200, 409]);
      const loser = calls.findIndex(({ status }) => status === 409);
      expect(calls[loser].body.code).toBe('QUEUE_EMPTY');
      expect((await counters())[loser]).toMatchObject({
        version: 1,
        current: { code: ['A001', 'A002'][loser] },
      });
    });

    it('chamar a próxima finaliza só a senha deste balcão', async () => {
      const { act, statuses } = await setup({ counters: 2, tickets: 3 });
      await act('call-next', 1);
      await act('call-next', 2);
      await act('call-next', 1, 1);

      expect(await statuses()).toEqual({
        A001: 'DONE',
        A002: 'CALLING',
        A003: 'CALLING',
      });
    });
  });

  describe('finalizar', () => {
    it('não mexe no outro balcão', async () => {
      const { act, statuses, counters } = await setup({
        counters: 2,
        tickets: 2,
      });
      await act('call-next', 1);
      await act('call-next', 2);

      const res = await act('finish', 1, 1);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ version: 2, current: null });
      expect(await statuses()).toEqual({ A001: 'DONE', A002: 'CALLING' });
      expect((await counters())[1].version).toBe(1);
    });

    it('sem senha aberta é 409 e a versão não anda', async () => {
      const { act, counters } = await setup({});
      const res = await act('finish');
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('NO_CURRENT_TICKET');
      expect((await counters())[0].version).toBe(0);
    });

    it('senha de ontem aparece no painel, não na TV, e pode ser finalizada', async () => {
      const { act, http, userId, counterIds } = await setup({});
      await openTicket(userId, counterIds[0], { day: '2020-01-01' });

      const staff = await http.get('/queue/state');
      expect(staff.body.data.counters[0].current).toMatchObject({
        code: 'A900',
        stale: true,
      });
      const tv = await http.get(`/queue/public-state/${userId}`);
      expect(tv.body.data.calls).toEqual([]);

      expect((await act('finish')).status).toBe(200);
      expect((await t.prisma.ticket.findFirst())!.status).toBe('DONE');
    });
  });

  describe('desativar e adicionar', () => {
    const patch = (
      s: Awaited<ReturnType<typeof setup>>,
      body: object,
      counter = 1,
    ) => s.http.patch(`/counters/${s.counterIds[counter - 1]}`, body);

    it('com senha aberta é 409; livre, desativa e reativa', async () => {
      const s = await setup({ tickets: 1 });
      await s.act('call-next');

      const busy = await patch(s, { active: false, version: 1 });
      expect(busy.status).toBe(409);
      expect(busy.body.code).toBe('COUNTER_BUSY');

      await s.act('finish', 1, 1);
      const off = await patch(s, { active: false, version: 2 });
      expect(off.body.data).toMatchObject({ active: false, version: 3 });

      const call = await s.act('call-next', 1, 3);
      expect(call.status).toBe(409);
      expect(call.body).toMatchObject({
        code: 'COUNTER_INACTIVE',
        counter: { active: false },
      });

      const on = await patch(s, { active: true, version: 3 });
      expect(on.body.data).toMatchObject({ active: true, version: 4 });
    });

    it('desativar e chamar juntos nunca deixa balcão inativo com senha', async () => {
      for (let round = 0; round < 10; round++) {
        const s = await setup({ tickets: 1 });
        const results = await Promise.all([
          patch(s, { active: false, version: 0 }),
          s.act('call-next'),
        ]);
        expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
        const [counter] = await s.counters();
        expect(counter.active).toBe(counter.current !== null);
      }
    });

    it('cria balcões juntos sem repetir número, até 20', async () => {
      const s = await setup({ counters: 17 });
      const created = await Promise.all(
        Array.from({ length: 5 }, () => s.http.post('/counters')),
      );

      expect(created.map(({ status }) => status).sort()).toEqual([
        201, 201, 201, 409, 409,
      ]);
      expect(created.find((r) => r.status === 409)!.body.code).toBe(
        'COUNTER_LIMIT',
      );
      expect((await s.counters()).map(({ number }) => number)).toEqual(
        Array.from({ length: 20 }, (_, i) => i + 1),
      );
    });
  });

  describe('dados do pedido', () => {
    it('recusa versão que não é número inteiro', async () => {
      const { act, http, counterIds } = await setup({ tickets: 1 });
      for (const version of ['', '0', null, true, 1.5, -1, 1e12]) {
        expect((await act('call-next', 1, version)).status).toBe(400);
      }
      const empty = await http.post(`/counters/${counterIds[0]}/call-next`);
      expect(empty.status).toBe(400);
    });

    it('"false" em texto não vira verdadeiro', async () => {
      const { http, counterIds, counters } = await setup({});
      for (const active of ['false', 0, null]) {
        const res = await http.patch(`/counters/${counterIds[0]}`, {
          active,
          version: 0,
        });
        expect(res.status).toBe(400);
      }
      expect((await counters())[0]).toMatchObject({ active: true, version: 0 });
    });
  });

  it('balcão de outra conta é 404 e nada muda', async () => {
    const mine = await setup({ tickets: 1 });
    const other = await setup({ tickets: 1 });
    const path = `/counters/${other.counterIds[0]}`;

    for (const res of [
      await mine.http.post(`${path}/call-next`, { version: 0 }),
      await mine.http.post(`${path}/finish`, { version: 0 }),
      await mine.http.patch(path, { active: false, version: 0 }),
    ]) {
      expect(res.status).toBe(404);
    }
    expect((await other.counters())[0]).toMatchObject({
      active: true,
      version: 0,
      current: null,
    });
    expect((await client(t.url).get('/counters')).status).toBe(401);
  });

  it('o próprio banco recusa duas senhas abertas no balcão e senha aberta sem balcão', async () => {
    const { userId, counterIds } = await setup({});
    await openTicket(userId, counterIds[0]);

    await expect(
      openTicket(userId, counterIds[0], { code: 'A901', number: 901 }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      openTicket(userId, null, { code: 'A902', number: 902 }),
    ).rejects.toThrow('Ticket_calling_has_counter');
  });

  it('aviso quebrado não vira erro da chamada', async () => {
    const { act, statuses } = await setup({ tickets: 1 });
    jest
      .spyOn(t.app.get(QueueService), 'getSnapshot')
      .mockRejectedValue(new Error('database down'));

    const res = await act('call-next');

    expect(res.status).toBe(200);
    expect(res.body.data.current.code).toBe('A001');
    expect(await statuses()).toEqual({ A001: 'CALLING' });
  });

  it('apagar a conta apaga balcões e senhas', async () => {
    const { act, userId } = await setup({ counters: 2, tickets: 2 });
    await act('call-next');

    await t.prisma.user.delete({ where: { id: userId } });

    expect(await t.prisma.counter.count()).toBe(0);
    expect(await t.prisma.ticket.count()).toBe(0);
  });
});
