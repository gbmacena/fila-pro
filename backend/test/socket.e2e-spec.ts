import { io, Socket } from 'socket.io-client';
import { QueueService } from '../src/queue/queue.service';
import {
  clearDatabase,
  client,
  createAccount,
  startApp,
  TestApp,
} from './helpers';

const EVENTS = ['queueUpdate', 'publicQueueUpdate'];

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

  it('desconecta quem não se identifica', async () => {
    for (const auth of [{}, { userId: { not: '' } }, { token: 'abc' }]) {
      const { socket, received } = connect(auth);
      await until(() => socket.active === false && socket.disconnected);
      expect(received).toHaveLength(0);
    }
  });
});
