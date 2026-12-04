-- AlterTable
ALTER TABLE "meeting" ADD COLUMN     "baasCheckedAt" TIMESTAMP(3),
ADD COLUMN     "baasStatusCode" TEXT,
ADD COLUMN     "baasStatusUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "processingAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "processingError" TEXT;

-- Backfill: the last write is the best known time of the current status.
UPDATE "meeting" SET "baasStatusUpdatedAt" = "updatedAt" WHERE "baasStatus" IS NOT NULL;

-- CreateIndex
CREATE INDEX "meeting_baasBotId_idx" ON "meeting"("baasBotId");

-- CreateIndex
CREATE INDEX "meeting_endTime_idx" ON "meeting"("endTime");

