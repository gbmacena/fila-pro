import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IQueueService } from '../common/interfaces/services.interface';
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

@Injectable()
export class QueueService implements IQueueService {
  constructor(private prisma: PrismaService) {}

  async getQueueState(userId: string) {
    return this.getQueueStateInternal(userId, 20);
  }

  async getPublicQueueState(userId: string) {
    return this.getQueueStateInternal(userId, 5);
  }

  private async getQueueStateInternal(userId: string, nextLimit: number) {
    const day = queueDay();
    const [waiting, total, calling, averageTime] = await Promise.all([
      this.prisma.ticket.findMany({
        where: { status: 'WAITING', userId, day },
        orderBy: { createdAt: 'asc' },
        take: nextLimit,
      }),
      this.prisma.ticket.count({ where: { status: 'WAITING', userId, day } }),
      this.prisma.ticket.findFirst({
        where: { status: 'CALLING', userId, day },
      }),
      this.getAverageTime(userId),
    ]);

    const current = calling?.code || null;
    const next = waiting.map((t, index) => ({
      code: t.code,
      position: index + 1,
      estimatedWait: (index + 1) * averageTime,
    }));
    const estimatedWait = total * averageTime;

    return {
      current,
      next,
      total,
      averageTime,
      estimatedWait,
    };
  }

  async callNext(userId: string) {
    const day = queueDay();
    await this.prisma.$transaction(async (tx) => {
      const nextTicket = await tx.ticket.findFirst({
        where: { status: 'WAITING', userId, day },
        orderBy: { createdAt: 'asc' },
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
    });

    return this.getQueueState(userId);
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

    return this.getQueueState(userId);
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
        createdAt: { lt: ticket.createdAt },
      },
    });
    const position = ahead + 1;

    const averageTime = await this.getAverageTime(userId);
    const estimatedWait = position * averageTime;

    return {
      code: ticketCode,
      position,
      estimatedWait,
      status: ticket.status,
    };
  }

  private async getAverageTime(userId: string): Promise<number> {
    const lastDone = await this.prisma.ticket.findMany({
      where: { status: 'DONE', userId, finishedAt: { not: null } },
      orderBy: { finishedAt: 'desc' },
      take: AVERAGE_TIME_SAMPLE,
      select: { calledAt: true, finishedAt: true },
    });

    const minutes = lastDone
      .filter((t) => t.calledAt && t.finishedAt)
      .map((t) => (t.finishedAt!.getTime() - t.calledAt!.getTime()) / 60000)
      .filter((time) => time <= MAX_SERVICE_MINUTES);

    if (minutes.length === 0) return DEFAULT_AVERAGE_TIME;

    const sum = minutes.reduce((total, time) => total + time, 0);
    return Math.max(Math.round(sum / minutes.length), 1);
  }
}
