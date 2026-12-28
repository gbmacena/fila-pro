import { Injectable, Logger } from '@nestjs/common';
import { Prisma, Ticket } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AVERAGE_TIME_SAMPLE,
  DEFAULT_AVERAGE_TIME,
  MAX_SERVICE_MINUTES,
} from '../common/constants/app.constants';
import { queueDay } from '../common/queue-day';
import { CounterPresence } from './counter-presence';
import { COUNTER_SELECT, CounterView, toCounterView } from './counter-view';
import type {
  PanelStateDto,
  StaffStateDto,
  TicketViewDto,
} from './dto/queue.dto';
import { aheadOf, QUEUE_ORDER } from './queue-order';

const STAFF_NEXT_LIMIT = 20;
const NO_SHOW_LIMIT = 20;
const PANEL_NEXT_LIMIT = 5;

// 16 bytes em base64url.
const PUBLIC_TOKEN = /^[\w-]{22}$/;

// Só leitura. Quem muda a fila é o CountersService e o TicketsService.
@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: CounterPresence,
  ) {}

  // Uma transação só: lidas em separado, uma senha poderia aparecer em duas listas ou em nenhuma.
  async getSnapshot(
    userId: string,
  ): Promise<{ staff: StaffStateDto; panel: PanelStateDto }> {
    const day = queueDay();
    const waitingToday = { status: 'WAITING', userId, day } as const;
    const [rows, waiting, total, finished, noShows] =
      await this.prisma.$transaction(
        [
          this.prisma.counter.findMany({
            where: { userId },
            orderBy: { number: 'asc' },
            select: COUNTER_SELECT,
          }),
          this.prisma.ticket.findMany({
            where: waitingToday,
            orderBy: QUEUE_ORDER,
            take: STAFF_NEXT_LIMIT,
            select: { id: true, code: true, priority: true },
          }),
          this.prisma.ticket.count({ where: waitingToday }),
          this.lastFinished(userId),
          this.prisma.ticket.findMany({
            where: { status: 'NO_SHOW', userId, day },
            orderBy: { calledAt: 'desc' },
            take: NO_SHOW_LIMIT,
            select: { id: true, code: true, priority: true, calledAt: true },
          }),
        ],
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
      );

    const counters = rows.map((row) => toCounterView(row, this.presence));
    const averageTime = averageMinutes(finished);
    const openCounters = counters.filter(({ active }) => active).length;

    return {
      staff: {
        counters,
        next: waiting.map((ticket, index) => ({
          ...ticket,
          position: index + 1,
          estimatedWait: estimateWait(index + 1, openCounters, averageTime),
        })),
        total,
        averageTime,
        noShows,
      },
      // Campo a campo: a tela pública é aberta a qualquer um e não pode receber dado interno.
      panel: {
        calls: callsOf(counters),
        next: waiting.slice(0, PANEL_NEXT_LIMIT).map(({ code }) => ({ code })),
        total,
      },
    };
  }

  // A senha já existe: se a conta falhar, quem pediu recebe o número mesmo assim.
  async getWaitEstimate(ticket: Ticket) {
    const { userId, day } = ticket;
    try {
      const [ahead, openCounters, finished] = await this.prisma.$transaction([
        this.prisma.ticket.count({
          where: { status: 'WAITING', userId, day, ...aheadOf(ticket) },
        }),
        this.prisma.counter.count({ where: { userId, active: true } }),
        this.lastFinished(userId),
      ]);
      const position = ahead + 1;
      return {
        position,
        estimatedWait: estimateWait(
          position,
          openCounters,
          averageMinutes(finished),
        ),
      };
    } catch (error) {
      this.logger.error('A posição falhou', (error as Error)?.stack);
      return { position: null, estimatedWait: null };
    }
  }

  // De quem é a senha deste endereço. Fora do formato, nem vai ao banco.
  async findByPublicToken(publicToken: unknown) {
    if (typeof publicToken !== 'string' || !PUBLIC_TOKEN.test(publicToken)) {
      return null;
    }
    return this.prisma.ticket.findUnique({
      where: { publicToken },
      select: { id: true, userId: true },
    });
  }

  // O que cada celular mostra. Uma leitura da fila serve para todos.
  async getTicketViews(
    userId: string,
    ids: string[],
  ): Promise<Map<string, TicketViewDto>> {
    const day = queueDay();
    const [tickets, waiting, openCounters, finished] =
      await this.prisma.$transaction(
        [
          this.prisma.ticket.findMany({
            where: { userId, id: { in: ids } },
            include: { counter: { select: { number: true } } },
          }),
          this.prisma.ticket.findMany({
            where: { status: 'WAITING', userId, day },
            orderBy: QUEUE_ORDER,
            select: { id: true },
          }),
          this.prisma.counter.count({ where: { userId, active: true } }),
          this.lastFinished(userId),
        ],
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
      );
    const averageTime = averageMinutes(finished);
    const positions = new Map(waiting.map(({ id }, index) => [id, index + 1]));

    // Campo a campo, como na tela pública.
    return new Map(
      tickets.map((ticket) => {
        const status = ticket.day === day ? ticket.status : 'EXPIRED';
        const position = positions.get(ticket.id) ?? null;
        return [
          ticket.id,
          {
            code: ticket.code,
            priority: ticket.priority,
            status,
            position,
            estimatedWait:
              position && estimateWait(position, openCounters, averageTime),
            counter:
              status === 'CALLING' ? (ticket.counter?.number ?? null) : null,
            callCount: ticket.callCount,
          },
        ];
      }),
    );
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

// De hoje, a última chamada primeiro.
function callsOf(counters: CounterView[]): PanelStateDto['calls'] {
  return counters
    .flatMap(({ number, current }) =>
      current && !current.stale ? [{ number, current }] : [],
    )
    .sort(
      (a, b) =>
        Number(b.current.calledAt ?? 0) - Number(a.current.calledAt ?? 0),
    )
    .map(({ number, current }) => ({
      code: current.code,
      counter: number,
      callCount: current.callCount,
    }));
}

// Cada balcão ativo atende uma pessoa por vez, aberto agora ou não.
export function estimateWait(
  position: number,
  openCounters: number,
  averageTime: number,
): number {
  return Math.ceil(position / Math.max(openCounters, 1)) * averageTime;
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
