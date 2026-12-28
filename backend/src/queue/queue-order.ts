import { Prisma, Ticket } from '@prisma/client';

/*
 * A ordem da fila mora só aqui: preferencial antes; entre iguais, o número da senha.
 * O número segue a chegada e não empata, ao contrário da hora em que a senha foi criada.
 */
export const QUEUE_ORDER = [
  { priority: 'desc' },
  { number: 'asc' },
] satisfies Prisma.TicketOrderByWithRelationInput[];

// Quem será chamado antes desta senha.
export const aheadOf = ({
  priority,
  number,
}: Pick<Ticket, 'priority' | 'number'>) =>
  (priority
    ? { priority: true, number: { lt: number } }
    : {
        OR: [{ priority: true }, { priority: false, number: { lt: number } }],
      }) satisfies Prisma.TicketWhereInput;

// A mesma ordem, para a consulta que trava a próxima senha.
export const QUEUE_ORDER_SQL = Prisma.sql`"priority" DESC, "number" ASC`;
