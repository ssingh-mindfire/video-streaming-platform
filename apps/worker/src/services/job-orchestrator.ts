import type { ClaimJob } from '../repository/job-repository.js';

import { logger } from '../config/logger.js';
import { failProcessingJob } from '../repository/job-failure-repository.js';
import { startJobHeartbeat } from './job-heartbeat-service.js';
import { cleanupJobWorkspace, createJobWorkspace, type JobWorkspace } from './workspace-service.js';
import { downloadObject } from './storage-service.js';
import { extractVideoMetadata } from './pipeline/metadata-service.js';
import { generateThumbnail } from './pipeline/thumbnail-service.js';
import { getTargetResolutions, transcodeVideo } from './pipeline/transcoding-service.js';
import { join } from 'node:path';
import { createMasterPlaylist, generateHls, type HlsRendition } from './pipeline/hls-service.js';
import { validateMasterPlaylist, validateMp4Output } from './pipeline/output-validation-service.js';
import { uploadObject, uploadDirectory } from './storage-service.js';

import { stat } from 'node:fs/promises';
import { completeProcessingJob } from '../repository/job-completion-repository.js';
import type { CompleteProcessingJobInput } from '../repository/job-completion-repository.js';

class JobOwnershipLostError extends Error {
  constructor(jobId: string) {
    super(`Worker lost ownership of job: ${jobId}`);
    this.name = 'JobOwnershipLostError';
  }
}

interface PipelineRendition {
  resolution: string;
  width: number;
  height: number;
  mp4Path: string;
  hlsDirectory: string;
  hlsPlaylistPath: string;
  bandwidth: number;
}

interface PipelineResult {
  metadata: Awaited<ReturnType<typeof extractVideoMetadata>>;
  thumbnailPath: string;
  masterPlaylistPath: string;
  hlsDirectory: string;
  renditions: PipelineRendition[];
}

async function uploadProcessedOutputs(
  job: ClaimJob,
  result: PipelineResult,
  signal: AbortSignal,
): Promise<CompleteProcessingJobInput> {
  const prefix = `videos/${job.videoId}`;

  const thumbnailKey = `${prefix}/thumbnail.jpg`;
  const masterPlaylistKey = `${prefix}/hls/master.m3u8`;

  // Upload thumbnail.
  await uploadObject({
    key: thumbnailKey,
    filePath: result.thumbnailPath,
    contentType: 'image/jpeg',
    signal,
  });

  // Upload MP4 renditions.
  for (const rendition of result.renditions) {
    await uploadObject({
      key: `${prefix}/renditions/${rendition.resolution}.mp4`,
      filePath: rendition.mp4Path,
      contentType: 'video/mp4',
      signal,
    });
  }

  // Upload complete HLS directory.
  await uploadDirectory(result.hlsDirectory, `${prefix}/hls`, signal);

  const renditions = await Promise.all(
    result.renditions.map(async (rendition) => {
      const mp4Stats = await stat(rendition.mp4Path);
      const hlsStats = await stat(rendition.hlsPlaylistPath);

      return {
        resolution: rendition.resolution,
        mp4Key: `${prefix}/renditions/${rendition.resolution}.mp4`,
        mp4SizeBytes: BigInt(mp4Stats.size),
        hlsKey: `${prefix}/hls/${rendition.resolution}/index.m3u8`,
        hlsSizeBytes: BigInt(hlsStats.size),
      };
    }),
  );

  return {
    job,
    metadata: {
      durationSeconds: result.metadata.durationSeconds,
      width: result.metadata.width,
      height: result.metadata.height,
    },
    thumbnailKey,
    masterPlaylistKey,
    renditions,
  };
}

