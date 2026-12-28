import { queueDay } from '../src/common/queue-day';
import { QueueService } from '../src/queue/queue.service';
import {
  clearDatabase,
  client,
  createAccount,
  startApp,
  TestApp,
} from './helpers';

describe('Ordem da fila (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(() => clearDatabase(t.prisma));
  afterAll(() => t.app.close());

  const issue = async (http: ReturnType<typeof client>, priority?: boolean) =>
    (await http.post('/tickets', { priority })).body.data as {
      code: string;
      priority: boolean;
      position: number;
    };

  it('preferencial tirada depois de cinco comuns é a próxima', async () => {
    const { token, counterIds } = await createAccount(t);
    const http = client(t.url, token);
    for (let i = 0; i < 5; i++) await issue(http);

    expect(await issue(http, true)).toMatchObject({
      code: 'P001',
      priority: true,
      position: 1,
    });
    expect(await issue(http, false)).toMatchObject({
      code: 'A006',
      priority: false,
      position: 7,
    });

    const called: string[] = [];
    for (let version = 0; version < 3; version++) {
      const { body } = await http.post(`/counters/${counterIds[0]}/call-next`, {
        version,
      });
      called.push(body.data.current.code as string);
    }
    expect(called).toEqual(['P001', 'A001', 'A002']);
  });

  it('A e P numeram separado, mesmo tiradas juntas', async () => {
    const { token } = await createAccount(t);
    const http = client(t.url, token);
    const issued = await Promise.all(
      Array.from({ length: 30 }, (_, i) => issue(http, i % 2 === 0)),
    );
    const numbered = (prefix: string) =>
      Array.from(
        { length: 15 },
        (_, i) => prefix + String(i + 1).padStart(3, '0'),
      );
    expect(issued.map(({ code }) => code).sort()).toEqual([
      ...numbered('A'),
      ...numbered('P'),
    ]);
  });

  it('"false" em texto não vira preferencial', async () => {
    const { token } = await createAccount(t);
    const http = client(t.url, token);
    for (const priority of ['false', 'true', 0, 1, '']) {
      expect((await http.post('/tickets', { priority })).status).toBe(400);
    }
    expect(await t.prisma.ticket.count()).toBe(0);
  });

  it('preferencial antes, depois o número, mesmo com a hora empatada', async () => {
    const { userId } = await createAccount(t);
    const day = queueDay();
    const createdAt = new Date();
    // Gravadas fora de ordem: se a hora ou o id decidissem, a fila sairia trocada.
    await t.prisma.ticket.createMany({
      data: ['A003', 'P002', 'A001', 'A1000', 'P001', 'A002'].map(
        (code, index) => ({
          id: `${userId}-${index}`,
          code,
          number: Number(code.slice(1)),
          priority: code.startsWith('P'),
          userId,
          day,
          createdAt,
        }),
      ),
    });
    const expected = ['P001', 'P002', 'A001', 'A002', 'A003', 'A1000'];
    const queue = t.app.get(QueueService);

    const { staff } = await queue.getSnapshot(userId);
    expect(staff.next.map(({ code }) => code)).toEqual(expected);

    // A posição dita a cada pessoa é a mesma da lista.
    for (const ticket of await t.prisma.ticket.findMany()) {
      const { position } = await queue.getWaitEstimate(ticket);
      expect(expected[position! - 1]).toBe(ticket.code);
    }
  });
});
