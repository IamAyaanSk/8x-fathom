-- CreateEnum
CREATE TYPE "MeetingSectionType" AS ENUM ('discussion', 'decision', 'planning', 'status_update', 'presentation', 'q_and_a', 'small_talk');

-- AlterTable
ALTER TABLE "meeting" ADD COLUMN     "transcriptSectionsExtractedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "action_item" ADD COLUMN     "owner" TEXT;

-- CreateTable
CREATE TABLE "meeting_section" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "sectionIndex" INTEGER NOT NULL,
    "startTurnIndex" INTEGER NOT NULL,
    "endTurnIndex" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "gist" TEXT NOT NULL,
    "type" "MeetingSectionType" NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meeting_section_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_decision" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "timestampSec" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meeting_decision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_open_question" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "timestampSec" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meeting_open_question_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "meeting_section_meetingId_sectionIndex_key" ON "meeting_section"("meetingId", "sectionIndex");

-- CreateIndex
CREATE INDEX "meeting_decision_meetingId_idx" ON "meeting_decision"("meetingId");

-- CreateIndex
CREATE INDEX "meeting_open_question_meetingId_idx" ON "meeting_open_question"("meetingId");

-- AddForeignKey
ALTER TABLE "meeting_section" ADD CONSTRAINT "meeting_section_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_decision" ADD CONSTRAINT "meeting_decision_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_open_question" ADD CONSTRAINT "meeting_open_question_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
