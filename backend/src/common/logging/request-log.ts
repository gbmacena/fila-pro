import { ConsoleLogger, Logger } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';

const REQUEST_ID = /^[\w-]{1,64}$/;

// O número do pedido em andamento: todo registro feito durante ele o carrega.
const currentRequest = new AsyncLocalStorage<string>();
const logger = new Logger('HTTP');

/*
 * Uma linha por pedido. Só o padrão da rota (`/public/tickets/:token`), nunca o endereço:
 * ele contém o segredo da senha. Nada de corpo, usuário ou e-mail.
 */
export function requestLog(req: Request, res: Response, next: NextFunction) {
  const received = req.get('x-request-id');
  const id = received && REQUEST_ID.test(received) ? received : randomUUID();
  res.setHeader('X-Request-Id', id);

  const start = performance.now();
  res.on('close', () => {
    const route =
      (req.route as { path?: string } | undefined)?.path ?? '(sem rota)';
    // A hospedagem confere a saúde a cada poucos segundos: só interessa quando falha.
    if (route === '/health' && res.statusCode === 200) return;
    // Fechada sem terminar: quem pediu foi embora antes da resposta.
    const status = res.writableFinished ? res.statusCode : 'interrompido';
    const ms = Math.round(performance.now() - start);
    currentRequest.run(id, () =>
      logger.log(`${req.method} ${route} ${status} ${ms}ms`),
    );
  });

  currentRequest.run(id, next);
}

// Só no console: arquivo some a cada publicação. Em produção, uma linha de JSON por registro.
export class AppLogger extends ConsoleLogger {
  constructor() {
    super({ json: process.env.NODE_ENV === 'production' });
  }

  protected getJsonLogObject(
    ...args: Parameters<ConsoleLogger['getJsonLogObject']>
  ) {
    const requestId = currentRequest.getStore();
    return {
      ...super.getJsonLogObject(...args),
      ...(requestId && { requestId }),
    };
  }

  protected formatContext(context: string) {
    const requestId = currentRequest.getStore();
    return super.formatContext(
      [context, requestId?.slice(0, 8)].filter(Boolean).join(' '),
    );
  }
}
