-- CreateTable
CREATE TABLE "ai_daily_usage" (
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "requestCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ai_daily_usage_pkey" PRIMARY KEY ("userId","day")
);

-- AddForeignKey
ALTER TABLE "ai_daily_usage" ADD CONSTRAINT "ai_daily_usage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
