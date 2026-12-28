-- A fila passa a seguir o número da senha: a hora de criação pode empatar.
ALTER TABLE "Ticket" ADD COLUMN "priority" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Ticket" ADD COLUMN "number" INTEGER;

-- Senhas antigas: A012 recebe o número 12.
UPDATE "Ticket"
SET "number" = COALESCE(NULLIF(regexp_replace("code", '\D', '', 'g'), ''), '0')::int;

ALTER TABLE "Ticket" ALTER COLUMN "number" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Ticket_userId_day_status_priority_number_idx" ON "Ticket"("userId", "day", "status", "priority" DESC, "number");

-- CreateIndex
CREATE INDEX "Ticket_userId_status_finishedAt_idx" ON "Ticket"("userId", "status", "finishedAt" DESC);
