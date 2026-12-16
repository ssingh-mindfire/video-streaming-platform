import { randomUUID } from 'node:crypto';

import { prisma } from '../../src/config/database.js';

interface CreateTestUserInput {
  name?: string;
  email?: string;
}

interface CreateTestVideoInput {
  userId: string;
  title?: string;
  originalName?: string;
  originalKey?: string;
  mimeType?: string;
  sizeBytes?: number;
  status?: 'UPLOADING' | 'UPLOADED';
}

export async function createTestUser(overrides: CreateTestUserInput = {}) {
  const { name = 'Integration Test User', email = `test-${randomUUID()}@example.com` } = overrides;

  return prisma.user.create({
    data: {
      name,
      email,
      passwordHash: 'test-password-hash',
    },
  });
}

export async function createTestVideo(overrides: CreateTestVideoInput) {
  const {
    userId,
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
      user: {
        connect: { id: userId },
      },
    },
  });
}

export async function deleteTestVideo(videoId: string): Promise<void> {
  await prisma.video.deleteMany({
    where: { id: videoId },
  });
}

export async function deleteTestUser(userId: string): Promise<void> {
  await prisma.user.deleteMany({
    where: { id: userId },
  });
}

export async function findTestVideo(videoId: string) {
  return prisma.video.findUnique({
    where: { id: videoId },
  });
}
