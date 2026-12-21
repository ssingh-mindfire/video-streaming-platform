-- CreateEnum
CREATE TYPE "ProcessingStage" AS ENUM ('VALIDATING', 'EXTRACTING_METADATA', 'GENERATING_THUMBNAIL', 'TRANSCODING', 'GENERATING_HLS', 'VALIDATING_OUTPUT', 'UPLOADING', 'FINALIZING');

-- CreateEnum
CREATE TYPE "ProcessingAttemptStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED', 'ABANDONED', 'CANCELLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ProcessingStatus" ADD VALUE 'RETRY_WAITING';
ALTER TYPE "ProcessingStatus" ADD VALUE 'CANCEL_REQUESTED';
ALTER TYPE "ProcessingStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "processing_jobs" ADD COLUMN     "cancel_requested_at" TIMESTAMPTZ(3),
ADD COLUMN     "completed_at" TIMESTAMPTZ(3),
ADD COLUMN     "current_stage" "ProcessingStage",
ADD COLUMN     "error_code" TEXT,
ADD COLUMN     "heartbeat_at" TIMESTAMPTZ(3),
ADD COLUMN     "lease_expires_at" TIMESTAMPTZ(3),
ADD COLUMN     "lock_token" UUID,
ADD COLUMN     "progress" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "stage_progress" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "started_at" TIMESTAMPTZ(3),
ADD COLUMN     "worker_id" TEXT;

-- CreateTable
CREATE TABLE "processing_attempts" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "attempt" INTEGER NOT NULL,
    "worker_id" TEXT NOT NULL,
    "status" "ProcessingAttemptStatus" NOT NULL DEFAULT 'RUNNING',
    "error_code" TEXT,
    "error_message" TEXT,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "processing_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "processing_attempts_job_id_started_at_idx" ON "processing_attempts"("job_id", "started_at");

-- CreateIndex
CREATE INDEX "processing_attempts_status_started_at_idx" ON "processing_attempts"("status", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "processing_attempts_job_id_attempt_key" ON "processing_attempts"("job_id", "attempt");

-- CreateIndex
CREATE INDEX "processing_jobs_status_lease_expires_at_idx" ON "processing_jobs"("status", "lease_expires_at");

-- AddForeignKey
ALTER TABLE "processing_attempts" ADD CONSTRAINT "processing_attempts_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "processing_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
