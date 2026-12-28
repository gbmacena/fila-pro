// @ts-nocheck

import { Test, TestingModule } from '@nestjs/testing';
import { QueueService } from './queue.service';
import { queueDay } from '../common/queue-day';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_AVERAGE_TIME } from '../common/constants/app.constants';
import {
  NoTicketsInQueueException,
  TicketAlreadyCalledException,
  TicketNotFoundException,
} from '../common/exceptions/custom.exceptions';
import { BadRequestException, Logger } from '@nestjs/common';

describe('QueueService', () => {
  let service: QueueService;
  let prismaService: jest.Mocked<PrismaService>;

  const mockUserId = 'user-123';

  const mockTickets = [
    {
      id: 'ticket-1',
      code: 'A001',
      userId: mockUserId,
      status: 'WAITING',
      createdAt: new Date('2024-01-01T10:00:00Z'),
      calledAt: null,
      finishedAt: null,
    },
    {
      id: 'ticket-2',
      code: 'A002',
      userId: mockUserId,
      status: 'WAITING',
      createdAt: new Date('2024-01-01T10:05:00Z'),
      calledAt: null,
      finishedAt: null,
    },
    {
      id: 'ticket-3',
      code: 'A003',
      userId: mockUserId,
      status: 'CALLING',
      createdAt: new Date('2024-01-01T09:55:00Z'),
      calledAt: new Date('2024-01-01T11:00:00Z'),
      finishedAt: null,
    },
    {
      id: 'ticket-4',
      code: 'A004',
      userId: mockUserId,
      status: 'DONE',
      createdAt: new Date('2024-01-01T09:00:00Z'),
      calledAt: new Date('2024-01-01T10:00:00Z'),
      finishedAt: new Date('2024-01-01T10:30:00Z'),
    },
  ];

  beforeEach(async () => {
    const mockPrismaService = {
      ticket: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((run) =>
        Array.isArray(run) ? Promise.all(run) : run(mockPrismaService),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QueueService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<QueueService>(QueueService);
    prismaService = module.get(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  const done = (minutes: number) => ({
    calledAt: new Date('2024-01-01T10:00:00Z'),
    finishedAt: new Date(Date.parse('2024-01-01T10:00:00Z') + minutes * 60000),
  });

  // Responde como o banco: a consulta de finalizados ou a de quem espera.
  const fillQueue = ({ finished = [] }) => {
    const waiting = mockTickets.filter((t) => t.status === 'WAITING');
    prismaService.ticket.findMany.mockImplementation(({ where }) =>
      Promise.resolve(where.status === 'DONE' ? finished : waiting),
    );
    prismaService.ticket.count.mockResolvedValue(waiting.length);
    prismaService.ticket.findFirst.mockResolvedValue(mockTickets[2]);
  };

  describe('getQueueState', () => {
    it('should return correct queue state', async () => {
      fillQueue({ finished: [done(30)] });

      const result = await service.getQueueState(mockUserId);

      expect(result.current).toBe('A003');
      expect(result.next).toEqual([
        { code: 'A001', position: 1, estimatedWait: 30 },
        { code: 'A002', position: 2, estimatedWait: 60 },
      ]);
      expect(result.total).toBe(2);
      expect(result.averageTime).toBe(30);
      expect(result.estimatedWait).toBe(60);
    });

    it('should leave a forgotten ticket out of the average', async () => {
      fillQueue({ finished: [done(15 * 60), done(10), done(20)] });

      const result = await service.getQueueState(mockUserId);

      expect(result.averageTime).toBe(15);
    });

    it('should return default average time when no completed tickets', async () => {
      fillQueue({ finished: [] });

      const result = await service.getQueueState(mockUserId);

      expect(result.averageTime).toBe(DEFAULT_AVERAGE_TIME);
    });
  });

  describe('getWaitEstimate', () => {
    it('should count who is ahead', async () => {
      fillQueue({ finished: [done(10)] });

      await expect(service.getWaitEstimate(mockTickets[1])).resolves.toEqual({
        position: 3,
        estimatedWait: 30,
      });
    });

    it('should answer with nulls when the queue cannot be read', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
      prismaService.$transaction.mockRejectedValue(new Error('database down'));

      await expect(service.getWaitEstimate(mockTickets[1])).resolves.toEqual({
        position: null,
        estimatedWait: null,
      });
    });
  });

  describe('callNext', () => {
    it('should call the next ticket and finish the current one', async () => {
      prismaService.ticket.findFirst.mockResolvedValue(mockTickets[0]);
      prismaService.ticket.updateMany.mockResolvedValue({ count: 1 });
      prismaService.ticket.findMany.mockResolvedValue([]);

      await service.callNext(mockUserId);

      expect(prismaService.ticket.updateMany).toHaveBeenNthCalledWith(1, {
        where: { id: 'ticket-1', status: 'WAITING' },
        data: { status: 'CALLING', calledAt: expect.any(Date) },
      });
      expect(prismaService.ticket.updateMany).toHaveBeenNthCalledWith(2, {
        where: {
          status: 'CALLING',
          userId: mockUserId,
          day: queueDay(),
          id: { not: 'ticket-1' },
        },
        data: { status: 'DONE', finishedAt: expect.any(Date) },
      });
    });

    it('should throw NoTicketsInQueueException when no waiting tickets', async () => {
      prismaService.ticket.findFirst.mockResolvedValue(null);

      await expect(service.callNext(mockUserId)).rejects.toThrow(
        NoTicketsInQueueException,
      );
    });

    it('should not finish anyone when another attendant called first', async () => {
      prismaService.ticket.findFirst.mockResolvedValue(mockTickets[0]);
      prismaService.ticket.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.callNext(mockUserId)).rejects.toThrow(
        TicketAlreadyCalledException,
      );
      expect(prismaService.ticket.updateMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('finish', () => {
    it('should finish current calling ticket', async () => {
      const callingTicket = mockTickets.find((t) => t.status === 'CALLING');
      jest
        .mocked(prismaService.ticket.findFirst)
        .mockResolvedValue(callingTicket);
      jest.mocked(prismaService.ticket.update).mockResolvedValue({
        id: callingTicket!.id,
        code: callingTicket!.code,
        status: 'DONE',
        createdAt: callingTicket!.createdAt,
        calledAt: callingTicket!.calledAt,
        finishedAt: new Date(),
        userId: mockUserId,
      });
      jest.mocked(prismaService.ticket.findMany).mockResolvedValue([]);

      const result = await service.finish(mockUserId);

      expect(prismaService.ticket.update).toHaveBeenCalledWith({
        where: { id: callingTicket!.id },
        data: { status: 'DONE', finishedAt: expect.any(Date) },
      });
      expect(result).toBeDefined();
    });

    it('should throw BadRequestException when no calling ticket', async () => {
      jest.mocked(prismaService.ticket.findFirst).mockResolvedValue(null);

      await expect(service.finish(mockUserId)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('getMyPosition', () => {
    it('should return ticket position correctly', async () => {
      prismaService.ticket.findFirst.mockResolvedValue(mockTickets[1]);
      prismaService.ticket.count.mockResolvedValue(1);
      prismaService.ticket.findMany.mockResolvedValue([done(30)]);

      const result = await service.getMyPosition('A002', mockUserId);

      expect(result).toEqual({
        code: 'A002',
        position: 2,
        estimatedWait: 60,
        status: 'WAITING',
      });
    });

    it('should throw TicketNotFoundException when ticket not found', async () => {
      jest.mocked(prismaService.ticket.findFirst).mockResolvedValue(null);

      await expect(
        service.getMyPosition('INVALID', mockUserId),
      ).rejects.toThrow(TicketNotFoundException);
    });

    it('should return position for calling ticket', async () => {
      const ticketCode = 'A003';
      const ticket = mockTickets.find((t) => t.code === ticketCode);

      prismaService.ticket.findFirst

        .mockResolvedValueOnce(ticket)

        .mockResolvedValueOnce(ticket);

      const result = await service.getMyPosition(ticketCode, mockUserId);

      expect(result).toEqual({
        message: 'Sua vez! Dirija-se ao balcão',
      });
    });
  });

  describe('getPublicQueueState', () => {
    it('should return public queue state', async () => {
      fillQueue({});

      const result = await service.getPublicQueueState(mockUserId);

      expect(result.current).toBe('A003');
      expect(result.next).toHaveLength(2);
      expect(result.total).toBe(2);
    });
  });
});
