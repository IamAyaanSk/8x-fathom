-- AlterTable
ALTER TABLE "meeting" ADD COLUMN     "sectionEmbeddingsExtractedAt" TIMESTAMP(3),
ADD COLUMN     "summaryTemplate" TEXT;

-- AlterTable
ALTER TABLE "meeting_section" ADD COLUMN     "embedding" vector(1024);
