import { Logger } from '@nestjs/common';
import {
  WebSocketGateway,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { CORS_ORIGINS, QueueEvents } from '../common/constants/app.constants';
import { hasNullCharacter } from '../common/pipes/null-character.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { CounterPresence } from './counter-presence';
import { Audience, PhoneData, QueuePublisher, room } from './queue.publisher';
import { QueueService } from './queue.service';

// Guardado na conexão de quem escolheu um balcão, para liberar ao sair.
interface Seat {
  userId: string;
  counterId: string;
}

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value !== '' && !hasNullCharacter(value);

/*
 * Só recebe conexões e põe cada uma na sua sala. Nenhuma tela manda comando por aqui:
 * quem muda a fila é o HTTP, e o QueuePublisher avisa.
 */
@WebSocketGateway({
  cors: { origin: CORS_ORIGINS, methods: ['GET', 'POST'] },
})
export class QueueGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(QueueGateway.name);

  constructor(
    private readonly publisher: QueuePublisher,
    private readonly presence: CounterPresence,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
  ) {}

  afterInit(server: Server) {
    this.publisher.attach(server);
  }

  async handleConnection(client: Socket) {
    try {
      if (!(await this.identify(client))) client.disconnect();
    } catch (error) {
      // Desconectada, a tela tenta de novo sozinha.
      this.logger.error('A conexão falhou', (error as Error)?.stack);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    const { seat } = client.data as { seat?: Seat };
    if (seat && this.presence.release(seat.counterId, client)) {
      this.publisher.notify(seat.userId);
    }
  }

  // Falso quando não dá para saber quem é.
  private async identify(client: Socket): Promise<boolean> {
    const { token, userId, ticketToken, counterId, tabId, takeOver } = client
      .handshake.auth as Record<string, unknown>;

    if (token) {
      const account = this.accountOf(token);
      if (!account) return false;
      if (counterId === undefined) {
        this.enter(client, account, 'staff');
        return true;
      }
      if (!isText(counterId) || !isText(tabId)) return false;
      return this.sit(client, account, counterId, tabId, takeOver === true);
    }

    if (ticketToken) {
      const ticket = await this.queue.findByPublicToken(ticketToken);
      if (!ticket) return false;
      (client.data as PhoneData).ticketId = ticket.id;
      this.enter(client, ticket.userId, 'phones');
      return true;
    }

    if (!isText(userId)) return false;
    this.enter(client, userId, 'panel');
    return true;
  }

  private enter(client: Socket, userId: string, audience: Audience) {
    void client.join(room(audience, userId));
    this.publisher.welcome(userId, client, audience);
  }

  private async sit(
    client: Socket,
    userId: string,
    counterId: string,
    tabId: string,
    takeOver: boolean,
  ): Promise<boolean> {
    const counter = await this.prisma.counter.findFirst({
      where: { id: counterId, userId },
      select: { number: true },
    });
    // Caiu durante a consulta: registrar agora deixaria o balcão ocupado por ninguém.
    if (!counter || !client.connected) return false;

    this.enter(client, userId, 'staff');
    const { isOwner, displaced } = this.presence.claim(
      counterId,
      client,
      tabId,
      takeOver,
    );
    const about = { counterId, number: counter.number };
    if (isOwner) {
      (client.data as { seat?: Seat }).seat = { userId, counterId };
      displaced?.emit(QueueEvents.COUNTER_TAKEN, about);
      this.publisher.notify(userId);
    } else {
      client.emit(QueueEvents.COUNTER_BUSY, about);
    }
    return true;
  }

  private accountOf(token: unknown): string | null {
    if (!isText(token)) return null;
    try {
      return this.jwtService.verify<{ sub: string }>(token).sub;
    } catch {
      return null;
    }
  }
}
