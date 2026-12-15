import { describe, beforeEach, it, expect, vi } from 'vitest';

const { mockCreate, mockFindUnique, mockUpdateMany } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockFindUnique: vi.fn(),
  mockUpdateMany: vi.fn(),
}));

vi.mock('../../../../src/config/database.ts', () => ({
  prisma: {
    video: {
      create: mockCreate,
      findUnique: mockFindUnique,
      updateMany: mockUpdateMany,
    },
  },
}));

import { videoRepository } from '../../../../src/modules/videos/video-repository.js';

const validVideoInput = {
  title: 'Sample Video',
  originalName: 'sample-video.mp4',
  originalKey: 'original/sample-video.mp4',
  mimeType: 'video/mp4',
  sizeBytes: 1024,
};

describe('videoRepository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createVideo', () => {
    it('should create a video with correct data mapping', async () => {
      const createdVideo = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        title: validVideoInput.title,
        originalName: validVideoInput.originalName,
        status: 'UPLOADING',
        createdAt: new Date(),
        sizeBytes: BigInt(1024),
      };

      mockCreate.mockResolvedValue(createdVideo);

      const result = await videoRepository.create(validVideoInput);

      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          title: validVideoInput.title,
          originalName: validVideoInput.originalName,
          originalKey: validVideoInput.originalKey,
          mimeType: validVideoInput.mimeType,
          sizeBytes: BigInt(1024),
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

      expect(result).toEqual(createdVideo);
    });

    it('should convert sizeBytes from number to BigInt', async () => {
      mockCreate.mockResolvedValue({});

      await videoRepository.create(validVideoInput);

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            sizeBytes: BigInt(1024),
          }),
        }),
      );
    });
  });

  describe('findById', () => {
    const videoId = '550e8400-e29b-41d4-a716-446655440000';

    it('should find a video by its ID', async () => {
      const existingVideo = {
        id: videoId,
        title: 'Sample Video',
        status: 'UPLOADING',
      };

      mockFindUnique.mockResolvedValue(existingVideo);

      const result = await videoRepository.findById(videoId);

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { id: videoId },
      });

      expect(result).toEqual(existingVideo);
    });

    it('should return null when the video does not exist', async () => {
      mockFindUnique.mockResolvedValue(null);

      const result = await videoRepository.findById(videoId);

      expect(result).toBeNull();
    });
  });

  describe('markUploadedIfUploading', () => {
    const videoId = '550e8400-e29b-41d4-a716-446655440000';

    it('should update video status only when its current status is UPLOADING', async () => {
      mockUpdateMany.mockResolvedValue({ count: 1 });

      const result = await videoRepository.markUploadedIfUploading(videoId);

      expect(mockUpdateMany).toHaveBeenCalledWith({
        where: {
          id: videoId,
          status: 'UPLOADING',
        },
        data: {
          status: 'UPLOADED',
        },
      });

      expect(result).toEqual({ count: 1 });
    });

    it('should return count zero when no video matches the update condition', async () => {
      mockUpdateMany.mockResolvedValue({ count: 0 });

      const result = await videoRepository.markUploadedIfUploading(videoId);

      expect(result).toEqual({ count: 0 });
    });
  });
});
