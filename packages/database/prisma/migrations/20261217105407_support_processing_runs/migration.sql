/*
  Warnings:

  - A unique constraint covering the columns `[video_id,run_number]` on the table `processing_jobs` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "processing_jobs" ADD COLUMN     "run_number" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX "processing_jobs_video_id_run_number_key" ON "processing_jobs"("video_id", "run_number");

-- Ensure only one active processing job exists per video
CREATE UNIQUE INDEX "one_active_processing_job_per_video"
ON "processing_jobs" ("video_id")
WHERE "status" IN ('PENDING', 'PROCESSING');