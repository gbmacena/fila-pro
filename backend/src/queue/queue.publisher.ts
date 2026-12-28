import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { QueueEvents } from '../common/constants/app.constants';
import { QueueService } from './queue.service';

export type Audience = 'staff' | 'panel' | 'phones';

export const room = (audience: Audience, userId: string) =>
  `${audience}:${userId}`;

// O gateway guarda na conexão do celular qual é a senha dele.
export interface PhoneData {
  ticketId: string;
}

interface Newcomer {
  client: Socket;
  audience: Audience;
}

interface Account {
  dirty: boolean;
  newcomers: Newcomer[];
}

// Depois da última, continua de 4 em 4 segundos.
const RETRY_DELAYS_MS = [1000, 2000, 4000];

const EVENT: Record<Audience, QueueEvents> = {
  staff: QueueEvents.QUEUE_UPDATE,
  panel: QueueEvents.PUBLIC_QUEUE_UPDATE,
  phones: QueueEvents.TICKET_UPDATE,
};

/*
 * Avisa as telas que a fila mudou: um envio por vez em cada conta.
 * Mudança no meio de uma leitura causa nova leitura, então o último aviso é sempre o mais novo.
 * Tudo fica na memória: vale para um servidor só.
 */
@Injectable()
export class QueuePublisher implements OnModuleDestroy {
  private readonly logger = new Logger(QueuePublisher.name);
  // Só estão aqui as contas com envio em andamento.
  private readonly accounts = new Map<string, Account>();
  private server?: Server;
  private closed = false;

  constructor(private readonly queue: QueueService) {}

  attach(server: Server) {
    this.server = server;
  }

  onModuleDestroy() {
    this.closed = true;
  }

  // A fila desta conta mudou. Não espera nem lança: a ação que mudou a fila já está gravada.
  notify(userId: string): void {
    this.enqueue(userId, (account) => (account.dirty = true));
  }

  // Manda o estado atual só para quem acabou de conectar.
  welcome(userId: string, client: Socket, audience: Audience): void {
    this.enqueue(userId, (account) =>
      account.newcomers.push({ client, audience }),
    );
  }

  private enqueue(userId: string, change: (account: Account) => void) {
    const running = this.accounts.get(userId);
    const account = running ?? { dirty: false, newcomers: [] };
    change(account);
    if (running) return;

    this.accounts.set(userId, account);
    void this.run(userId, account);
  }

  private async run(userId: string, account: Account) {
    let failures = 0;

    while (!this.closed && (account.dirty || account.newcomers.length > 0)) {
      const { dirty, newcomers } = account;
      account.dirty = false;
      account.newcomers = [];

      try {
        await (dirty ? this.sendToAll(userId) : this.sendTo(userId, newcomers));
        failures = 0;
      } catch (error) {
        this.logger.error('O aviso da fila falhou', (error as Error)?.stack);

        // Uma mudança nunca é esquecida: as telas conectadas ficariam velhas sem saber.
        account.dirty ||= dirty;
        if (failures < RETRY_DELAYS_MS.length) {
          account.newcomers.unshift(...newcomers);
        } else {
          // Sem o estado inicial a tela ficaria parada; ao cair, ela tenta de novo.
          for (const { client } of newcomers) client.disconnect();
          if (!account.dirty) {
            failures = 0;
            continue;
          }
        }
        await sleep(RETRY_DELAYS_MS[failures] ?? RETRY_DELAYS_MS.at(-1));
        failures++;
      }
    }

    this.accounts.delete(userId);
  }

  private async sendToAll(userId: string) {
    const state = await this.queue.getSnapshot(userId);
    for (const audience of ['staff', 'panel'] as const) {
      this.server
        ?.to(room(audience, userId))
        .emit(EVENT[audience], state[audience]);
    }
    const phones = await this.server?.in(room('phones', userId)).fetchSockets();
    await this.sendToPhones(userId, phones ?? []);
  }

  private async sendTo(userId: string, newcomers: Newcomer[]) {
    const phones = newcomers.filter(({ audience }) => audience === 'phones');
    if (phones.length < newcomers.length) {
      const state = await this.queue.getSnapshot(userId);
      for (const { client, audience } of newcomers) {
        if (audience !== 'phones') {
          client.emit(EVENT[audience], state[audience]);
        }
      }
    }
    await this.sendToPhones(
      userId,
      phones.map(({ client }) => client),
    );
  }

  // Cada celular recebe só a senha dele. Sem celular conectado, nada é lido.
  private async sendToPhones(
    userId: string,
    phones: Pick<Socket, 'data' | 'emit'>[],
  ) {
    if (phones.length === 0) return;
    const ticketOf = ({ data }: (typeof phones)[number]) =>
      (data as PhoneData).ticketId;
    const views = await this.queue.getTicketViews(userId, phones.map(ticketOf));
    for (const phone of phones) {
      phone.emit(EVENT.phones, views.get(ticketOf(phone)));
    }
  }
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms).unref());
