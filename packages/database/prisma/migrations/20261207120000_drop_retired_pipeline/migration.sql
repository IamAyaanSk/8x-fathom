-- DropForeignKey
ALTER TABLE "transcript_chunk" DROP CONSTRAINT "transcript_chunk_meetingId_fkey";

-- AlterTable
ALTER TABLE "meeting" DROP COLUMN "actionItemsExtractedAt",
DROP COLUMN "transcriptEmbeddingsExtractedAt";

-- DropTable
DROP TABLE "transcript_chunk";

