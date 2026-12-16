import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockCreateVideo, mockCreateVideoUploadUrl, mockCompleteVideoUpload } = vi.hoisted(() => ({
  mockCreateVideo: vi.fn(),
  mockCreateVideoUploadUrl: vi.fn(),
  mockCompleteVideoUpload: vi.fn(),
}));

vi.mock('../../../../src/modules/videos/video-service.js', () => ({
  createVideo: mockCreateVideo,
  createVideoUploadUrl: mockCreateVideoUploadUrl,
  completeVideoUpload: mockCompleteVideoUpload,
}));

import {
  completeVideoUploadController,
  createUploadUrlController,
  createVideoController,
} from '../../../../src/modules/videos/video-controller.js';

const VIDEO_ID = '550e8400-e29b-41d4-a716-446655440000';

const videoFixture = {
  id: VIDEO_ID,
  title: 'Sample Video',
  originalName: 'sample-video.mp4',
  originalKey: 'original/sample-video.mp4',
  mimeType: 'video/mp4',
  sizeBytes: BigInt(1024),
  status: 'UPLOADING',
  createdAt: new Date('2026-12-15T10:00:00.000Z'),
};

const mockCreated = vi.fn();
const mockOk = vi.fn();

const response = {
  created: mockCreated,
  ok: mockOk,
} as unknown as Response;

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';

const mockRequest = {
  body: {},
  params: {},
  user: {
    id: USER_ID,
    role: 'USER',
  },
};

