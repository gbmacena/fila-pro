import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { QueueEvents } from '../common/constants/app.constants';
import { QueueService } from './queue.service';

export type Audience = 'staff' | 'panel';

export const room = (audience: Audience, userId: string) =>
  `${audience}:${userId}`;

interface Newcomer {
  client: Socket;
  audience: Audience;
}

interface Account {
  dirty: boolean;
  newcomers: Newcomer[];
}

const RETRY_DELAYS_MS = [1000, 2000, 4000];

const EVENT: Record<Audience, QueueEvents> = {
  staff: QueueEvents.QUEUE_UPDATE,
  panel: QueueEvents.PUBLIC_QUEUE_UPDATE,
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
        const state = await this.queue.getSnapshot(userId);
        failures = 0;
        if (dirty) {
          for (const audience of ['staff', 'panel'] as const) {
            this.server
              ?.to(room(audience, userId))
              .emit(EVENT[audience], state[audience]);
          }
        } else {
          for (const { client, audience } of newcomers) {
            client.emit(EVENT[audience], state[audience]);
          }
        }
      } catch (error) {
        this.logger.error('O aviso da fila falhou', (error as Error)?.stack);

        if (failures < RETRY_DELAYS_MS.length) {
          account.dirty ||= dirty;
          account.newcomers.unshift(...newcomers);
          await sleep(RETRY_DELAYS_MS[failures++]);
        } else {
          // Sem o estado inicial a tela ficaria parada; ao cair, ela tenta de novo.
          failures = 0;
          for (const { client } of newcomers) client.disconnect();
        }
      }
    }

    this.accounts.delete(userId);
  }
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms).unref());
