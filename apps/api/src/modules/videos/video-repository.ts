import { prisma } from '../../config/database.js';
import { AppError } from '../../errors/app-error.js';

import type { CreateVideoInput } from './video-validation.js';

interface CreateVideoRecordInput extends CreateVideoInput {
  originalKey: string;
  userId: string;
}

export const videoRepository = {
  create(data: CreateVideoRecordInput) {
    return prisma.video.create({
      data: {
        title: data.title,
        originalName: data.originalName,
        originalKey: data.originalKey,
        mimeType: data.mimeType,
        sizeBytes: BigInt(data.sizeBytes),
        status: 'UPLOADING',
        user: {
          connect: {
            id: data.userId,
          },
        },
      },
      select: {
        id: true,
        title: true,
        originalName: true,
        status: true,
        createdAt: true,
        sizeBytes: true,
      },
    });
  },

  findById(id: string, userId: string) {
    return prisma.video.findFirst({
      where: {
        id,
        userId,
      },
    });
  },

  markUploadedIfUploading(id: string, userId: string) {
    return prisma.video.updateMany({
      where: {
        id,
        userId,
        status: 'UPLOADING',
      },
      data: {
        status: 'UPLOADED',
      },
    });
  },

  async queueForProcessing(id: string, userId: string) {
    return prisma.$transaction(async (tx) => {
      const result = await tx.video.updateMany({
        where: {
          id,
          userId,
          status: 'UPLOADED',
        },
        data: {
          status: 'QUEUED',
        },
      });

      // Another request may already have queued this video.
      if (result.count === 0) {
        const existingVideo = await tx.video.findFirst({
          where: {
            id,
            userId,
          },
        });

        if (!existingVideo) {
          return null;
        }

        if (['QUEUED', 'PROCESSING', 'COMPLETE', 'FAILED'].includes(existingVideo.status)) {
          return existingVideo;
        }

        throw new Error(`Cannot queue video with status: ${existingVideo.status}`);
      }

      // Find the latest processing run for this video.
      const latestJob = await tx.processingJob.findFirst({
        where: {
          videoId: id,
        },
        orderBy: {
          runNumber: 'desc',
        },
        select: {
          runNumber: true,
        },
      });

      const nextRunNumber = (latestJob?.runNumber ?? 0) + 1;

      const job = await tx.processingJob.create({
        data: {
          videoId: id,
          runNumber: nextRunNumber,
          status: 'PENDING',
        },
      });

      await tx.outboxEvent.create({
        data: {
          aggregateId: id,
          eventType: 'VIDEO_PROCESSING_REQUESTED',
          payload: {
            videoId: id,
            jobId: job.id,
          },
        },
      });

      return tx.video.findFirst({
        where: {
          id,
          userId,
        },
      });
    });
  },

  list(userId: string, role: string) {
    return prisma.video.findMany({
      where: role === 'ADMIN' ? {} : { userId },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        title: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        durationSeconds: true,
        width: true,
        height: true,
        status: true,
        errorMessage: true,
        thumbnailKey: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  },

  async retryFailedVideo(videoId: string, userId: string, role: string) {
    return prisma.$transaction(async (tx) => {
      const video = await tx.video.findFirst({
        where: {
          id: videoId,
          ...(role === 'ADMIN' ? {} : { userId }),
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (!video) {
        throw new AppError('Video not found', 404, 'VIDEO_NOT_FOUND');
      }

      if (video.status !== 'FAILED') {
        throw new AppError('Only failed videos can be retried', 409, 'VIDEO_NOT_FAILED');
      }

      // Prevent concurrent retry requests from creating duplicate runs.
      const updated = await tx.video.updateMany({
        where: {
          id: videoId,
          status: 'FAILED',
        },
        data: {
          status: 'QUEUED',
          errorMessage: null,
        },
      });

      if (updated.count !== 1) {
        throw new AppError('Video retry is already in progress', 409, 'VIDEO_RETRY_CONFLICT');
      }

      const latestJob = await tx.processingJob.findFirst({
        where: { videoId },
        orderBy: { runNumber: 'desc' },
        select: { runNumber: true },
      });

      const job = await tx.processingJob.create({
        data: {
          videoId,
          runNumber: (latestJob?.runNumber ?? 0) + 1,
          status: 'PENDING',
        },
      });

      await tx.outboxEvent.create({
        data: {
          aggregateId: videoId,
          eventType: 'VIDEO_PROCESSING_REQUESTED',
          payload: {
            videoId,
            jobId: job.id,
          },
        },
      });

      return {
        videoId,
        jobId: job.id,
        runNumber: job.runNumber,
        status: 'QUEUED' as const,
      };
    });
  },
};
