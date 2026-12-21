-- Prevents invalid progress values from entering the database
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_progress_check" CHECK ("progress" BETWEEN 0 AND 100);

ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_stage_progress_check" CHECK ("stage_progress" BETWEEN 0 AND 100);