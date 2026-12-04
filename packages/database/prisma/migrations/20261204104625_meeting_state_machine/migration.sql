-- AlterTable
ALTER TABLE "meeting" ADD COLUMN     "baasCheckedAt" TIMESTAMP(3),
ADD COLUMN     "baasStatusCode" TEXT,
ADD COLUMN     "processingAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "processingError" TEXT;

-- CreateIndex
CREATE INDEX "meeting_baasBotId_idx" ON "meeting"("baasBotId");

-- CreateIndex
CREATE INDEX "meeting_endTime_idx" ON "meeting"("endTime");

