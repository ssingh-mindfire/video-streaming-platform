-- DropIndex
DROP INDEX "outbox_events_published_at_created_at_idx";

-- AlterTable
ALTER TABLE "outbox_events" ADD COLUMN     "available_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "lock_token" UUID,
ADD COLUMN     "locked_at" TIMESTAMPTZ(3),
ADD COLUMN     "locked_by" TEXT;

-- CreateIndex
CREATE INDEX "outbox_events_published_at_available_at_created_at_idx" ON "outbox_events"("published_at", "available_at", "created_at");
