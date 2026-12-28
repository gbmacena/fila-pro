import { ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle, ThrottlerModuleOptions } from '@nestjs/throttler';
import type { Request } from 'express';

const MINUTE = 60_000;
const byIp = (req: Request) => req.ip ?? '';

/*
 * Limites por minuto, em cada rota. Dez balcões no mesmo Wi-Fi têm o mesmo IP, então quem está
 * na conta é contado por conta. O token é conferido, não só lido: senão, bastaria forjar o id
 * de outra conta para bloqueá-la.
 */
export const limitsFor = (jwt: JwtService): ThrottlerModuleOptions => {
  const accountOf = (req: Request) => {
    const [type, token] = req.get('authorization')?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) return null;
    try {
      return jwt.verify<{ sub: string }>(token).sub;
    } catch {
      return null;
    }
  };

  return [
    {
      ttl: MINUTE,
      limit: (context: ExecutionContext) =>
        accountOf(context.switchToHttp().getRequest()) ? 600 : 100,
      getTracker: (req) => {
        const account = accountOf(req as Request);
        return account ? `account:${account}` : byIp(req as Request);
      },
    },
  ];
};

// Rota aberta: conta por IP mesmo com token. No login, várias contas não somam tentativas.
export const LimitByIp = (limit: number) =>
  Throttle({
    default: {
      limit,
      ttl: MINUTE,
      getTracker: (req) => byIp(req as Request),
    },
  });
