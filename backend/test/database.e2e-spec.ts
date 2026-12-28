import { Prisma } from '@prisma/client';
import { queueDay } from '../src/common/queue-day';
import { QueueService } from '../src/queue/queue.service';
import {
  clearDatabase,
  client,
  createAccount,
  startApp,
  TestApp,
} from './helpers';

describe('Banco ocupado ou mudando (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(() => clearDatabase(t.prisma));
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  // Trava em outra conexão, espera o pedido chegar nela, muda os dados e solta.
  const whileBlocked = async <T>(
    lock: Prisma.Sql,
    request: () => PromiseLike<T>,
    change: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ): Promise<T> => {
    let running!: Promise<T>;
    await t.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw(lock);
        running = Promise.resolve(request());
        // Se falhar antes da hora, o erro aparece no fim, para quem chamou.
        running.catch(() => {});
        let waiting = 0;
        while (waiting === 0) {
          // Fora da transação: dentro dela, esta visão do banco não se atualiza.
          [{ waiting }] = await t.prisma.$queryRaw<{ waiting: number }[]>`
            SELECT count(*)::int AS waiting FROM pg_stat_activity
            WHERE wait_event_type = 'Lock' AND datname = current_database()`;
        }
        await change(tx);
      },
      { timeout: 10_000 },
    );
    return running;
  };

  // Direto no banco: pelo HTTP sairia um aviso, e a leitura dele também pararia na trava.
  const waiting = async (userId: string, number: number) =>
    (
      await t.prisma.ticket.create({
        data: { code: `A00${number}`, number, day: queueDay(), userId },
      })
    ).id;

  it('espera longa demais pelo balcão: 503, nada gravado, dá para repetir', async () => {
    const { token, counterIds, userId } = await createAccount(t);
    const http = client(t.url, token);
    await waiting(userId, 1);
    const call = () =>
      http.post(`/counters/${counterIds[0]}/call-next`, { version: 0 });

    // O limite de verdade é 5 segundos.
    const transaction = t.prisma.$transaction.bind(t.prisma) as (
      run: unknown,
      options: object,
    ) => Promise<unknown>;

    const res = await whileBlocked(
      Prisma.sql`SELECT 1 FROM "Counter" FOR UPDATE`,
      () => {
        jest
          .spyOn(t.prisma, '$transaction')
          .mockImplementationOnce(((run: unknown, options: object) =>
            transaction(run, { ...options, timeout: 200 })) as never);
        return call();
      },
      () => new Promise((resolve) => setTimeout(resolve, 600)),
    );

    expect(res.status).toBe(503);
    expect(res.body.code).toBe('DATABASE_BUSY');
    const again = await call();
    expect(again.status).toBe(200);
    expect(again.body.data).toMatchObject({
      version: 1,
      current: { code: 'A001' },
    });
  });

  // A leitura para no meio, a fila muda, e o resto da leitura precisa ver a fila de antes.
  describe('mudança no meio da leitura', () => {
    const setup = async () => {
      const { userId, counterIds } = await createAccount(t);
      const first = await waiting(userId, 1);
      const second = await waiting(userId, 2);
      await t.prisma.ticket.update({
        where: { id: first },
        data: {
          status: 'CALLING',
          calledAt: new Date(),
          counterId: counterIds[0],
        },
      });
      return { userId, counterId: counterIds[0], first, second };
    };
    const callSecond =
      ({ counterId, first, second }: Awaited<ReturnType<typeof setup>>) =>
      async (tx: Prisma.TransactionClient) => {
        await tx.ticket.update({
          where: { id: first },
          data: { status: 'DONE', finishedAt: new Date() },
        });
        await tx.ticket.update({
          where: { id: second },
          data: { status: 'CALLING', calledAt: new Date(), counterId },
        });
        await tx.counter.update({
          where: { id: counterId },
          data: { version: { increment: 1 } },
        });
      };

    it('painel e tela pública: tudo de antes', async () => {
      const queue = await setup();
      const { staff } = await whileBlocked(
        Prisma.sql`LOCK TABLE "Ticket" IN ACCESS EXCLUSIVE MODE`,
        () => t.app.get(QueueService).getSnapshot(queue.userId),
        callSecond(queue),
      );
      expect(staff.counters[0]).toMatchObject({
        version: 0,
        current: { code: 'A001' },
      });
      expect(staff.next.map(({ code }) => code)).toEqual(['A002']);
    });

    it('celular: tudo de antes', async () => {
      const queue = await setup();
      const views = await whileBlocked(
        Prisma.sql`LOCK TABLE "Counter" IN ACCESS EXCLUSIVE MODE`,
        () =>
          t.app
            .get(QueueService)
            .getTicketViews(queue.userId, [queue.first, queue.second]),
        callSecond(queue),
      );
      expect(views.get(queue.second)).toMatchObject({
        status: 'WAITING',
        position: 1,
      });
    });
  });
});
