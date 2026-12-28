import { Injectable } from '@nestjs/common';
import { Socket } from 'socket.io';

interface Owner {
  client: Socket;
  tabId: string;
}

/*
 * Qual tela está em cada balcão. É só aviso para as pessoas: quem impede a chamada dupla é a
 * versão do balcão. Fica na memória, então vale para um servidor só e se refaz nas reconexões.
 */
@Injectable()
export class CounterPresence {
  private readonly owners = new Map<string, Owner>();

  // Sem `await` aqui dentro: conferir e registrar é um passo só, e duas telas não passam juntas.
  claim(
    counterId: string,
    client: Socket,
    tabId: string,
    takeOver: boolean,
  ): { isOwner: boolean; displaced?: Socket } {
    const owner = this.owners.get(counterId);
    // A mesma aba voltou: página recarregada ou internet que caiu.
    const isFree = !owner || owner.tabId === tabId;
    if (!isFree && !takeOver) return { isOwner: false };

    this.owners.set(counterId, { client, tabId });
    return { isOwner: true, displaced: isFree ? undefined : owner.client };
  }

  // A tela antiga pode cair depois que a nova entrou: só libera quem ainda é o dono.
  release(counterId: string, client: Socket): boolean {
    if (this.owners.get(counterId)?.client !== client) return false;
    return this.owners.delete(counterId);
  }

  isInUse(counterId: string): boolean {
    return this.owners.has(counterId);
  }
}
