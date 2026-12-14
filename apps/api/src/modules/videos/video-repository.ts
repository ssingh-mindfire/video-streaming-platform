import { prisma } from '../../config/database.js';

import type { CreateVideoInput } from './video-validation.js';

interface CreateVideoRecordInput extends CreateVideoInput {
  originalKey: string;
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

  findById(id: string) {
    return prisma.video.findUnique({
      where: { id },
    });
  },

  markUploadedIfUploading(id: string) {
    return prisma.video.updateMany({
      where: {
        id,
        status: 'UPLOADING',
      },
      data: {
        status: 'UPLOADED',
      },
    });
  },
};
