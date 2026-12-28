import { HttpException, HttpStatus } from '@nestjs/common';
import type { CounterView } from '../../queue/counter-view';

export class UserAlreadyExistsException extends HttpException {
  constructor() {
    super('Username or email already exists', HttpStatus.CONFLICT);
  }
}

export class InvalidCredentialsException extends HttpException {
  constructor() {
    super('Credenciais inválidas', HttpStatus.UNAUTHORIZED);
  }
}

export class UserNotAuthenticatedException extends HttpException {
  constructor() {
    super('User not authenticated', HttpStatus.UNAUTHORIZED);
  }
}

export const CONFLICT_MESSAGES = {
  COUNTER_CHANGED: 'Este balcão já mudou. Confira a senha atual.',
  COUNTER_INACTIVE: 'Este balcão está desativado.',
  COUNTER_BUSY: 'Finalize a senha aberta antes de desativar o balcão.',
  COUNTER_LIMIT: 'O limite é de 20 balcões.',
  QUEUE_EMPTY: 'Não há ninguém na fila para chamar.',
  NO_CURRENT_TICKET: 'Nenhuma senha em atendimento neste balcão.',
  TICKET_EXPIRED: 'Esta senha é de outro dia. Finalize o atendimento.',
  TICKET_NOT_CALLABLE: 'Esta senha não está mais em Não vieram.',
} as const;

export type ConflictCode = keyof typeof CONFLICT_MESSAGES;

// O pedido é válido, mas o estado da fila não permite. A tela decide pelo `code`, nunca pelo texto.
export class QueueConflictException extends HttpException {
  constructor(
    readonly code: ConflictCode,
    counter?: CounterView,
  ) {
    super(
      {
        statusCode: HttpStatus.CONFLICT,
        code,
        message: CONFLICT_MESSAGES[code],
        counter,
      },
      HttpStatus.CONFLICT,
    );
  }
}

// Também para balcão de outra conta: 403 confirmaria que o id existe.
export class CounterNotFoundException extends HttpException {
  constructor() {
    super('Balcão não encontrado.', HttpStatus.NOT_FOUND);
  }
}

export class TicketNotFoundException extends HttpException {
  constructor() {
    super('Senha não encontrada.', HttpStatus.NOT_FOUND);
  }
}

export class DatabaseBusyException extends HttpException {
  constructor() {
    super(
      {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        code: 'DATABASE_BUSY',
        message: 'O servidor está ocupado. Tente de novo.',
      },
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}
