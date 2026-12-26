-- DropIndex
DROP INDEX "Business_ownerId_key";

-- DropIndex
DROP INDEX "Review_businessLocationId_idx";

-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "autoReplyGood" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "BusinessLocation" ADD COLUMN     "googleReviewUrl" TEXT;

-- AlterTable
ALTER TABLE "ExternalReview" ADD COLUMN     "mood" TEXT,
ADD COLUMN     "replyDraft" TEXT,
ADD COLUMN     "replyState" TEXT NOT NULL DEFAULT 'none',
ADD COLUMN     "seriousReasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "topics" JSONB,
ADD COLUMN     "topicsSource" TEXT;

-- AlterTable
ALTER TABLE "GoogleAccountLink" ADD COLUMN     "lastSyncError" TEXT;

-- AlterTable
ALTER TABLE "GoogleLocation" ADD COLUMN     "address" TEXT,
ADD COLUMN     "backfillToken" TEXT,
ADD COLUMN     "backfilledAt" TIMESTAMP(3),
ADD COLUMN     "businessLocationId" TEXT,
ADD COLUMN     "newestUpdateAt" TIMESTAMP(3),
ADD COLUMN     "reviewUrl" TEXT;

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "guestId" TEXT,
ADD COLUMN     "importKey" TEXT,
ADD COLUMN     "ipHash" TEXT,
ADD COLUMN     "mood" TEXT,
ADD COLUMN     "replyDraft" TEXT,
ADD COLUMN     "replyState" TEXT NOT NULL DEFAULT 'none',
ADD COLUMN     "replyText" TEXT,
ADD COLUMN     "replyUpdateTime" TIMESTAMP(3),
ADD COLUMN     "reviewerName" TEXT,
ADD COLUMN     "seriousReasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'qr',
ADD COLUMN     "topics" JSONB,
ADD COLUMN     "topicsSource" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Guest" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT,
    "phoneHash" TEXT NOT NULL,
    "phoneEncrypted" TEXT NOT NULL,
    "phoneLast4" TEXT NOT NULL,
    "consentText" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Guest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyReport" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeeklyReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Guest_businessId_phoneHash_key" ON "Guest"("businessId", "phoneHash");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyReport_ownerId_weekStart_key" ON "WeeklyReport"("ownerId", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_dedupeKey_key" ON "Alert"("dedupeKey");

-- CreateIndex
CREATE INDEX "Alert_ownerId_createdAt_idx" ON "Alert"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "Business_ownerId_idx" ON "Business"("ownerId");

-- CreateIndex
CREATE INDEX "GoogleLocation_businessLocationId_idx" ON "GoogleLocation"("businessLocationId");

-- CreateIndex
CREATE UNIQUE INDEX "Review_importKey_key" ON "Review"("importKey");

-- CreateIndex
CREATE INDEX "Review_businessLocationId_createdAt_idx" ON "Review"("businessLocationId", "createdAt");

-- CreateIndex
CREATE INDEX "Review_guestId_idx" ON "Review"("guestId");

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "Guest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Guest" ADD CONSTRAINT "Guest_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyReport" ADD CONSTRAINT "WeeklyReport_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoogleLocation" ADD CONSTRAINT "GoogleLocation_businessLocationId_fkey" FOREIGN KEY ("businessLocationId") REFERENCES "BusinessLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

