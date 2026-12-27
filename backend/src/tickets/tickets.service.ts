import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ITicketsService } from '../common/interfaces/services.interface';
import {
  TICKET_CODE_PREFIX,
  TICKET_CODE_LENGTH,
} from '../common/constants/app.constants';

@Injectable()
export class TicketsService implements ITicketsService {
  constructor(private prisma: PrismaService) {}

  async createTicket(userId: string) {
    const last = await this.prisma.ticket.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { code: true },
    });

    const lastNum = last ? parseInt(last.code.slice(1)) : 0;

    let nextCode = `${TICKET_CODE_PREFIX}${(lastNum + 1)
      .toString()
      .padStart(TICKET_CODE_LENGTH, '0')}`;

    while (true) {
      try {
        const ticket = await this.prisma.ticket.create({
          data: {
            code: nextCode,
            userId,
          },
        });
        return ticket;
      } catch (e) {
        const error = e as { code: string; meta?: { target?: string[] } };
        if (error.code === 'P2002' && error.meta?.target?.includes('code')) {
          const num = parseInt(nextCode.slice(1)) + 1;
          nextCode = `${TICKET_CODE_PREFIX}${num
            .toString()
            .padStart(TICKET_CODE_LENGTH, '0')}`;
        } else {
          throw e;
        }
      }
    }
  }

  getWaitingTickets(userId: string) {
    return this.prisma.ticket.findMany({
      where: { status: 'WAITING', userId },
      orderBy: { createdAt: 'asc' },
    });
  }
}
