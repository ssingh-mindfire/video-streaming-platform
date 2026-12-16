import { randomUUID } from 'node:crypto';

import { prisma } from '../../src/config/database.js';

interface CreateTestVideoInput {
  title?: string;
  originalName?: string;
  originalKey?: string;
  mimeType?: string;
  sizeBytes?: number;
  status?: 'UPLOADING' | 'UPLOADED';
}

export async function createTestVideo(overrides: CreateTestVideoInput = {}) {
  const {
    title = `Integration test video ${randomUUID()}`,
    originalName = 'sample-video.mp4',
    originalKey = `original/${randomUUID()}`,
    mimeType = 'video/mp4',
    sizeBytes = 1024,
    status = 'UPLOADING',
  } = overrides;

  return prisma.video.create({
    data: {
      title,
      originalName,
      originalKey,
      mimeType,
      sizeBytes: BigInt(sizeBytes),
      status,
    },
  });
}

export async function deleteTestVideo(videoId: string): Promise<void> {
  await prisma.video.deleteMany({
    where: {
      id: videoId,
    },
  });
}

export async function findTestVideo(videoId: string) {
  return prisma.video.findUnique({
    where: {
      id: videoId,
    },
  });
}
