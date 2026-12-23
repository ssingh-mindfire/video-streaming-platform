import {
  prisma,
  ProcessingStatus,
  ProcessingAttemptStatus,
  RenditionType,
  VideoStatus,
} from '@video-platform/database';

import type { ClaimJob } from './job-repository.js';

export interface CompletionRendition {
  resolution: string;
  mp4Key: string;
  mp4SizeBytes: bigint;
  hlsKey: string;
  hlsSizeBytes: bigint;
}

export interface CompleteProcessingJobInput {
  job: ClaimJob;

  metadata: {
    durationSeconds: number;
    width: number;
    height: number;
  };

  thumbnailKey: string;
  masterPlaylistKey: string;

  renditions: CompletionRendition[];
}

export type CompleteProcessingJobResult = { status: 'COMPLETED' } | { status: 'OWNERSHIP_LOST' };

export async function completeProcessingJob(
  input: CompleteProcessingJobInput,
): Promise<CompleteProcessingJobResult> {
  const { job, metadata, thumbnailKey, masterPlaylistKey, renditions } = input;

  // Validate input before opening a database transaction.
  if (
    !Number.isFinite(metadata.durationSeconds) ||
    metadata.durationSeconds <= 0 ||
    !Number.isInteger(metadata.width) ||
    metadata.width <= 0 ||
    !Number.isInteger(metadata.height) ||
    metadata.height <= 0
  ) {
    throw new Error('Invalid video metadata supplied for completion');
  }

  if (!thumbnailKey || !masterPlaylistKey) {
    throw new Error('Thumbnail and master playlist keys are required');
  }

  if (renditions.length === 0) {
    throw new Error('Cannot complete processing without video renditions');
  }

  for (const rendition of renditions) {
    if (
      !rendition.resolution ||
      !rendition.mp4Key ||
      !rendition.hlsKey ||
      rendition.mp4SizeBytes <= 0n ||
      rendition.hlsSizeBytes <= 0n
    ) {
      throw new Error(`Invalid rendition information: ${rendition.resolution}`);
    }
  }

  return prisma.$transaction(async (tx) => {
    // Step 1: Lock the job and verify worker ownership.
    const ownedJobs = await tx.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM processing_jobs
      WHERE id = ${job.jobId}::uuid
        AND video_id = ${job.videoId}::uuid
        AND worker_id = ${job.workerId}
        AND lock_token = ${job.lockToken}::uuid
        AND status = ${ProcessingStatus.PROCESSING}::"ProcessingStatus"
        AND lease_expires_at > NOW()
        AND cancel_requested_at IS NULL
        AND attempts = ${job.attempt}
      FOR UPDATE
    `;

    if (ownedJobs.length !== 1) {
      return { status: 'OWNERSHIP_LOST' };
    }

    // Step 2: Verify the current processing attempt is still running.
    const currentAttempt = await tx.processingAttempt.findFirst({
      where: {
        jobId: job.jobId,
        attempt: job.attempt,
        workerId: job.workerId,
        status: ProcessingAttemptStatus.RUNNING,
      },
      select: {
        id: true,
      },
    });

    if (!currentAttempt) {
      throw new Error(`Current processing attempt is not running for job ${job.jobId}`);
    }

    // Step 3: Remove previous rendition records.
    // This supports reprocessing without unique objectKey conflicts.
    await tx.videoRendition.deleteMany({
      where: {
        videoId: job.videoId,
      },
    });

    // Step 4: Prepare new MP4 and HLS rendition records.
    const renditionRecords = renditions.flatMap((rendition) => [
      {
        videoId: job.videoId,
        type: RenditionType.MP4,
        resolution: rendition.resolution,
        objectKey: rendition.mp4Key,
        mimeType: 'video/mp4',
        sizeBytes: rendition.mp4SizeBytes,
      },
      {
        videoId: job.videoId,
        type: RenditionType.HLS,
        resolution: rendition.resolution,
        objectKey: rendition.hlsKey,
        mimeType: 'application/vnd.apple.mpegurl',
        sizeBytes: rendition.hlsSizeBytes,
      },
    ]);

    await tx.videoRendition.createMany({
      data: renditionRecords,
    });

    // Step 5: Update video metadata and output references.
    const updatedVideos = await tx.video.updateMany({
      where: {
        id: job.videoId,
        status: {
          notIn: [VideoStatus.DELETING, VideoStatus.DELETED],
        },
      },
      data: {
        durationSeconds: metadata.durationSeconds,
        width: metadata.width,
        height: metadata.height,
        thumbnailKey,
        hlsMasterKey: masterPlaylistKey,
        status: VideoStatus.COMPLETE,
        errorMessage: null,
      },
    });

    if (updatedVideos.count !== 1) {
      throw new Error(`Could not finalize video ${job.videoId}. It may be deleting or deleted.`);
    }

    // Step 6: Mark the processing attempt successful.
    const completedAttempts = await tx.processingAttempt.updateMany({
      where: {
        id: currentAttempt.id,
        jobId: job.jobId,
        attempt: job.attempt,
        workerId: job.workerId,
        status: ProcessingAttemptStatus.RUNNING,
      },
      data: {
        status: ProcessingAttemptStatus.SUCCEEDED,
        completedAt: new Date(),
        errorCode: null,
        errorMessage: null,
      },
    });

    if (completedAttempts.count !== 1) {
      throw new Error(`Could not complete processing attempt for job ${job.jobId}`);
    }

    // Step 7: Complete the processing job and release ownership.
    const completedJobs = await tx.processingJob.updateMany({
      where: {
        id: job.jobId,
        videoId: job.videoId,
        workerId: job.workerId,
        lockToken: job.lockToken,
        status: ProcessingStatus.PROCESSING,
        attempts: job.attempt,
        cancelRequestedAt: null,
      },
      data: {
        status: ProcessingStatus.COMPLETED,
        progress: 100,
        currentStage: null,
        stageProgress: 100,
        completedAt: new Date(),

        workerId: null,
        lockedAt: null,
        leaseExpiresAt: null,
        heartbeatAt: null,
        lockToken: null,

        errorCode: null,
        errorMessage: null,
      },
    });

    if (completedJobs.count !== 1) {
      throw new Error(`Could not finalize processing job ${job.jobId}`);
    }

    return { status: 'COMPLETED' };
  });
}
