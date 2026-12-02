/*
  Warnings:

  - You are about to drop the column `syncToken` on the `calendar_watch` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[googleEventId,userId]` on the table `meeting` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "meeting_googleEventId_key";

-- AlterTable
ALTER TABLE "calendar_watch" DROP COLUMN "syncToken";

-- CreateIndex
CREATE UNIQUE INDEX "meeting_googleEventId_userId_key" ON "meeting"("googleEventId", "userId");
