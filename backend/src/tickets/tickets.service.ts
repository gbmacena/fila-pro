import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { queueDay } from '../common/queue-day';
import { TICKET_NUMBER_LENGTH } from '../common/constants/app.constants';

@Injectable()
export class TicketsService {
  constructor(private prisma: PrismaService) {}

  async createTicket(userId: string, priority = false) {
    const day = queueDay();

    // Comum e preferencial têm cada uma a sua numeração: A001 e P001.
    const last = await this.prisma.ticket.findFirst({
      where: { userId, day, priority },
      orderBy: { number: 'desc' },
      select: { number: true },
    });

    for (let number = (last?.number ?? 0) + 1; ; number++) {
      try {
        return await this.prisma.ticket.create({
          data: {
            number,
            code: ticketCode(number, priority),
            priority,
            publicToken: randomBytes(16).toString('base64url'),
            day,
            userId,
          },
        });
      } catch (error) {
        if (!isCodeTaken(error)) throw error;
      }
    }
  }
}

const ticketCode = (number: number, priority: boolean) =>
  (priority ? 'P' : 'A') + String(number).padStart(TICKET_NUMBER_LENGTH, '0');

// Outra pessoa levou este número enquanto ele era gerado.
const isCodeTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002' &&
  !!(error.meta?.target as string[] | undefined)?.includes('code');
