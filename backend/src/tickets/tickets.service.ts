import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { queueDay } from '../common/queue-day';
import {
  TICKET_CODE_PREFIX,
  TICKET_CODE_LENGTH,
} from '../common/constants/app.constants';

@Injectable()
export class TicketsService {
  constructor(private prisma: PrismaService) {}

  async createTicket(userId: string) {
    const day = queueDay();

    const last = await this.prisma.ticket.findFirst({
      where: { userId, day, priority: false },
      orderBy: { number: 'desc' },
      select: { number: true },
    });

    for (let number = (last?.number ?? 0) + 1; ; number++) {
      try {
        return await this.prisma.ticket.create({
          data: { number, code: ticketCode(number), day, userId },
        });
      } catch (error) {
        if (!isCodeTaken(error)) throw error;
      }
    }
  }
}

const ticketCode = (number: number) =>
  TICKET_CODE_PREFIX + String(number).padStart(TICKET_CODE_LENGTH, '0');

// Outra pessoa levou este número enquanto ele era gerado.
const isCodeTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002' &&
  !!(error.meta?.target as string[] | undefined)?.includes('code');
