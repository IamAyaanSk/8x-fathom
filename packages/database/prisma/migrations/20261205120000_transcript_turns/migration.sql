-- AlterTable
ALTER TABLE "meeting" ADD COLUMN     "transcriptTurnsIngestedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "transcript_turn" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "turnIndex" INTEGER NOT NULL,
    "startSec" DOUBLE PRECISION NOT NULL,
    "endSec" DOUBLE PRECISION NOT NULL,
    "speaker" TEXT,
    "text" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transcript_turn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "transcript_turn_meetingId_turnIndex_key" ON "transcript_turn"("meetingId", "turnIndex");

-- AddForeignKey
ALTER TABLE "transcript_turn" ADD CONSTRAINT "transcript_turn_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

