import { queueDay } from '../src/common/queue-day';
import { QueueService } from '../src/queue/queue.service';
import { clearDatabase, createAccount, startApp, TestApp } from './helpers';

describe('Ordem da fila (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(() => clearDatabase(t.prisma));
  afterAll(() => t.app.close());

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
