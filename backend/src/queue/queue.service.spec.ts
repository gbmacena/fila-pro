import { Logger } from '@nestjs/common';
import { Ticket } from '@prisma/client';
import { DEFAULT_AVERAGE_TIME } from '../common/constants/app.constants';
import { queueDay } from '../common/queue-day';
import { PrismaService } from '../prisma/prisma.service';
import { CounterPresence } from './counter-presence';
import { estimateWait, QueueService } from './queue.service';

const today = queueDay();

const done = (minutes: number) => ({
  calledAt: new Date('2024-01-01T10:00:00Z'),
  finishedAt: new Date(Date.parse('2024-01-01T10:00:00Z') + minutes * 60000),
});

const counter = (number: number, open?: object, active = true) => ({
  id: `balcao-${number}`,
  number,
  active,
  version: 0,
  tickets: open
    ? [{ id: 't', code: 'A001', callCount: 1, day: today, ...open }]
    : [],
});

const waiting = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `senha-${i}`,
    code: `A${i + 10}`,
    priority: false,
  }));

describe('QueueService', () => {
  const transaction = jest.fn();
  const query = jest.fn();
  const service = new QueueService(
    {
      $transaction: transaction,
      counter: { findMany: query, count: query },
      ticket: { findMany: query, count: query },
    } as unknown as PrismaService,
    new CounterPresence(),
  );

  // Responde na ordem das consultas de getSnapshot.
  const fill = ({
    counters = [counter(1)] as object[],
    next = waiting(2),
    finished = [] as object[],
  }) => transaction.mockResolvedValue([counters, next, next.length, finished]);

  beforeEach(() => jest.clearAllMocks());

  describe('espera estimada', () => {
    it('divide a fila pelos balcões', () => {
      expect(estimateWait(4, 3, 5)).toBe(10);
      expect(estimateWait(3, 3, 5)).toBe(5);
    });

    it('sem balcão ativo, conta como um', () => {
      expect(estimateWait(2, 0, 5)).toBe(10);
    });

    it('conta só balcão ativo', async () => {
      fill({
        counters: [counter(1), counter(2), counter(3, undefined, false)],
        next: waiting(3),
        finished: [done(10)],
      });
      const { staff } = await service.getSnapshot('conta');
      expect(staff.next.map((t) => t.estimatedWait)).toEqual([10, 10, 20]);
    });

    it('senha esquecida aberta fica fora da média', async () => {
      fill({ finished: [done(15 * 60), done(10), done(20)] });
      expect((await service.getSnapshot('conta')).staff.averageTime).toBe(15);
    });

    it('sem atendimento finalizado, usa o padrão', async () => {
      fill({});
      expect((await service.getSnapshot('conta')).staff.averageTime).toBe(
        DEFAULT_AVERAGE_TIME,
      );
    });
  });

  describe('getSnapshot', () => {
    it('na TV, a última chamada vem primeiro e a senha de outro dia não aparece', async () => {
      fill({
        counters: [
          counter(1, { code: 'A005', calledAt: new Date(1000) }),
          counter(2, { code: 'A006', calledAt: new Date(2000), callCount: 2 }),
          counter(3, { code: 'A009', day: '2020-01-01' }),
          counter(4),
        ],
        next: waiting(7),
      });

      const { staff, panel } = await service.getSnapshot('conta');

      expect(panel).toEqual({
        calls: [
          { code: 'A006', counter: 2, callCount: 2 },
          { code: 'A005', counter: 1, callCount: 1 },
        ],
        next: waiting(5).map(({ code }) => ({ code })),
        total: 7,
      });
      expect(staff.counters.map((c) => c.current?.stale)).toEqual([
        false,
        false,
        true,
        undefined,
      ]);
      expect(staff.next).toHaveLength(7);
    });
  });

  describe('getWaitEstimate', () => {
    const ticket = { userId: 'conta', day: today, number: 5 } as Ticket;

    it('conta quem está na frente', async () => {
      transaction.mockResolvedValue([3, 2, [done(10)]]);
      await expect(service.getWaitEstimate(ticket)).resolves.toEqual({
        position: 4,
        estimatedWait: 20,
      });
    });

    it('responde com nulos quando não consegue ler a fila', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
      transaction.mockRejectedValue(new Error('database down'));
      await expect(service.getWaitEstimate(ticket)).resolves.toEqual({
        position: null,
        estimatedWait: null,
      });
    });
  });
});
