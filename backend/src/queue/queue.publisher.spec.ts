import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { QueuePublisher } from './queue.publisher';
import { QueueService } from './queue.service';

const ACCOUNT = 'conta-1';

describe('QueuePublisher', () => {
  let getSnapshot: jest.Mock;
  let emit: jest.Mock;
  let publisher: QueuePublisher;

  const flush = () => jest.advanceTimersByTimeAsync(0);
  const newcomer = () => {
    const client = { emit: jest.fn(), disconnect: jest.fn() };
    publisher.welcome(ACCOUNT, client as unknown as Socket, 'panel');
    return client;
  };
  // Cada leitura fica aberta até o teste responder.
  const openReads = () => {
    const reads: ((version: number) => void)[] = [];
    getSnapshot.mockImplementation(
      () =>
        new Promise((resolve) =>
          reads.push((n) => resolve({ staff: { n }, panel: { n } })),
        ),
    );
    return reads;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    getSnapshot = jest.fn().mockResolvedValue({ staff: {}, panel: {} });
    emit = jest.fn();
    publisher = new QueuePublisher({ getSnapshot } as unknown as QueueService);
    publisher.attach({
      to: (room: string) => ({
        emit: (event: string, state: unknown) => emit(room, event, state),
      }),
    } as unknown as Server);
  });

  afterEach(() => jest.useRealTimers());

  it('manda a cada sala só o que é dela', async () => {
    getSnapshot.mockResolvedValue({ staff: { s: 1 }, panel: { p: 1 } });

    publisher.notify(ACCOUNT);
    await flush();

    expect(emit.mock.calls).toEqual([
      ['staff:conta-1', 'queueUpdate', { s: 1 }],
      ['panel:conta-1', 'publicQueueUpdate', { p: 1 }],
    ]);
  });

  it('mudança durante a leitura causa nova leitura, uma de cada vez', async () => {
    const reads = openReads();

    publisher.notify(ACCOUNT);
    publisher.notify(ACCOUNT);
    publisher.notify(ACCOUNT);
    expect(reads).toHaveLength(1);

    reads[0](1);
    await flush();
    expect(reads).toHaveLength(2);

    reads[1](2);
    await flush();
    expect(reads).toHaveLength(2);
    expect(emit).toHaveBeenLastCalledWith('panel:conta-1', expect.anything(), {
      n: 2,
    });
  });

  it('uma conta lenta não segura a outra', () => {
    openReads();
    publisher.notify(ACCOUNT);
    publisher.notify('conta-2');
    expect(getSnapshot).toHaveBeenCalledTimes(2);
  });

  it('quem chega recebe o estado sem avisar os outros', async () => {
    const reads = openReads();
    const first = newcomer();
    const second = newcomer();
    const third = newcomer();

    reads[0](1);
    await flush();
    reads[1](2);
    await flush();

    expect(reads).toHaveLength(2);
    for (const client of [first, second, third]) {
      expect(client.emit).toHaveBeenCalledTimes(1);
    }
    expect(emit).not.toHaveBeenCalled();
  });

  it('falha ao ler não lança e tenta de novo', async () => {
    getSnapshot.mockRejectedValueOnce(new Error('database down'));

    expect(() => publisher.notify(ACCOUNT)).not.toThrow();
    await flush();
    expect(emit).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1000);
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it('desiste depois de 1, 2 e 4 segundos, desconecta quem chegou e volta no próximo aviso', async () => {
    getSnapshot.mockRejectedValue(new Error('database down'));
    const client = newcomer();

    await jest.advanceTimersByTimeAsync(6999);
    expect(client.disconnect).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(getSnapshot).toHaveBeenCalledTimes(4);
    expect(client.disconnect).toHaveBeenCalled();

    getSnapshot.mockResolvedValue({ staff: {}, panel: {} });
    publisher.notify(ACCOUNT);
    await flush();
    expect(emit).toHaveBeenCalledTimes(2);
  });
});
