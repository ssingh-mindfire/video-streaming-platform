import { randomUUID } from 'node:crypto';

import {
  prisma,
  ProcessingStatus,
  ProcessingAttemptStatus,
  VideoStatus,
} from '@video-platform/database';

const LEASE_DURATION_SECONDS = 60;

export interface ClaimJobInput {
  jobId: string;
  videoId: string;
  workerId: string;
}

export interface ClaimJob {
  jobId: string;
  videoId: string;
  workerId: string;
  lockToken: string;
  attempt: number;
  originalKey: string;
}

export async function claimProcessingJob(input: ClaimJobInput): Promise<ClaimJob | null> {
  const lockToken = randomUUID();

  return prisma.$transaction(async (tx) => {
    // Lock only an eligible job. SKIP LOCKED prevents competing
    // workers from waiting on a job already being claimed.
    const jobs = await tx.$queryRaw<{ id: string; attempts: number; original_key: string }[]>`
      SELECT
        pj.id,
        pj.attempts,
        v.original_key
      FROM processing_jobs pj
      INNER JOIN videos v ON v.id = pj.video_id
      WHERE
        pj.id = ${input.jobId}::uuid
        AND pj.video_id = ${input.videoId}::uuid
        AND pj.status IN (
          ${ProcessingStatus.PENDING}::"ProcessingStatus",
          ${ProcessingStatus.RETRY_WAITING}::"ProcessingStatus"
        )
        AND pj.available_at <= NOW()
        AND pj.attempts < pj.max_attempts
        AND v.status NOT IN (
          ${VideoStatus.DELETING}::"VideoStatus",
          ${VideoStatus.DELETED}::"VideoStatus"
        )
      FOR UPDATE OF pj SKIP LOCKED
    `;

    const job = jobs[0];

    if (!job) {
      return null;
    }

    const nextAttempt = job.attempts + 1;

    await tx.$executeRaw`
      UPDATE processing_jobs
      SET
        status = ${ProcessingStatus.PROCESSING}::"ProcessingStatus",
        attempts = ${nextAttempt},
        worker_id = ${input.workerId},
        locked_at = NOW(),
        heartbeat_at = NOW(),
        lease_expires_at = NOW() +
          (${LEASE_DURATION_SECONDS} * INTERVAL '1 second'),
        lock_token = ${lockToken}::uuid,
        progress = 0,
        current_stage = NULL,
        stage_progress = 0,
        error_code = NULL,
        error_message = NULL,
        started_at = COALESCE(started_at, NOW()),
        updated_at = NOW()
      WHERE id = ${job.id}::uuid
    `;

    await tx.processingAttempt.create({
      data: {
        jobId: input.jobId,
        attempt: nextAttempt,
        workerId: input.workerId,
        status: ProcessingAttemptStatus.RUNNING,
      },
    });

    return {
      jobId: input.jobId,
      videoId: input.videoId,
      workerId: input.workerId,
      lockToken,
      attempt: nextAttempt,
      originalKey: job.original_key,
    };
  });
}
