import { Logger } from '@nestjs/common';
import { io } from 'socket.io-client';
import {
  clearDatabase,
  client,
  createAccount,
  startApp,
  TestApp,
} from './helpers';

describe('Caractere nulo, que o banco não aceita (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(() => clearDatabase(t.prisma));
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  it.each([
    ['get', '/queue/public-state/a%00b', undefined, 404],
    ['post', '/counters/a%00b/call-next', { version: 0 }, 404],
    ['post', '/counters/ID/call-ticket', { version: 0, ticketId: 'a\0b' }, 400],
    ['post', '/auth/login', { username: 'a\0b', password: 'senha123' }, 400],
    [
      'post',
      '/auth/register',
      { username: 'a\0b', email: 'a@exemplo.com.br', password: 'senha123' },
      400,
    ],
  ] as const)('%s %s', async (method, path, body, status) => {
    const { token, counterIds } = await createAccount(t);
    const res = await client(t.url, token)[method](
      path.replace('ID', counterIds[0]),
      body,
    );
    expect(res.status).toBe(status);
  });

  it('no WebSocket, desconecta sem ir ao banco', async () => {
    const error = jest.spyOn(Logger.prototype, 'error');
    const socket = io(t.url, { auth: { userId: 'a\0b' }, forceNew: true });
    const reason = await new Promise((resolve) =>
      socket.on('disconnect', resolve),
    );
    expect(reason).toBe('io server disconnect');
    expect(error).not.toHaveBeenCalled();
  });
});
