// @ts-nocheck

import { Test, TestingModule } from '@nestjs/testing';
import { TicketsService } from './tickets.service';
import { queueDay } from '../common/queue-day';
import { PrismaService } from '../prisma/prisma.service';

describe('TicketsService', () => {
  let service: TicketsService;
  let prismaService: jest.Mocked<PrismaService>;

  const mockUserId = 'user-123';

  const mockTicket = {
    id: 'ticket-123',
    code: 'A001',
    userId: mockUserId,
    status: 'WAITING',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const mockPrismaService = {
      ticket: {
        findMany: jest.fn(),
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<TicketsService>(TicketsService);
    prismaService = module.get(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createTicket', () => {
    it('should create first ticket with code A001', async () => {
      prismaService.ticket.findFirst.mockResolvedValue(null);
      prismaService.ticket.create.mockResolvedValue(mockTicket);

      await expect(service.createTicket(mockUserId)).resolves.toEqual(
        mockTicket,
      );
      expect(prismaService.ticket.create).toHaveBeenCalledWith({
        data: {
          number: 1,
          code: 'A001',
          priority: false,
          publicToken: expect.stringMatching(/^[\w-]{22}$/),
          day: queueDay(),
          userId: mockUserId,
        },
      });
    });

    it('should continue from the last ticket, past A999', async () => {
      prismaService.ticket.findFirst.mockResolvedValue({ number: 999 });
      prismaService.ticket.create.mockResolvedValue(mockTicket);

      await service.createTicket(mockUserId);

      expect(prismaService.ticket.create).toHaveBeenCalledWith({
        data: {
          number: 1000,
          code: 'A1000',
          priority: false,
          publicToken: expect.stringMatching(/^[\w-]{22}$/),
          day: queueDay(),
          userId: mockUserId,
        },
      });
    });
  });
});
