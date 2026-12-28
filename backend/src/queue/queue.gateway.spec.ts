import { Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { CounterPresence } from './counter-presence';
import { QueueGateway } from './queue.gateway';
import { QueuePublisher } from './queue.publisher';
import { QueueService } from './queue.service';

describe('QueueGateway', () => {
  const welcome = jest.fn();
  const notify = jest.fn();
  const findFirst = jest.fn();
  const findByPublicToken = jest.fn();
  const jwt = new JwtService({ secret: 'segredo' });
  const gateway = new QueueGateway(
    { welcome, notify } as unknown as QueuePublisher,
    new CounterPresence(),
    jwt,
    { counter: { findFirst } } as unknown as PrismaService,
    { findByPublicToken } as unknown as QueueService,
  );

  const connect = async (auth: Record<string, unknown>, connected = true) => {
    const client = {
      handshake: { auth },
      connected,
      data: {},
      emit: jest.fn(),
      join: jest.fn(),
      disconnect: jest.fn(),
    };
    await gateway.handleConnection(client as unknown as Socket);
    return client;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    findFirst.mockResolvedValue({ number: 1 });
  });

  it.each([
    ['userId que não é texto', { userId: { not: '' } }],
    ['token inválido', { token: 'abc' }],
    ['token que não é texto', { token: { not: '' } }],
    ['balcão sem a aba', { token: jwt.sign({ sub: 'c' }), counterId: 'b' }],
    ['celular com token que não existe', { ticketToken: 'x' }],
    ['nada', {}],
  ])('desconecta: %s', async (_, auth) => {
    const client = await connect(auth);

    expect(client.disconnect).toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(welcome).not.toHaveBeenCalled();
  });

  it('separa o painel da tela pública', async () => {
    const desk = await connect({ token: jwt.sign({ sub: 'conta-1' }) });
    expect(desk.join).toHaveBeenCalledWith('staff:conta-1');
    expect(welcome).toHaveBeenLastCalledWith('conta-1', desk, 'staff');

    const tv = await connect({ userId: 'conta-1' });
    expect(tv.join).toHaveBeenCalledWith('panel:conta-1');
    expect(welcome).toHaveBeenLastCalledWith('conta-1', tv, 'panel');
  });

  it('o celular entra na sala da conta dona da senha', async () => {
    findByPublicToken.mockResolvedValueOnce({ id: 'senha', userId: 'conta-1' });
    const phone = await connect({ ticketToken: 'x', userId: 'conta-2' });
    expect(phone.join.mock.calls).toEqual([['phones:conta-1']]);
    expect(phone.data).toEqual({ ticketId: 'senha' });
    expect(welcome).toHaveBeenLastCalledWith('conta-1', phone, 'phones');
  });

  it('quem cai durante a consulta não ocupa o balcão', async () => {
    const auth = { token: jwt.sign({ sub: 'c' }), counterId: 'b', tabId: 'x' };

    await connect(auth, false);
    const next = await connect({ ...auth, tabId: 'y' });

    expect(next.emit).not.toHaveBeenCalledWith(
      'counterBusy',
      expect.anything(),
    );
  });
});
