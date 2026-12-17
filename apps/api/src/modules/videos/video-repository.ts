import { prisma } from '../../config/database.js';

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
};
