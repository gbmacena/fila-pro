import { PrismaClient } from '@prisma/client';
import { execFileSync } from 'child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { queueDay } from '../src/common/queue-day';

// Última migração antes dos balcões: o estado do banco de quem já usava o FilaPro.
const LAST_OLD = '20261227200000_ticket_day';
const SCHEMA = 'migracao_teste';
const source = join(__dirname, '../prisma');

describe('Migração de um banco em uso (e2e)', () => {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set('schema', SCHEMA);
  const prisma = new PrismaClient({ datasourceUrl: url.href });
  const folder = mkdtempSync(join(tmpdir(), 'filapro-migracao-'));

  const dropSchema = () =>
    prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);

  const migrate = (include: (name: string) => boolean) => {
    for (const name of ['schema.prisma', 'migrations/migration_lock.toml']) {
      cpSync(join(source, name), join(folder, name));
    }
    for (const name of readdirSync(join(source, 'migrations'))) {
      if (!/^\d/.test(name) || !include(name)) continue;
      const path = join('migrations', name);
      cpSync(join(source, path), join(folder, path), { recursive: true });
    }
    execFileSync(
      join(__dirname, '../node_modules/.bin/prisma'),
      ['migrate', 'deploy', '--schema', join(folder, 'schema.prisma')],
      { env: { ...process.env, DATABASE_URL: url.href }, stdio: 'pipe' },
    );
  };

  beforeAll(dropSchema);
  afterAll(async () => {
    await dropSchema();
    await prisma.$disconnect();
    rmSync(folder, { recursive: true });
  });

  it('preserva contas e senhas, e dá o balcão 1 a cada conta', async () => {
    migrate((name) => name <= LAST_OLD);

    const today = queueDay();
    const at = (time: string) => `${today} ${time}`;
    await prisma.$executeRaw`
      INSERT INTO "User" ("id", "username", "password", "email")
      SELECT u, u, 'x', u || '@exemplo.com.br'
      FROM unnest(ARRAY['vazia', 'normal', 'dupla', 'esquecida']) u`;

    const old: [string, string, string, string, string, string?][] = [
      // conta, senha, dia, situação, chamada, fim
      ['normal', 'A001', today, 'DONE', at('09:00'), at('09:10')],
      ['normal', 'A002', today, 'CALLING', at('09:10')],
      ['normal', 'A1000', today, 'WAITING', ''],
      ['normal', 'A003', today, 'WAITING', ''],
      ['dupla', 'A001', today, 'CALLING', at('09:00')],
      ['dupla', 'A002', today, 'CALLING', at('09:05')],
      ['esquecida', 'A001', '2026-01-10', 'CALLING', '2026-01-10 12:00'],
      ['esquecida', 'A002', '2026-01-10', 'WAITING', ''],
    ];
    for (const [userId, code, day, status, called, finished] of old) {
      await prisma.$executeRaw`
        INSERT INTO "Ticket" ("id", "userId", "code", "day", "status", "calledAt", "finishedAt")
        VALUES (${`${userId}-${code}-${day}`}, ${userId}, ${code}, ${day}, ${status}::"Status",
                ${called || null}::timestamp, ${finished ?? null}::timestamp)`;
    }

    migrate(() => true);

    const counters = await prisma.counter.findMany({
      orderBy: { userId: 'asc' },
    });
    expect(
      counters.map(({ userId, number, active, version }) => [
        userId,
        number,
        active,
        version,
      ]),
    ).toEqual(
      ['dupla', 'esquecida', 'normal', 'vazia'].map((id) => [id, 1, true, 0]),
    );

    const tickets = await prisma.ticket.findMany({
      orderBy: [{ userId: 'asc' }, { number: 'asc' }],
      include: { counter: true },
    });
    expect(
      tickets.map((ticket) => [
        `${ticket.userId} ${ticket.code}`,
        ticket.number,
        ticket.status,
        ticket.counter && `${ticket.counter.userId} ${ticket.counter.number}`,
        ticket.callCount,
        ticket.finishedAt !== null,
      ]),
    ).toEqual([
      ['dupla A001', 1, 'DONE', null, 1, false],
      ['dupla A002', 2, 'CALLING', 'dupla 1', 1, false],
      ['esquecida A001', 1, 'DONE', null, 1, false],
      ['esquecida A002', 2, 'WAITING', null, 0, false],
      ['normal A001', 1, 'DONE', null, 1, true],
      ['normal A002', 2, 'CALLING', 'normal 1', 1, false],
      ['normal A003', 3, 'WAITING', null, 0, false],
      ['normal A1000', 1000, 'WAITING', null, 0, false],
    ]);
    expect(tickets.every(({ priority }) => !priority)).toBe(true);
  });
});
