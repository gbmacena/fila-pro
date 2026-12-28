import { Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { QueueGateway } from './queue.gateway';
import { QueuePublisher } from './queue.publisher';

describe('QueueGateway', () => {
  const welcome = jest.fn();
  const jwt = new JwtService({ secret: 'segredo' });
  const gateway = new QueueGateway(
    { welcome } as unknown as QueuePublisher,
    jwt,
  );
  const connect = (auth: Record<string, unknown>) => {
    const client = {
      handshake: { auth },
      join: jest.fn(),
      disconnect: jest.fn(),
    };
    gateway.handleConnection(client as unknown as Socket);
    return client;
  };

  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['userId que não é texto', { userId: { not: '' } }],
    ['token inválido', { token: 'abc' }],
    ['token que não é texto', { token: { not: '' } }],
    ['nada', {}],
  ])('desconecta: %s', (_, auth) => {
    const client = connect(auth);

    expect(client.disconnect).toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(welcome).not.toHaveBeenCalled();
  });

  it('separa o painel da tela pública', () => {
    const desk = connect({ token: jwt.sign({ sub: 'conta-1' }) });
    expect(desk.join).toHaveBeenCalledWith('staff:conta-1');
    expect(welcome).toHaveBeenLastCalledWith('conta-1', desk, 'staff');

    const tv = connect({ userId: 'conta-1' });
    expect(tv.join).toHaveBeenCalledWith('panel:conta-1');
    expect(welcome).toHaveBeenLastCalledWith('conta-1', tv, 'panel');
  });
});
