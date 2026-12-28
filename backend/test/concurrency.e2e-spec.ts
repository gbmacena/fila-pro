import { request as httpRequest } from 'http';
import {
  clearDatabase,
  client,
  CounterBody,
  createAccount,
  startApp,
  TestApp,
} from './helpers';

const COUNTERS = 10;
const COMMON = 170;
const PRIORITY = 30;
const SEED = Number(process.env.SEED ?? 20261227);

// Sorteio repetível: a mesma semente dá as mesmas falhas em cada balcão.
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const codes = (prefix: string, count: number) =>
  Array.from(
    { length: count },
    (_, i) => prefix + String(i + 1).padStart(3, '0'),
  );

interface Reply {
  status: number;
  body: { code?: string; data: CounterBody; counter: CounterBody };
}

describe(`10 balcões e 200 senhas (e2e, semente ${SEED})`, () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(() => clearDatabase(t.prisma));
  afterAll(() => t.app.close());

  it('nenhuma repetida, nenhuma perdida, um atendimento por balcão', async () => {
    const { token, counterIds } = await createAccount(t, COUNTERS);
    const http = client(t.url, token);

    const all = [...codes('A', COMMON), ...codes('P', PRIORITY)];

    // 200 pedidos em lotes de 20 ao mesmo tempo, as preferenciais espalhadas entre as comuns.
    const wanted = Array.from(
      { length: COMMON + PRIORITY },
      (_, i) => i % 6 === 5 && i < PRIORITY * 6,
    );
    const created: string[] = [];
    while (wanted.length > 0) {
      const batch = await Promise.all(
        wanted
          .splice(0, 20)
          .map((priority) => http.post('/tickets', { priority })),
      );
      created.push(...batch.map(({ body }) => body.data.code as string));
    }
    expect([...created].sort()).toEqual(all);

    // Enquanto os balcões chamam, alguém olha o banco o tempo todo.
    let watching = true;
    let looks = 0;
    const doubled: unknown[] = [];
    const watch = (async () => {
      while (watching) {
        doubled.push(
          ...(await t.prisma.$queryRaw<unknown[]>`
            SELECT "counterId" FROM "Ticket" WHERE "status" = 'CALLING'
            GROUP BY "counterId" HAVING count(*) > 1`),
        );
        looks++;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    })();

    // Manda o pedido e derruba a conexão sem esperar a resposta.
    const callAndHangUp = (id: string, version: number) =>
      new Promise<void>((resolve) => {
        const req = httpRequest(`${t.url}/counters/${id}/call-next`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        req.on('error', () => resolve());
        req.on('close', () => resolve());
        req.end(JSON.stringify({ version }), () => req.destroy());
      });

    const failures = { doubleClick: 0, lostReply: 0, hangUp: 0 };

    // O primeiro erro para todos os balcões: sem isto, os outros seguiriam depois do teste.
    let failed = false;

    // Um atendente: chama até a fila acabar e devolve as senhas que viu, na ordem.
    const work = async (id: string, index: number) => {
      const next = random(SEED + index);
      const seen: string[] = [];
      let version = 0;

      const call = (): Promise<Reply> =>
        http.post(`/counters/${id}/call-next`, { version });
      const show = (counter: CounterBody) => {
        version = counter.version;
        const code = counter.current?.code;
        if (code && seen.at(-1) !== code) seen.push(code);
      };
      const read = ({ status, body }: Reply) => {
        if (status === 200) show(body.data);
        else if (body.code === 'COUNTER_CHANGED') show(body.counter);
        else
          expect({ status, body }).toMatchObject({
            body: { code: 'QUEUE_EMPTY' },
          });
        return body.code !== 'QUEUE_EMPTY';
      };

      while (!failed) {
        const luck = next();
        if (luck < 0.2) {
          failures.doubleClick++;
          const replies = await Promise.all([call(), call()]);
          const accepted = replies.filter(({ status }) => status === 200);
          expect(accepted.length).toBeLessThanOrEqual(1);
          // Os dois viram a mesma senha, ou a fila acabou.
          if (!replies.map(read).some(Boolean)) return seen;
        } else if (luck < 0.3) {
          failures.lostReply++;
          const lost = await call();
          if (lost.status !== 200) {
            if (!read(lost)) return seen;
            continue;
          }
          const repeated = await call();
          expect(repeated.status).toBe(409);
          expect(repeated.body.counter).toEqual(lost.body.data);
          read(repeated);
        } else if (luck < 0.4) {
          failures.hangUp++;
          await callAndHangUp(id, version);
          const { body } = await http.get('/counters');
          show((body.data as CounterBody[]).find((item) => item.id === id)!);
        } else if (!read(await call())) {
          return seen;
        }
      }
      return seen;
    };

    const start = performance.now();
    const results = await Promise.allSettled(
      counterIds.map((id, index) =>
        work(id, index).catch((error) => {
          failed = true;
          throw error;
        }),
      ),
    );
    watching = false;
    await watch;
    const broken = results.find((result) => result.status === 'rejected');
    if (broken) throw broken.reason;
    const seen = results.flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : [],
    );
    const elapsed = performance.now() - start;

    for (const { id, version } of (await http.get('/counters')).body
      .data as CounterBody[]) {
      const res = await http.post(`/counters/${id}/finish`, { version });
      expect(res.status).toBe(200);
    }

    // Nenhuma repetida e nenhuma perdida, pelo que cada balcão viu...
    expect(seen.flat().sort()).toEqual(all);

    // ...e pelo que ficou no banco.
    const tickets = await t.prisma.ticket.findMany();
    expect(tickets.map(({ code }) => code).sort()).toEqual(all);
    expect(
      tickets.filter((x) => x.status !== 'DONE' || x.callCount !== 1),
    ).toEqual([]);
    expect(doubled).toEqual([]);
    expect(looks).toBeGreaterThan(5);

    const counters = await t.prisma.counter.findMany({
      include: { tickets: true },
    });
    for (const counter of counters) {
      const mine = seen[counterIds.indexOf(counter.id)];
      expect(counter.tickets.map(({ code }) => code).sort()).toEqual(
        [...mine].sort(),
      );
      // Uma soma por chamada que valeu e uma por finalizar: repetição não conta.
      expect(counter.version).toBe(mine.length + 1);
      // Depois da primeira comum, nenhuma preferencial.
      const firstCommon = mine.findIndex((code) => code.startsWith('A'));
      expect(
        mine.slice(firstCommon).filter((code) => code.startsWith('P')),
      ).toEqual([]);
    }

    process.stdout.write(
      `${COMMON + PRIORITY} senhas em ${Math.round(elapsed)} ms; ` +
        `por balcão: ${seen.map((list) => list.length).join(' ')}; ` +
        `falhas simuladas: ${JSON.stringify(failures)}; consultas: ${looks}\n`,
    );
  });
});