async function executeVideoProcessingPipeline(
  job: ClaimJob,
  workspace: JobWorkspace,
  signal: AbortSignal,
): Promise<PipelineResult> {
  if (signal.aborted) {
    throw signal.reason;
  }

  // Stage 1: Extract video metadata.
  const metadata = await extractVideoMetadata(workspace.sourcePath, signal);

  logger.info(
    {
      jobId: job.jobId,
      durationSeconds: metadata.durationSeconds,
      width: metadata.width,
      height: metadata.height,
      videoCodec: metadata.videoCodec,
      audioCodec: metadata.audioCodec,
    },
    'Video metadata extracted',
  );

  if (signal.aborted) {
    throw signal.reason;
  }

  // Stage 2: Generate thumbnail.
  await generateThumbnail(
    workspace.sourcePath,
    workspace.thumbnailPath,
    metadata.durationSeconds,
    signal,
  );

  logger.info(
    {
      jobId: job.jobId,
      thumbnailPath: workspace.thumbnailPath,
    },
    'Video thumbnail generated',
  );

  // Stage 3: Select supported output resolutions.
  const targetResolutions = getTargetResolutions(metadata.height);

  logger.info(
    {
      jobId: job.jobId,
      sourceHeight: metadata.height,
      targetResolutions,
    },
    'Target video resolutions selected',
  );

  // Stage 4: Transcode video into each resolution.
  for (const targetHeight of targetResolutions) {
    if (signal.aborted) {
      throw signal.reason;
    }

    const outputPath = join(workspace.renditionsDir, `${targetHeight}p.mp4`);

    await transcodeVideo(workspace.sourcePath, outputPath, targetHeight, metadata.height, signal);

    logger.info(
      {
        jobId: job.jobId,
        targetHeight,
        outputPath,
      },
      'Video rendition transcoded successfully',
    );
  }

  // Stage 5: Generate HLS for each rendition.
  const hlsRenditions: HlsRendition[] = [];

  const pipelineRenditions: PipelineRendition[] = [];

  for (const targetHeight of targetResolutions) {
    if (signal.aborted) {
      throw signal.reason;
    }

    const inputPath = join(workspace.renditionsDir, `${targetHeight}p.mp4`);

    const hlsOutputDir = join(workspace.hlsDir, `${targetHeight}p`);

    const playlistPath = await generateHls(inputPath, hlsOutputDir, signal);

    const renditionMetadata = await extractVideoMetadata(inputPath, signal);

    if (renditionMetadata.bitRate === null) {
      throw new Error(`Unable to determine bitrate for ${targetHeight}p rendition`);
    }

    pipelineRenditions.push({
      resolution: `${targetHeight}p`,
      width: renditionMetadata.width,
      height: renditionMetadata.height,
      mp4Path: inputPath,
      hlsDirectory: hlsOutputDir,
      hlsPlaylistPath: playlistPath,
      bandwidth: renditionMetadata.bitRate,
    });

    hlsRenditions.push({
      width: renditionMetadata.width,
      height: renditionMetadata.height,
      bandwidth: renditionMetadata.bitRate,
      playlistPath: `${targetHeight}p/index.m3u8`,
    });

    logger.info(
      {
        jobId: job.jobId,
        targetHeight,
        playlistPath,
      },
      'HLS rendition generated successfully',
    );
  }

  // Stage 6: Generate master playlist.
  const masterPlaylistPath = join(workspace.hlsDir, 'master.m3u8');

  await createMasterPlaylist(masterPlaylistPath, hlsRenditions);

  logger.info(
    {
      jobId: job.jobId,
      masterPlaylistPath,
      renditionCount: hlsRenditions.length,
    },
    'HLS master playlist generated successfully',
  );

  // Stage 7: Validate generated MP4 renditions.
  for (const targetHeight of targetResolutions) {
    if (signal.aborted) {
      throw signal.reason;
    }

    const outputPath = join(workspace.renditionsDir, `${targetHeight}p.mp4`);

    await validateMp4Output({
      filePath: outputPath,
      expectedHeight: targetHeight,
      signal,
    });

    logger.info(
      {
        jobId: job.jobId,
        targetHeight,
      },
      'MP4 rendition validation passed',
    );
  }

  // Stage 8: Validate HLS master playlist and all referenced outputs.
  await validateMasterPlaylist(masterPlaylistPath, signal);

  logger.info(
    {
      jobId: job.jobId,
      masterPlaylistPath,
      renditionCount: hlsRenditions.length,
    },
    'HLS output validation passed',
  );

  return {
    metadata,
    thumbnailPath: workspace.thumbnailPath,
    masterPlaylistPath,
    hlsDirectory: workspace.hlsDir,
    renditions: pipelineRenditions,
  };
}

export async function processClaimedJob(job: ClaimJob): Promise<void> {
  logger.info(
    {
      jobId: job.jobId,
      videoId: job.videoId,
      attempt: job.attempt,
    },
    'Starting job orchestration',
  );

  const heartbeat = startJobHeartbeat({
    jobId: job.jobId,
    workerId: job.workerId,
    lockToken: job.lockToken,
  });

  const abortController = new AbortController();

  let workspace: Awaited<ReturnType<typeof createJobWorkspace>> | undefined;

  const ownershipLost = heartbeat.ownershipLost.then(() => {
    const error = new JobOwnershipLostError(job.jobId);

    abortController.abort(error);

    throw error;
  });

  try {
    await Promise.race([
      (async () => {
        workspace = await createJobWorkspace(job.jobId);

        await downloadObject(job.originalKey, workspace.sourcePath, abortController.signal);

        logger.info(
          {
            jobId: job.jobId,
            sourcePath: workspace.sourcePath,
          },
          'Original video downloaded successfully',
        );
        const pipelineResult = await executeVideoProcessingPipeline(
          job,
          workspace,
          abortController.signal,
        );

        logger.info(
          {
            jobId: job.jobId,
            renditionCount: pipelineResult.renditions.length,
            thumbnailPath: pipelineResult.thumbnailPath,
            masterPlaylistPath: pipelineResult.masterPlaylistPath,
          },
          'Video processing pipeline completed successfully',
        );

        const completionInput = await uploadProcessedOutputs(
          job,
          pipelineResult,
          abortController.signal,
        );

        logger.info({ jobId: job.jobId }, 'Processed video outputs uploaded successfully');

        const completionResult = await completeProcessingJob(completionInput);

        if (completionResult.status === 'OWNERSHIP_LOST') {
          logger.warn(
            { jobId: job.jobId },
            'Could not finalize job because worker ownership was lost',
          );

          return;
        }

        logger.info(
          {
            jobId: job.jobId,
            videoId: job.videoId,
            renditionCount: completionInput.renditions.length,
          },
          'Video processing completed and database records finalized',
        );
      })(),

      ownershipLost,
    ]);
  } catch (error) {
    if (error instanceof JobOwnershipLostError) {
      logger.warn({ jobId: job.jobId }, 'Ownership lost; processing must stop');
      return;
    }

    const errorMessage = error instanceof Error ? error.message : 'Unknown processing error';

    try {
      const result = await failProcessingJob({
        job,
        errorCode: 'VIDEO_PROCESSING_FAILED',
        errorMessage,
      });

      logger.info({ jobId: job.jobId, result }, 'Processing failure handled');
    } catch (failureError) {
      logger.error({ err: failureError, jobId: job.jobId }, 'Failed to persist processing failure');
    }
  } finally {
    abortController.abort();
    heartbeat.stop();

    if (workspace) {
      await cleanupJobWorkspace(workspace);
    }

    logger.info({ jobId: job.jobId }, 'Job orchestration finished');
  }
}
