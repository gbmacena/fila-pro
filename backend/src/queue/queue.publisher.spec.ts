import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { Audience, QueuePublisher } from './queue.publisher';
import { QueueService } from './queue.service';

const ACCOUNT = 'conta-1';

describe('QueuePublisher', () => {
  let getSnapshot: jest.Mock;
  let emit: jest.Mock;
  let publisher: QueuePublisher;
  let getTicketViews: jest.Mock;
  let phones: { data: { ticketId: string }; emit: jest.Mock }[];

  const flush = () => jest.advanceTimersByTimeAsync(0);
  const newcomer = (audience: Audience = 'panel', data = {}) => {
    const client = { data, emit: jest.fn(), disconnect: jest.fn() };
    publisher.welcome(ACCOUNT, client as unknown as Socket, audience);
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
    phones = [];
    // A leitura devolve só as senhas pedidas.
    getTicketViews = jest.fn((_, ids: string[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, { code: id }]))),
    );
    publisher = new QueuePublisher({
      getSnapshot,
      getTicketViews,
    } as unknown as QueueService);
    publisher.attach({
      to: (room: string) => ({
        emit: (event: string, state: unknown) => emit(room, event, state),
      }),
      in: () => ({ fetchSockets: () => Promise.resolve(phones) }),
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

  it('cada celular recebe só a senha dele, numa leitura só', async () => {
    const phone = (ticketId: string) => ({
      data: { ticketId },
      emit: jest.fn(),
    });
    phones = [phone('A001'), phone('A002')];

    publisher.notify(ACCOUNT);
    await flush();

    expect(getTicketViews).toHaveBeenCalledTimes(1);
    expect(phones.map(({ emit }) => emit.mock.calls)).toEqual([
      [['ticketUpdate', { code: 'A001' }]],
      [['ticketUpdate', { code: 'A002' }]],
    ]);
  });

  it('sem celular conectado, não lê as senhas', async () => {
    publisher.notify(ACCOUNT);
    await flush();
    expect(getTicketViews).not.toHaveBeenCalled();
  });

  it('celular que chega recebe a senha, sem ler o estado do painel', async () => {
    const client = newcomer('phones', { ticketId: 'A003' });
    await flush();
    expect(client.emit.mock.calls).toEqual([
      ['ticketUpdate', { code: 'A003' }],
    ]);
    expect(getSnapshot).not.toHaveBeenCalled();
  });

  it('falha ao ler não lança e tenta de novo', async () => {
    getSnapshot.mockRejectedValueOnce(new Error('database down'));

    expect(() => publisher.notify(ACCOUNT)).not.toThrow();
    await flush();
    expect(emit).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1000);
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it('banco fora por muito tempo: o aviso chega sozinho quando ele volta', async () => {
    getSnapshot.mockRejectedValue(new Error('database down'));
    publisher.notify(ACCOUNT);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(emit).not.toHaveBeenCalled();

    getSnapshot.mockResolvedValue({ staff: {}, panel: {} });
    await jest.advanceTimersByTimeAsync(4000);
    expect(emit).toHaveBeenCalledTimes(2);

    // Entregue, para de ler.
    const reads = getSnapshot.mock.calls.length;
    await jest.advanceTimersByTimeAsync(60_000);
    expect(getSnapshot).toHaveBeenCalledTimes(reads);
  });

  it('quem chega com o banco fora é desconectado depois de 1, 2 e 4 segundos, e o próximo aviso sai', async () => {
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
