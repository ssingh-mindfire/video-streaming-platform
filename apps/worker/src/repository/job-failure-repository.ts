import {
  prisma,
  ProcessingStatus,
  ProcessingAttemptStatus,
  VideoStatus,
} from '@video-platform/database';

import type { ClaimJob } from './job-repository.js';

const RETRY_DELAYS_SECONDS = [30, 120, 300, 900];

export interface FailJobInput {
  job: ClaimJob;
  errorCode: string;
  errorMessage: string;
}

export type FailJobResult = 'RETRY_SCHEDULED' | 'FAILED' | 'OWNERSHIP_LOST';

export async function failProcessingJob(input: FailJobInput): Promise<FailJobResult> {
  const { job, errorCode, errorMessage } = input;

  return prisma.$transaction(async (tx) => {
    // Lock the job and verify that this worker still owns it.
    const jobs = await tx.$queryRaw<
      {
        id: string;
        video_id: string;
        attempts: number;
        max_attempts: number;
      }[]
    >`
      SELECT id, video_id, attempts, max_attempts
      FROM processing_jobs
      WHERE id = ${job.jobId}::uuid
        AND worker_id = ${job.workerId}
        AND lock_token = ${job.lockToken}::uuid
        AND status = ${ProcessingStatus.PROCESSING}::"ProcessingStatus"
        AND lease_expires_at > NOW()
      FOR UPDATE
    `;

    const currentJob = jobs[0];

    if (!currentJob) {
      return 'OWNERSHIP_LOST';
    }

    const canRetry = currentJob.attempts < currentJob.max_attempts;

    const attemptUpdate = await tx.processingAttempt.updateMany({
      where: {
        jobId: job.jobId,
        attempt: job.attempt,
        workerId: job.workerId,
        status: ProcessingAttemptStatus.RUNNING,
      },
      data: {
        status: ProcessingAttemptStatus.FAILED,
        errorCode,
        errorMessage,
        completedAt: new Date(),
      },
    });

    if (attemptUpdate.count !== 1) {
      throw new Error('Could not update the current processing attempt');
    }

    if (canRetry) {
      const delayIndex = Math.min(Math.max(job.attempt - 1, 0), RETRY_DELAYS_SECONDS.length - 1);

      const delaySeconds = RETRY_DELAYS_SECONDS[delayIndex] ?? 30;

      const availableAt = new Date(Date.now() + delaySeconds * 1000);

      await tx.processingJob.update({
        where: { id: job.jobId },
        data: {
          status: ProcessingStatus.RETRY_WAITING,
          availableAt,
          workerId: null,
          lockedAt: null,
          leaseExpiresAt: null,
          heartbeatAt: null,
          lockToken: null,
          errorCode,
          errorMessage,
        },
      });

      await tx.outboxEvent.create({
        data: {
          aggregateId: job.jobId,
          eventType: 'VIDEO_PROCESSING_REQUESTED',
          payload: {
            jobId: job.jobId,
            videoId: job.videoId,
          },
          availableAt,
        },
      });

      return 'RETRY_SCHEDULED';
    }

    await tx.processingJob.update({
      where: { id: job.jobId },
      data: {
        status: ProcessingStatus.FAILED,
        workerId: null,
        lockedAt: null,
        leaseExpiresAt: null,
        heartbeatAt: null,
        lockToken: null,
        errorCode,
        errorMessage,
        completedAt: new Date(),
      },
    });

    await tx.video.update({
      where: { id: job.videoId },
      data: {
        status: VideoStatus.FAILED,
        errorMessage,
      },
    });

    return 'FAILED';
  });
}
