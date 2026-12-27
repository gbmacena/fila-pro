-- Dia da senha no horário de Brasília: a numeração recomeça a cada dia.
ALTER TABLE "Ticket" ADD COLUMN "day" TEXT;

-- As senhas antigas recebem o dia em que foram criadas ("createdAt" está em UTC).
UPDATE "Ticket"
SET "day" = to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD');

ALTER TABLE "Ticket" ALTER COLUMN "day" SET NOT NULL;

-- DropIndex
DROP INDEX "Ticket_code_userId_key";

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_userId_day_code_key" ON "Ticket"("userId", "day", "code");
