import {
  WebSocketGateway,
  OnGatewayConnection,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { CORS_ORIGINS } from '../common/constants/app.constants';
import { Audience, QueuePublisher, room } from './queue.publisher';

/*
 * Só recebe conexões e põe cada uma na sua sala. Nenhuma tela manda comando por aqui:
 * quem muda a fila é o HTTP, e o QueuePublisher avisa.
 */
@WebSocketGateway({
  cors: { origin: CORS_ORIGINS, methods: ['GET', 'POST'] },
})
export class QueueGateway implements OnGatewayInit, OnGatewayConnection {
  constructor(
    private readonly publisher: QueuePublisher,
    private readonly jwtService: JwtService,
  ) {}

  afterInit(server: Server) {
    this.publisher.attach(server);
  }

  handleConnection(client: Socket) {
    const { token, userId } = client.handshake.auth as Record<string, unknown>;

    if (token) {
      const account = this.accountOf(token);
      if (account) this.enter(client, account, 'staff');
      else client.disconnect();
    } else if (typeof userId === 'string' && userId) {
      this.enter(client, userId, 'panel');
    } else {
      client.disconnect();
    }
  }

  private enter(client: Socket, userId: string, audience: Audience) {
    void client.join(room(audience, userId));
    this.publisher.welcome(userId, client, audience);
  }

  private accountOf(token: unknown): string | null {
    if (typeof token !== 'string') return null;
    try {
      return this.jwtService.verify<{ sub: string }>(token).sub;
    } catch {
      return null;
    }
  }
}
