import { Socket } from 'socket.io';
import { CounterPresence } from './counter-presence';

const screen = (id: string) => ({ id }) as Socket;

describe('CounterPresence', () => {
  const first = screen('1');
  const second = screen('2');
  let presence: CounterPresence;

  beforeEach(() => {
    presence = new CounterPresence();
    presence.claim('balcao', first, 'aba-1', false);
  });

  it('balcão aberto em outra aba está ocupado', () => {
    expect(presence.claim('balcao', second, 'aba-2', false).isOwner).toBe(
      false,
    );
    expect(presence.release('balcao', second)).toBe(false);
    expect(presence.isInUse('balcao')).toBe(true);
  });

  it('assumir tira a tela antiga', () => {
    expect(presence.claim('balcao', second, 'aba-2', true)).toEqual({
      isOwner: true,
      displaced: first,
    });
  });

  it('a mesma aba recarregada volta sem aviso', () => {
    expect(presence.claim('balcao', second, 'aba-1', false)).toEqual({
      isOwner: true,
      displaced: undefined,
    });
  });

  it('a queda atrasada da tela antiga não libera o balcão', () => {
    presence.claim('balcao', second, 'aba-1', false);
    expect(presence.release('balcao', first)).toBe(false);
    expect(presence.isInUse('balcao')).toBe(true);

    expect(presence.release('balcao', second)).toBe(true);
    expect(presence.isInUse('balcao')).toBe(false);
  });
});
