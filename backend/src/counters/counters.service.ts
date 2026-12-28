import { Injectable } from '@nestjs/common';
import { Prisma, Ticket } from '@prisma/client';
import {
  CounterNotFoundException,
  DatabaseBusyException,
  QueueConflictException,
  TicketNotFoundException,
} from '../common/exceptions/custom.exceptions';
import { queueDay } from '../common/queue-day';
import { PrismaService } from '../prisma/prisma.service';
import { CounterPresence } from '../queue/counter-presence';
import {
  COUNTER_SELECT,
  CounterView,
  toCounterView,
} from '../queue/counter-view';
import { QUEUE_ORDER_SQL } from '../queue/queue-order';
import { QueuePublisher } from '../queue/queue.publisher';

export const MAX_COUNTERS = 20;

/*
 * Dentro de uma transação use só `tx`: pedir outra conexão ali pode travar tudo quando elas acabam.
 * A ordem das travas é sempre balcão, depois senha.
 */
type Tx = Prisma.TransactionClient;

interface CounterKey {
  userId: string;
  counterId: string;
  // A versão que a tela estava vendo quando a pessoa clicou.
  version: number;
}

@Injectable()
export class CountersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publisher: QueuePublisher,
    private readonly presence: CounterPresence,
  ) {}

  async list(userId: string): Promise<CounterView[]> {
    const counters = await this.prisma.counter.findMany({
      where: { userId },
      orderBy: { number: 'asc' },
      select: COUNTER_SELECT,
    });
    return counters.map((row) => toCounterView(row, this.presence));
  }

  async create(userId: string): Promise<CounterView> {
    while (true) {
      const last = await this.prisma.counter.findFirst({
        where: { userId },
        orderBy: { number: 'desc' },
        select: { number: true },
      });
      const number = (last?.number ?? 0) + 1;
      if (number > MAX_COUNTERS) {
        throw new QueueConflictException('COUNTER_LIMIT');
      }

      try {
        const counter = await this.prisma.counter.create({
          data: { userId, number },
          select: COUNTER_SELECT,
        });
        this.publisher.notify(userId);
        return toCounterView(counter, this.presence);
      } catch (error) {
        // Outra tela levou este número: tenta o seguinte.
        if (!hasCode(error, 'P2002')) throw error;
      }
    }
  }

  setActive(key: CounterKey, active: boolean): Promise<CounterView> {
    return this.withCounter(
      key,
      async (tx, current) => {
        if (current && !active)
          throw new QueueConflictException('COUNTER_BUSY');
        await tx.counter.update({
          where: { id: key.counterId },
          data: { active },
        });
      },
      // Só a reativação vale em balcão desativado.
      { allowInactive: active },
    );
  }

  callNext(key: CounterKey): Promise<CounterView> {
    return this.withCounter(key, async (tx, current) => {
      // SKIP LOCKED: quem outro balcão está chamando agora é pulado, sem espera.
      const [next] = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Ticket"
        WHERE "userId" = ${key.userId} AND "day" = ${queueDay()} AND "status" = 'WAITING'
        ORDER BY ${QUEUE_ORDER_SQL}
        LIMIT 1 FOR UPDATE SKIP LOCKED`;
      if (!next) throw new QueueConflictException('QUEUE_EMPTY');

      // Encerra antes de chamar: o banco não aceita duas senhas abertas no balcão.
      if (current) await this.close(tx, current);
      await this.call(tx, next.id, 'WAITING', key.counterId);
    });
  }

  // Chama quem não tinha vindo. Quem ainda espera não entra aqui: seria furar a fila.
  callTicket(key: CounterKey, ticketId: string): Promise<CounterView> {
    return this.withCounter(key, async (tx, current) => {
      // Espera em vez de pular: a pessoa escolheu esta senha, e outro balcão pode ter chegado antes.
      const [ticket] = await tx.$queryRaw<Pick<Ticket, 'status'>[]>`
        SELECT "status" FROM "Ticket"
        WHERE "id" = ${ticketId} AND "userId" = ${key.userId} AND "day" = ${queueDay()}
        FOR UPDATE`;
      if (!ticket) throw new TicketNotFoundException();
      if (ticket.status !== 'NO_SHOW') {
        throw new QueueConflictException('TICKET_NOT_CALLABLE');
      }

      if (current) await this.close(tx, current);
      await this.call(tx, ticketId, 'NO_SHOW', key.counterId);
    });
  }

  // A mesma senha outra vez. O atendimento passa a contar daqui: a pessoa ainda não tinha chegado.
  recall(key: CounterKey): Promise<CounterView> {
    return this.withCounter(key, async (tx, current) => {
      if (!current) throw new QueueConflictException('NO_CURRENT_TICKET');
      // A tela pública não mostra senha de outro dia: chamar de novo não avisaria ninguém.
      if (current.day !== queueDay()) {
        throw new QueueConflictException('TICKET_EXPIRED');
      }
      await this.call(tx, current.id, 'CALLING', key.counterId);
    });
  }

  // Libera o balcão sem chamar ninguém. Sem `finishedAt`, a senha não entra na média.
  noShow(key: CounterKey): Promise<CounterView> {
    return this.withCounter(key, async (tx, current) => {
      if (!current) throw new QueueConflictException('NO_CURRENT_TICKET');
      await tx.ticket.update({
        where: { id: current.id },
        data: { status: 'NO_SHOW' },
      });
    });
  }

  finish(key: CounterKey): Promise<CounterView> {
    return this.withCounter(key, async (tx, current) => {
      if (!current) throw new QueueConflictException('NO_CURRENT_TICKET');
      await this.close(tx, current);
    });
  }

  private async close(tx: Tx, { id }: Ticket) {
    await tx.ticket.update({
      where: { id },
      data: { status: 'DONE', finishedAt: new Date() },
    });
  }

  private async call(
    tx: Tx,
    id: string,
    from: Ticket['status'],
    counterId: string,
  ) {
    // `update` com o status na condição lança erro se a senha tiver saído dele.
    await tx.ticket.update({
      where: { id, status: from },
      data: {
        status: 'CALLING',
        counterId,
        calledAt: new Date(),
        callCount: { increment: 1 },
      },
    });
  }

  /*
   * Começo de toda ação de balcão: soma 1 na versão, se ela ainda for a que a tela viu.
   * Isso trava o balcão (o segundo pedido espera aqui) e recusa clique duplo, pedido repetido
   * e tela velha. Qualquer erro desfaz tudo, inclusive a soma.
   */
  private async withCounter(
    { userId, counterId, version }: CounterKey,
    action: (tx: Tx, current: Ticket | null) => Promise<void>,
    { allowInactive = false } = {},
  ): Promise<CounterView> {
    const view = await this.transaction(async (tx) => {
      const { count } = await tx.counter.updateMany({
        where: {
          id: counterId,
          userId,
          version,
          ...(!allowInactive && { active: true }),
        },
        data: { version: { increment: 1 } },
      });

      if (count === 0) {
        const counter = await this.read(tx, userId, counterId);
        throw new QueueConflictException(
          counter.active || allowInactive
            ? 'COUNTER_CHANGED'
            : 'COUNTER_INACTIVE',
          counter,
        );
      }

      await action(
        tx,
        await tx.ticket.findFirst({ where: { counterId, status: 'CALLING' } }),
      );
      return this.read(tx, userId, counterId);
    });

    this.publisher.notify(userId);
    return view;
  }

  private async read(tx: Tx, userId: string, id: string) {
    const counter = await tx.counter.findFirst({
      where: { id, userId },
      select: COUNTER_SELECT,
    });
    if (!counter) throw new CounterNotFoundException();
    return toCounterView(counter, this.presence);
  }

  private async transaction<T>(run: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(run, {
        maxWait: 5000,
        timeout: 5000,
      });
    } catch (error) {
      // Sem conexão livre ou espera longa demais: nada foi gravado, dá para repetir.
      if (hasCode(error, 'P2024') || hasCode(error, 'P2028')) {
        throw new DatabaseBusyException();
      }
      throw error;
    }
  }
}

const hasCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
