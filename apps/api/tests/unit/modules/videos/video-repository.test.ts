import { describe, beforeEach, it, expect, vi } from 'vitest';

const { mockCreate, mockFindFirst, mockUpdateMany } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockFindFirst: vi.fn(),
  mockUpdateMany: vi.fn(),
}));

vi.mock('../../../../src/config/database.ts', () => ({
  prisma: {
    video: {
      create: mockCreate,
      findFirst: mockFindFirst,
      updateMany: mockUpdateMany,
    },
  },
}));

import { videoRepository } from '../../../../src/modules/videos/video-repository.js';

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const VIDEO_ID = '550e8400-e29b-41d4-a716-446655440000';

const validVideoInput = {
  title: 'Sample Video',
  originalName: 'sample-video.mp4',
  originalKey: 'original/sample-video.mp4',
  mimeType: 'video/mp4',
  sizeBytes: 1024,
  userId: USER_ID,
};

describe('videoRepository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createVideo', () => {
    it('should create a video with correct data mapping and owner', async () => {
      const createdVideo = {
        id: VIDEO_ID,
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
          user: {
            connect: {
              id: USER_ID,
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
    it('should find a video by ID belonging to the specified user', async () => {
      const existingVideo = {
        id: VIDEO_ID,
        userId: USER_ID,
        title: 'Sample Video',
        status: 'UPLOADING',
      };

      mockFindFirst.mockResolvedValue(existingVideo);

      const result = await videoRepository.findById(VIDEO_ID, USER_ID);

      expect(mockFindFirst).toHaveBeenCalledWith({
        where: {
          id: VIDEO_ID,
          userId: USER_ID,
        },
      });

      expect(result).toEqual(existingVideo);
    });

    it('should return null when the video does not belong to the user', async () => {
      mockFindFirst.mockResolvedValue(null);

      const result = await videoRepository.findById(VIDEO_ID, USER_ID);

      expect(result).toBeNull();
    });
  });

  describe('markUploadedIfUploading', () => {
    it('should update only the specified user video when status is UPLOADING', async () => {
      mockUpdateMany.mockResolvedValue({ count: 1 });

      const result = await videoRepository.markUploadedIfUploading(VIDEO_ID, USER_ID);

      expect(mockUpdateMany).toHaveBeenCalledWith({
        where: {
          id: VIDEO_ID,
          userId: USER_ID,
          status: 'UPLOADING',
        },
        data: {
          status: 'UPLOADED',
        },
      });

      expect(result).toEqual({ count: 1 });
    });

    it('should return count zero when no video matches the ownership and status conditions', async () => {
      mockUpdateMany.mockResolvedValue({ count: 0 });

      const result = await videoRepository.markUploadedIfUploading(VIDEO_ID, USER_ID);

      expect(result).toEqual({ count: 0 });
    });
  });
});
