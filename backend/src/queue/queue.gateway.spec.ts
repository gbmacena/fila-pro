import { Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { QueueGateway } from './queue.gateway';
import { QueueService } from './queue.service';

describe('QueueGateway', () => {
  const getPublicQueueState = jest.fn();
  const gateway = new QueueGateway(
    { getPublicQueueState } as unknown as QueueService,
    {} as JwtService,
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

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('should refuse a userId that is not text', () => {
    const client = connect({ userId: { not: '' } });

    expect(client.disconnect).toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(getPublicQueueState).not.toHaveBeenCalled();
  });

  it('should disconnect the client when the queue cannot be read', async () => {
    getPublicQueueState.mockRejectedValue(new Error('database down'));

    const client = connect({ userId: 'user-123' });
    await new Promise((resolve) => setImmediate(resolve));

    expect(client.disconnect).toHaveBeenCalled();
  });
});
