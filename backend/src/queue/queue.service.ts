import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma, Ticket } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { aheadOf, QUEUE_ORDER } from './queue-order';
import { queueDay } from '../common/queue-day';
import {
  AVERAGE_TIME_SAMPLE,
  DEFAULT_AVERAGE_TIME,
  MAX_SERVICE_MINUTES,
} from '../common/constants/app.constants';
import {
  NoTicketsInQueueException,
  TicketAlreadyCalledException,
  TicketNotFoundException,
} from '../common/exceptions/custom.exceptions';

const STAFF_NEXT_LIMIT = 20;
const PANEL_NEXT_LIMIT = 5;

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);

  constructor(private prisma: PrismaService) {}

  async getQueueState(userId: string) {
    return (await this.getSnapshot(userId)).staff;
  }

  async getPublicQueueState(userId: string) {
    return (await this.getSnapshot(userId)).panel;
  }

  // Uma transação só: lidas em separado, uma senha poderia aparecer em duas listas ou em nenhuma.
  async getSnapshot(userId: string) {
    const day = queueDay();
    const [waiting, total, calling, finished] = await this.prisma.$transaction(
      [
        this.prisma.ticket.findMany({
          where: { status: 'WAITING', userId, day },
          orderBy: QUEUE_ORDER,
          take: STAFF_NEXT_LIMIT,
        }),
        this.prisma.ticket.count({ where: { status: 'WAITING', userId, day } }),
        this.prisma.ticket.findFirst({
          where: { status: 'CALLING', userId, day },
        }),
        this.lastFinished(userId),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );

    const averageTime = averageMinutes(finished);
    const staff = {
      current: calling?.code ?? null,
      next: waiting.map((ticket, index) => ({
        code: ticket.code,
        position: index + 1,
        estimatedWait: (index + 1) * averageTime,
      })),
      total,
      averageTime,
      estimatedWait: total * averageTime,
    };

    return {
      staff,
      panel: { ...staff, next: staff.next.slice(0, PANEL_NEXT_LIMIT) },
    };
  }

  // A senha já existe: se a conta falhar, quem pediu recebe o número mesmo assim.
  async getWaitEstimate(ticket: Ticket) {
    try {
      const [ahead, finished] = await this.prisma.$transaction([
        this.prisma.ticket.count({
          where: {
            status: 'WAITING',
            userId: ticket.userId,
            day: ticket.day,
            ...aheadOf(ticket),
          },
        }),
        this.lastFinished(ticket.userId),
      ]);
      const position = ahead + 1;
      return { position, estimatedWait: position * averageMinutes(finished) };
    } catch (error) {
      this.logger.error('A posição falhou', (error as Error)?.stack);
      return { position: null, estimatedWait: null };
    }
  }

  async callNext(userId: string) {
    const day = queueDay();
    return this.prisma.$transaction(async (tx) => {
      const nextTicket = await tx.ticket.findFirst({
        where: { status: 'WAITING', userId, day },
        orderBy: QUEUE_ORDER,
      });

      if (!nextTicket) {
        throw new NoTicketsInQueueException();
      }

      // A condição vai na própria gravação: se dois atendentes chamam juntos, só um consegue.
      const { count } = await tx.ticket.updateMany({
        where: { id: nextTicket.id, status: 'WAITING' },
        data: { status: 'CALLING', calledAt: new Date() },
      });

      if (count === 0) {
        throw new TicketAlreadyCalledException();
      }

      await tx.ticket.updateMany({
        where: { status: 'CALLING', userId, day, id: { not: nextTicket.id } },
        data: { status: 'DONE', finishedAt: new Date() },
      });

      return { current: nextTicket.code };
    });
  }

  async finish(userId: string) {
    const day = queueDay();
    const calling = await this.prisma.ticket.findFirst({
      where: { status: 'CALLING', userId, day },
    });

    if (!calling) {
      throw new BadRequestException(
        'Nenhum ticket em atendimento para finalizar',
      );
    }

    await this.prisma.ticket.update({
      where: { id: calling.id },
      data: { status: 'DONE', finishedAt: new Date() },
    });

    return { current: null };
  }

  async getMyPosition(ticketCode: string, userId: string) {
    const day = queueDay();
    const ticket = await this.prisma.ticket.findFirst({
      where: {
        code: ticketCode,
        userId,
        day,
      },
    });

    if (!ticket) {
      throw new TicketNotFoundException();
    }

    if (ticket.status === 'DONE') {
      return { message: 'Seu atendimento foi finalizado' };
    }

    if (ticket.status === 'CALLING') {
      return { message: 'Sua vez! Dirija-se ao balcão' };
    }

    const ahead = await this.prisma.ticket.count({
      where: {
        status: 'WAITING',
        userId,
        day,
        ...aheadOf(ticket),
      },
    });
    const position = ahead + 1;

    const averageTime = averageMinutes(await this.lastFinished(userId));
    const estimatedWait = position * averageTime;

    return {
      code: ticketCode,
      position,
      estimatedWait,
      status: ticket.status,
    };
  }

  private lastFinished(userId: string) {
    return this.prisma.ticket.findMany({
      where: { status: 'DONE', userId, finishedAt: { not: null } },
      orderBy: { finishedAt: 'desc' },
      take: AVERAGE_TIME_SAMPLE,
      select: { calledAt: true, finishedAt: true },
    });
  }
}

function averageMinutes(
  finished: Pick<Ticket, 'calledAt' | 'finishedAt'>[],
): number {
  const minutes = finished
    .filter((t) => t.calledAt && t.finishedAt)
    .map((t) => (t.finishedAt!.getTime() - t.calledAt!.getTime()) / 60000)
    .filter((time) => time <= MAX_SERVICE_MINUTES);

  if (minutes.length === 0) return DEFAULT_AVERAGE_TIME;

  const sum = minutes.reduce((total, time) => total + time, 0);
  return Math.max(Math.round(sum / minutes.length), 1);
}
