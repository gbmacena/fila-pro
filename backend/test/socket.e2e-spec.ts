import { io, Socket } from 'socket.io-client';
import { QueueService } from '../src/queue/queue.service';
import {
  clearDatabase,
  client,
  createAccount,
  startApp,
  TestApp,
} from './helpers';

const EVENTS = [
  'queueUpdate',
  'publicQueueUpdate',
  'ticketUpdate',
  'counterBusy',
  'counterTaken',
];

describe('Tempo real (e2e)', () => {
  let t: TestApp;
  let sockets: Socket[] = [];

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(() => clearDatabase(t.prisma));
  afterEach(() => {
    sockets.forEach((socket) => socket.disconnect());
    sockets = [];
    jest.restoreAllMocks();
  });
  afterAll(() => t.app.close());

  const connect = (auth: Record<string, unknown>) => {
    const socket = io(t.url, {
      auth,
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    sockets.push(socket);
    const received: { event: string; state: Record<string, unknown> }[] = [];
    for (const event of EVENTS) {
      socket.on(event, (state) => received.push({ event, state }));
    }
    return { socket, received };
  };

  const until = async (condition: () => boolean, ms = 5000) => {
    const limit = Date.now() + ms;
    while (!condition()) {
      if (Date.now() > limit) throw new Error('Tempo esgotado');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };
  // Tempo para um aviso indevido chegar.
  const quiet = () => new Promise((resolve) => setTimeout(resolve, 200));

  it('cada tela só recebe o evento da sua sala', async () => {
    const { userId, token } = await createAccount(t);
    const desk = connect({ token });
    const tv = connect({ userId });
    const spy = connect({ userId: `staff:${userId}` });
    await until(() =>
      [desk, tv, spy].every(({ received }) => received.length === 1),
    );

    await client(t.url, token).post('/tickets');
    await until(() => desk.received.length > 1 && tv.received.length > 1);
    await quiet();

    const events = (screen: typeof desk) => [
      ...new Set(screen.received.map(({ event }) => event)),
    ];
    expect(events(desk)).toEqual(['queueUpdate']);
    expect(events(tv)).toEqual(['publicQueueUpdate']);
    expect(spy.received).toHaveLength(1);
    expect(spy.received[0].state.total).toBe(0);
  });

  it('TV e celulares recebem só os campos públicos, e cada celular só a sua senha', async () => {
    const { userId, token, counterIds } = await createAccount(t, 2);
    const http = client(t.url, token);
    const issue = async (priority = false) =>
      (await http.post('/tickets', { priority })).body.data as {
        code: string;
        publicToken: string;
      };
    const [first, second] = [await issue(), await issue()];
    const desk = connect({ token });
    const tv = connect({ userId });
    const phone = connect({ ticketToken: first.publicToken });
    const other = connect({ ticketToken: second.publicToken });
    await until(() =>
      [desk, tv, phone, other].every(({ received }) => received.length === 1),
    );
    const last = (screen: typeof desk) => screen.received.at(-1)!.state;
    expect(last(other)).toEqual({
      code: 'A002',
      priority: false,
      status: 'WAITING',
      position: 2,
      estimatedWait: 3,
      counter: null,
      callCount: 0,
    });

    // Uma preferencial passa na frente, depois os dois balcões chamam.
    await issue(true);
    await until(() => last(other).position === 3);
    await http.post(`/counters/${counterIds[0]}/call-next`, { version: 0 });
    await http.post(`/counters/${counterIds[1]}/call-next`, { version: 0 });
    await until(() => last(phone).status === 'CALLING');
    expect(last(phone)).toEqual({
      code: 'A001',
      priority: false,
      status: 'CALLING',
      position: null,
      estimatedWait: null,
      counter: 2,
      callCount: 1,
    });
    await http.post(`/counters/${counterIds[1]}/no-show`, { version: 1 });
    await until(() => last(phone).status === 'NO_SHOW');
    expect(last(phone).counter).toBeNull();
    await quiet();

    const keys = (value: object) => Object.keys(value).sort();
    for (const { event, state } of tv.received) {
      expect(event).toBe('publicQueueUpdate');
      expect(keys(state)).toEqual(['calls', 'next', 'total']);
      for (const call of state.calls as object[]) {
        expect(keys(call)).toEqual(['callCount', 'code', 'counter']);
      }
      for (const next of state.next as object[]) {
        expect(keys(next)).toEqual(['code']);
      }
    }
    for (const [screen, code] of [
      [phone, 'A001'],
      [other, 'A002'],
    ] as const) {
      for (const { event, state } of screen.received) {
        expect(event).toBe('ticketUpdate');
        expect(state.code).toBe(code);
        expect(keys(state)).toEqual([
          'callCount',
          'code',
          'counter',
          'estimatedWait',
          'position',
          'priority',
          'status',
        ]);
      }
    }

    // E no texto inteiro nada que identifique a conta, as senhas ou o painel.
    const ids = (await t.prisma.ticket.findMany()).map(({ id }) => id);
    const secrets = [
      userId,
      ...counterIds,
      ...ids,
      first.publicToken,
      second.publicToken,
      'version',
      'noShows',
    ];
    const text = JSON.stringify([tv, phone, other].map((s) => s.received));
    expect(secrets.filter((secret) => text.includes(secret))).toEqual([]);
    // Nem o painel recebe o segredo do celular.
    const deskText = JSON.stringify(desk.received);
    expect(deskText).not.toContain(first.publicToken);
  });

  it('senha de outro dia: o celular recebe que ela acabou', async () => {
    const { userId } = await createAccount(t);
    const publicToken = 'a'.repeat(22);
    await t.prisma.ticket.create({
      data: { code: 'A001', number: 1, day: '2020-01-01', userId, publicToken },
    });
    const phone = connect({ ticketToken: publicToken });
    await until(() => phone.received.length === 1);
    expect(phone.received[0].state).toMatchObject({
      status: 'EXPIRED',
      position: null,
    });
  });

  it('quem conecta recebe o estado, e ninguém mais é avisado', async () => {
    const { userId } = await createAccount(t);
    const first = connect({ userId });
    await until(() => first.received.length === 1);

    const second = connect({ userId });
    await until(() => second.received.length === 1);
    await quiet();

    expect(first.received).toHaveLength(1);
  });

  it('o último aviso é igual ao banco depois de 20 mudanças juntas', async () => {
    const { userId, token } = await createAccount(t);
    const tv = connect({ userId });
    await until(() => tv.received.length === 1);

    await Promise.all(
      Array.from({ length: 20 }, () => client(t.url, token).post('/tickets')),
    );
    await until(() => tv.received.at(-1)!.state.total === 20);
    await quiet();

    const now = await client(t.url).get(`/queue/public-state/${userId}`);
    expect(tv.received.at(-1)!.state).toEqual(now.body.data);
  });

  it('a falha no aviso não vira erro da ação', async () => {
    const { token } = await createAccount(t);
    jest
      .spyOn(t.app.get(QueueService), 'getSnapshot')
      .mockRejectedValue(new Error('database down'));

    const res = await client(t.url, token).post('/tickets');

    expect(res.status).toBe(201);
    expect(await t.prisma.ticket.count()).toBe(1);
  });

  describe('balcão aberto em duas telas', () => {
    type Screen = ReturnType<typeof connect>;
    const got = (screen: Screen, event: string) =>
      screen.received.filter((item) => item.event === event);
    const inUse = (screen: Screen) =>
      (
        got(screen, 'queueUpdate').at(-1)?.state.counters as
          | { inUse: boolean }[]
          | undefined
      )?.map((counter) => counter.inUse);

    it('avisa quem chega, deixa assumir e avisa quem saiu', async () => {
      const { token, counterIds } = await createAccount(t, 2);
      const auth = { token, counterId: counterIds[1] };
      const about = { counterId: counterIds[1], number: 2 };

      const first = connect({ ...auth, tabId: 'a' });
      await until(() => inUse(first)?.[1] === true);
      expect(inUse(first)).toEqual([false, true]);

      const second = connect({ ...auth, tabId: 'b' });
      await until(() => got(second, 'counterBusy').length === 1);
      expect(got(second, 'counterBusy')[0].state).toEqual(about);
      expect(got(first, 'counterTaken')).toHaveLength(0);

      const third = connect({ ...auth, tabId: 'b', takeOver: true });
      await until(() => got(first, 'counterTaken').length === 1);
      expect(got(first, 'counterTaken')[0].state).toEqual(about);

      // As telas que não são donas caem, e o balcão continua ocupado.
      first.socket.disconnect();
      second.socket.disconnect();
      await quiet();
      expect(inUse(third)).toEqual([false, true]);
    });

    it('recarregar a página não conta como outra tela, e fechar libera', async () => {
      const { token, counterIds } = await createAccount(t);
      const auth = { token, counterId: counterIds[0], tabId: 'a' };
      const watcher = connect({ token });
      const before = connect(auth);
      await until(() => inUse(watcher)?.[0] === true);

      const after = connect(auth);
      await until(() => after.received.length > 0);
      before.socket.disconnect();
      await quiet();
      expect(got(after, 'counterBusy')).toHaveLength(0);
      expect(got(before, 'counterTaken')).toHaveLength(0);
      expect(inUse(watcher)).toEqual([true]);

      after.socket.disconnect();
      await until(() => inUse(watcher)?.[0] === false);
    });

    it('balcão de outra conta desconecta', async () => {
      const mine = await createAccount(t);
      const other = await createAccount(t);
      const { socket, received } = connect({
        token: mine.token,
        counterId: other.counterIds[0],
        tabId: 'a',
      });
      await until(() => !socket.active && socket.disconnected);
      expect(received).toHaveLength(0);
    });
  });

  it('desconecta quem não se identifica', async () => {
    for (const auth of [
      {},
      { userId: { not: '' } },
      { token: 'abc' },
      { ticketToken: 'b'.repeat(22) },
      { ticketToken: { not: '' } },
    ]) {
      const { socket, received } = connect(auth);
      await until(() => socket.active === false && socket.disconnected);
      expect(received).toHaveLength(0);
    }
  });
});
