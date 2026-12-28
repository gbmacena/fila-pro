-- CreateTable
CREATE TABLE "Counter" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Counter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Counter_userId_number_key" ON "Counter"("userId", "number");

-- AddForeignKey
ALTER TABLE "Counter" ADD CONSTRAINT "Counter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Toda conta que já existe ganha o balcão 1.
INSERT INTO "Counter" ("id", "userId", "number")
SELECT gen_random_uuid()::text, "id", 1 FROM "User";

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN "callCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Ticket" ADD COLUMN "counterId" TEXT;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "Counter"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

UPDATE "Ticket" SET "callCount" = 1 WHERE "status" <> 'WAITING';

-- A senha em atendimento hoje continua, agora no balcão 1. Se houver mais de uma, fica a última chamada.
UPDATE "Ticket" t
SET "counterId" = c."id"
FROM (
    SELECT DISTINCT ON ("userId") "id", "userId"
    FROM "Ticket"
    WHERE "status" = 'CALLING'
      AND "day" = to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')
    ORDER BY "userId", "calledAt" DESC NULLS LAST, "number" DESC
) open_today
JOIN "Counter" c ON c."userId" = open_today."userId" AND c."number" = 1
WHERE t."id" = open_today."id";

-- As outras ficaram abertas por esquecimento. Encerra sem inventar a hora do fim.
UPDATE "Ticket" SET "status" = 'DONE' WHERE "status" = 'CALLING' AND "counterId" IS NULL;

-- O banco tem a última palavra: uma senha em atendimento por balcão, e nenhuma sem balcão.
CREATE UNIQUE INDEX "Ticket_one_calling_per_counter"
  ON "Ticket"("counterId") WHERE "status" = 'CALLING';

ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_calling_has_counter"
  CHECK ("status" <> 'CALLING' OR "counterId" IS NOT NULL);