describe('videoController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createVideoController', () => {
    const validInput = {
      title: 'Sample Video',
      originalName: 'sample-video.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 1024,
    };

    it('should create a video and return a 201 response', async () => {
      mockCreateVideo.mockResolvedValue(videoFixture);

      const request = {
        ...mockRequest,
        body: validInput,
      } as Request;

      await createVideoController(request, response);

      expect(mockCreateVideo).toHaveBeenCalledWith(validInput, USER_ID);

      expect(mockCreated).toHaveBeenCalledWith(
        {
          ...videoFixture,
          sizeBytes: '1024',
        },
        'Video created successfully',
      );
    });

    it('should serialize BigInt sizeBytes as a string', async () => {
      mockCreateVideo.mockResolvedValue(videoFixture);

      const request = {
        ...mockRequest,
        body: validInput,
      } as Request;

      await createVideoController(request, response);

      expect(mockCreated).toHaveBeenCalledWith(
        expect.objectContaining({
          sizeBytes: '1024',
        }),
        'Video created successfully',
      );
    });

    it('should reject invalid request body', async () => {
      const request = {
        ...mockRequest,
        body: {
          ...validInput,
          title: '',
        },
      } as Request;

      await expect(createVideoController(request, response)).rejects.toThrow();

      expect(mockCreateVideo).not.toHaveBeenCalled();
      expect(mockCreated).not.toHaveBeenCalled();
    });

    it('should propagate service errors', async () => {
      const serviceError = new Error('Video creation failed');

      mockCreateVideo.mockRejectedValue(serviceError);

      const request = {
        ...mockRequest,
        body: validInput,
      } as Request;

      await expect(createVideoController(request, response)).rejects.toThrow(
        'Video creation failed',
      );

      expect(mockCreated).not.toHaveBeenCalled();
    });

    it('should reject requests without an authenticated user', async () => {
      const request = {
        body: validInput,
        params: {},
      } as Request;

      await expect(createVideoController(request, response)).rejects.toMatchObject({
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });

      expect(mockCreateVideo).not.toHaveBeenCalled();
      expect(mockCreated).not.toHaveBeenCalled();
    });
  });

  describe('createUploadUrlController', () => {
    const uploadUrlResult = {
      videoId: VIDEO_ID,
      uploadUrl: 'https://storage.example.com/upload',
      expiresIn: 900,
      objectKey: videoFixture.originalKey,
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
      },
    };

    it('should generate an upload URL and return a 200 response', async () => {
      mockCreateVideoUploadUrl.mockResolvedValue(uploadUrlResult);

      const request = {
        ...mockRequest,
        params: {
          id: VIDEO_ID,
        },
      } as unknown as Request;

      await createUploadUrlController(request, response);

      expect(mockCreateVideoUploadUrl).toHaveBeenCalledWith(VIDEO_ID, USER_ID);

      expect(mockOk).toHaveBeenCalledWith(uploadUrlResult, 'Upload URL generated successfully');
    });

    it('should reject an invalid video ID', async () => {
      const request = {
        ...mockRequest,
        params: {
          id: 'invalid-id',
        },
      } as unknown as Request;

      await expect(createUploadUrlController(request, response)).rejects.toThrow();

      expect(mockCreateVideoUploadUrl).not.toHaveBeenCalled();
      expect(mockOk).not.toHaveBeenCalled();
    });

    it('should propagate service errors', async () => {
      mockCreateVideoUploadUrl.mockRejectedValue(new Error('Upload URL generation failed'));

      const request = {
        ...mockRequest,
        params: {
          id: VIDEO_ID,
        },
      } as unknown as Request;

      await expect(createUploadUrlController(request, response)).rejects.toThrow(
        'Upload URL generation failed',
      );

      expect(mockOk).not.toHaveBeenCalled();
    });

    it('should reject requests without an authenticated user', async () => {
      const request = {
        params: {
          id: VIDEO_ID,
        },
      } as unknown as Request;

      await expect(createUploadUrlController(request, response)).rejects.toMatchObject({
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });

      expect(mockCreateVideoUploadUrl).not.toHaveBeenCalled();
      expect(mockOk).not.toHaveBeenCalled();
    });
  });

  describe('completeVideoUploadController', () => {
    const uploadedVideo = {
      ...videoFixture,
      status: 'UPLOADED',
    };

    it('should complete video upload and return a 200 response', async () => {
      mockCompleteVideoUpload.mockResolvedValue(uploadedVideo);

      const request = {
        ...mockRequest,
        params: {
          id: VIDEO_ID,
        },
      } as unknown as Request;

      await completeVideoUploadController(request, response);

      expect(mockCompleteVideoUpload).toHaveBeenCalledWith(VIDEO_ID, USER_ID);

      expect(mockOk).toHaveBeenCalledWith(
        {
          ...uploadedVideo,
          sizeBytes: '1024',
        },
        'Video upload completed successfully',
      );
    });

    it('should serialize BigInt sizeBytes as a string', async () => {
      mockCompleteVideoUpload.mockResolvedValue(uploadedVideo);

      const request = {
        ...mockRequest,
        params: {
          id: VIDEO_ID,
        },
      } as unknown as Request;

      await completeVideoUploadController(request, response);

      expect(mockOk).toHaveBeenCalledWith(
        expect.objectContaining({
          sizeBytes: '1024',
        }),
        'Video upload completed successfully',
      );
    });

    it('should reject an invalid video ID', async () => {
      const request = {
        ...mockRequest,
        params: {
          id: 'invalid-id',
        },
      } as unknown as Request;

      await expect(completeVideoUploadController(request, response)).rejects.toThrow();

      expect(mockCompleteVideoUpload).not.toHaveBeenCalled();
      expect(mockOk).not.toHaveBeenCalled();
    });

    it('should propagate service errors', async () => {
      mockCompleteVideoUpload.mockRejectedValue(new Error('Video completion failed'));

      const request = {
        ...mockRequest,
        params: {
          id: VIDEO_ID,
        },
      } as unknown as Request;

      await expect(completeVideoUploadController(request, response)).rejects.toThrow(
        'Video completion failed',
      );

      expect(mockOk).not.toHaveBeenCalled();
    });

    it('should reject requests without an authenticated user', async () => {
      const request = {
        params: {
          id: VIDEO_ID,
        },
      } as unknown as Request;

      await expect(completeVideoUploadController(request, response)).rejects.toMatchObject({
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });

      expect(mockCompleteVideoUpload).not.toHaveBeenCalled();
      expect(mockOk).not.toHaveBeenCalled();
    });
  });
});
