import {
  prisma,
  ProcessingStatus,
  ProcessingAttemptStatus,
  VideoStatus,
} from '@video-platform/database';

const RETRY_DELAYS_SECONDS = [30, 120, 300, 900];

export async function recoverExpiredProcessingJobs(): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const expiredJobs = await tx.$queryRaw<
      {
        id: string;
        video_id: string;
        worker_id: string;
        attempts: number;
        max_attempts: number;
      }[]
    >`
      SELECT
        id,
        video_id,
        worker_id,
        attempts,
        max_attempts
      FROM processing_jobs
      WHERE status = ${ProcessingStatus.PROCESSING}::"ProcessingStatus"
        AND lease_expires_at <= NOW()
      FOR UPDATE SKIP LOCKED
    `;

    let recoveredCount = 0;

    for (const job of expiredJobs) {
      const attemptUpdate = await tx.processingAttempt.updateMany({
        where: {
          jobId: job.id,
          attempt: job.attempts,
          workerId: job.worker_id,
          status: ProcessingAttemptStatus.RUNNING,
        },
        data: {
          status: ProcessingAttemptStatus.ABANDONED,
          errorCode: 'WORKER_LEASE_EXPIRED',
          errorMessage: 'Worker lease expired before processing completed',
          completedAt: new Date(),
        },
      });

      if (attemptUpdate.count !== 1) {
        throw new Error(`Could not mark expired attempt as abandoned: ${job.id}`);
      }

      const canRetry = job.attempts < job.max_attempts;

      if (canRetry) {
        const delayIndex = Math.min(Math.max(job.attempts - 1, 0), RETRY_DELAYS_SECONDS.length - 1);

        const delaySeconds = RETRY_DELAYS_SECONDS[delayIndex] ?? 30;
        const availableAt = new Date(Date.now() + delaySeconds * 1000);

        await tx.processingJob.update({
          where: { id: job.id },
          data: {
            status: ProcessingStatus.RETRY_WAITING,
            availableAt,
            workerId: null,
            lockedAt: null,
            leaseExpiresAt: null,
            heartbeatAt: null,
            lockToken: null,
            currentStage: null,
            progress: 0,
            stageProgress: 0,
            errorCode: 'WORKER_LEASE_EXPIRED',
            errorMessage: 'Worker lease expired before processing completed',
          },
        });

        await tx.outboxEvent.create({
          data: {
            aggregateId: job.video_id,
            eventType: 'VIDEO_PROCESSING_REQUESTED',
            payload: {
              jobId: job.id,
              videoId: job.video_id,
            },
            availableAt,
          },
        });
      } else {
        await tx.processingJob.update({
          where: { id: job.id },
          data: {
            status: ProcessingStatus.FAILED,
            workerId: null,
            lockedAt: null,
            leaseExpiresAt: null,
            heartbeatAt: null,
            lockToken: null,
            errorCode: 'WORKER_LEASE_EXPIRED',
            errorMessage: 'Worker lease expired and retry limit was reached',
            completedAt: new Date(),
          },
        });

        await tx.video.update({
          where: { id: job.video_id },
          data: {
            status: VideoStatus.FAILED,
            errorMessage: 'Video processing failed: worker lease expired',
          },
        });
      }

      recoveredCount++;
    }

    return recoveredCount;
  });
}
