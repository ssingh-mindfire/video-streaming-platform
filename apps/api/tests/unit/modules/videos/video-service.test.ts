import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockCreate,
  mockFindById,
  mockMarkUploadedIfUploading,
  mockGenerateUploadUrl,
  mockGetObjectMetadata,
  mockQueueForProcessing,
} = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockFindById: vi.fn(),
  mockMarkUploadedIfUploading: vi.fn(),
  mockGenerateUploadUrl: vi.fn(),
  mockGetObjectMetadata: vi.fn(),
  mockQueueForProcessing: vi.fn(),
}));

vi.mock('../../../../src/modules/videos/video-repository.js', () => ({
  videoRepository: {
    create: mockCreate,
    findById: mockFindById,
    markUploadedIfUploading: mockMarkUploadedIfUploading,
    queueForProcessing: mockQueueForProcessing,
  },
}));

vi.mock('../../../../src/services/storage-service.js', () => ({
  generateUploadUrl: mockGenerateUploadUrl,
  getObjectMetadata: mockGetObjectMetadata,
}));

import {
  completeVideoUpload,
  createVideo,
  createVideoUploadUrl,
} from '../../../../src/modules/videos/video-service.js';

const VIDEO_ID = '550e8400-e29b-41d4-a716-446655440000';
const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const ORIGINAL_KEY = 'original/sample-video.mp4';
const UPLOAD_URL = 'https://storage.example.com/upload';

const videoFixture = {
  id: VIDEO_ID,
  title: 'Sample Video',
  originalName: 'sample-video.mp4',
  originalKey: ORIGINAL_KEY,
  mimeType: 'video/mp4',
  sizeBytes: BigInt(1024),
  status: 'UPLOADING',
};

const queuedVideoFixture = {
  ...videoFixture,
  status: 'QUEUED',
};

const uploadedVideoFixture = {
  ...videoFixture,
  status: 'UPLOADED',
};

const validMetadata = {
  contentLength: 1024,
  contentType: 'video/mp4',
  eTag: '"sample-etag"',
};

describe('videoService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQueueForProcessing.mockReset();
  });

  describe('createVideo', () => {
    it('should create a video with a server-generated original key', async () => {
      mockCreate.mockResolvedValue(videoFixture);

      const input = {
        title: 'Sample Video',
        originalName: 'sample-video.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 1024,
      };

      const result = await createVideo(input, USER_ID);

      expect(mockCreate).toHaveBeenCalledOnce();

      expect(mockCreate).toHaveBeenCalledWith({
        ...input,
        originalKey: expect.stringMatching(/^original\/.+$/),
        userId: USER_ID,
      });

      expect(result).toEqual(videoFixture);
    });
  });

  describe('createVideoUploadUrl', () => {
    it('should generate an upload URL for an existing UPLOADING video', async () => {
      mockFindById.mockResolvedValue(videoFixture);
      mockGenerateUploadUrl.mockResolvedValue(UPLOAD_URL);

      const result = await createVideoUploadUrl(VIDEO_ID, USER_ID);

      expect(mockFindById).toHaveBeenCalledWith(VIDEO_ID, USER_ID);

      expect(mockGenerateUploadUrl).toHaveBeenCalledWith({
        key: ORIGINAL_KEY,
        contentType: 'video/mp4',
        expiresIn: 900,
      });

      expect(result).toEqual({
        videoId: VIDEO_ID,
        uploadUrl: UPLOAD_URL,
        expiresIn: 900,
        objectKey: ORIGINAL_KEY,
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
        },
      });
    });

    it('should throw VIDEO_NOT_FOUND when the video does not exist', async () => {
      mockFindById.mockResolvedValue(null);

      await expect(createVideoUploadUrl(VIDEO_ID, USER_ID)).rejects.toMatchObject({
        message: 'Video not found',
        statusCode: 404,
        code: 'VIDEO_NOT_FOUND',
      });

      expect(mockGenerateUploadUrl).not.toHaveBeenCalled();
    });

    it('should throw VIDEO_NOT_AVAILABLE_FOR_UPLOAD when the video is not UPLOADING', async () => {
      mockFindById.mockResolvedValue(uploadedVideoFixture);

      await expect(createVideoUploadUrl(VIDEO_ID, USER_ID)).rejects.toMatchObject({
        message: 'Video is not available for upload',
        statusCode: 409,
        code: 'VIDEO_NOT_AVAILABLE_FOR_UPLOAD',
      });

      expect(mockGenerateUploadUrl).not.toHaveBeenCalled();
    });
  });

  describe('completeVideoUpload', () => {
    it('should complete an upload after validating object metadata', async () => {
      mockFindById.mockResolvedValueOnce(videoFixture).mockResolvedValueOnce(uploadedVideoFixture);

      mockGetObjectMetadata.mockResolvedValue(validMetadata);
      mockMarkUploadedIfUploading.mockResolvedValue({ count: 1 });
      mockQueueForProcessing.mockResolvedValue(queuedVideoFixture);

      const result = await completeVideoUpload(VIDEO_ID, USER_ID);

      expect(mockMarkUploadedIfUploading).toHaveBeenCalledWith(VIDEO_ID, USER_ID);
      expect(mockFindById).toHaveBeenCalledWith(VIDEO_ID, USER_ID);
      expect(mockFindById).toHaveBeenCalledTimes(2);
      expect(result).toEqual(queuedVideoFixture);
    });

    it('should throw VIDEO_NOT_FOUND when the video does not exist', async () => {
      mockFindById.mockResolvedValue(null);

      await expect(completeVideoUpload(VIDEO_ID, USER_ID)).rejects.toMatchObject({
        message: 'Video not found',
        statusCode: 404,
        code: 'VIDEO_NOT_FOUND',
      });

      expect(mockGetObjectMetadata).not.toHaveBeenCalled();
    });

    it('should queue the video when it is already UPLOADED', async () => {
      mockFindById.mockResolvedValue(uploadedVideoFixture);
      mockQueueForProcessing.mockResolvedValue(queuedVideoFixture);

      const result = await completeVideoUpload(VIDEO_ID, USER_ID);

      expect(result).toEqual(queuedVideoFixture);
      expect(mockGetObjectMetadata).not.toHaveBeenCalled();
      expect(mockMarkUploadedIfUploading).not.toHaveBeenCalled();
      expect(mockQueueForProcessing).toHaveBeenCalledWith(VIDEO_ID, USER_ID);
      expect(mockFindById).toHaveBeenCalledOnce();
    });

    it('should return the existing video when it is already PROCESSING', async () => {
      const processingVideo = {
        ...videoFixture,
        status: 'PROCESSING',
      };

      mockFindById.mockResolvedValue(processingVideo);

      const result = await completeVideoUpload(VIDEO_ID, USER_ID);

      expect(result).toEqual(processingVideo);
      expect(mockGetObjectMetadata).not.toHaveBeenCalled();
      expect(mockQueueForProcessing).not.toHaveBeenCalled();
    });

    it('should throw UPLOADED_OBJECT_NOT_FOUND when the object does not exist', async () => {
      mockFindById.mockResolvedValue(videoFixture);
      mockGetObjectMetadata.mockResolvedValue(null);

      await expect(completeVideoUpload(VIDEO_ID, USER_ID)).rejects.toMatchObject({
        message: 'Uploaded object not found',
        statusCode: 409,
        code: 'UPLOADED_OBJECT_NOT_FOUND',
      });

      expect(mockMarkUploadedIfUploading).not.toHaveBeenCalled();
    });

    it('should throw UPLOADED_OBJECT_SIZE_UNAVAILABLE when content length is missing', async () => {
      mockFindById.mockResolvedValue(videoFixture);

      mockGetObjectMetadata.mockResolvedValue({
        ...validMetadata,
        contentLength: undefined,
      });

      await expect(completeVideoUpload(VIDEO_ID, USER_ID)).rejects.toMatchObject({
        message: 'Uploaded object size is unavailable',
        statusCode: 422,
        code: 'UPLOADED_OBJECT_SIZE_UNAVAILABLE',
      });

      expect(mockMarkUploadedIfUploading).not.toHaveBeenCalled();
    });

    it('should throw UPLOADED_OBJECT_SIZE_MISMATCH when file sizes differ', async () => {
      mockFindById.mockResolvedValue(videoFixture);

      mockGetObjectMetadata.mockResolvedValue({
        ...validMetadata,
        contentLength: 2048,
      });

      await expect(completeVideoUpload(VIDEO_ID, USER_ID)).rejects.toMatchObject({
        message: 'Uploaded file size does not match',
        statusCode: 422,
        code: 'UPLOADED_OBJECT_SIZE_MISMATCH',
      });

      expect(mockMarkUploadedIfUploading).not.toHaveBeenCalled();
    });

    it('should throw UPLOADED_OBJECT_CONTENT_TYPE_MISMATCH when content type differs', async () => {
      mockFindById.mockResolvedValue(videoFixture);

      mockGetObjectMetadata.mockResolvedValue({
        ...validMetadata,
        contentType: 'video/webm',
      });

      await expect(completeVideoUpload(VIDEO_ID, USER_ID)).rejects.toMatchObject({
        message: 'Uploaded file content type does not match',
        statusCode: 422,
        code: 'UPLOADED_OBJECT_CONTENT_TYPE_MISMATCH',
      });

      expect(mockMarkUploadedIfUploading).not.toHaveBeenCalled();
    });

    it('should accept content types with different casing', async () => {
      mockFindById.mockResolvedValueOnce(videoFixture).mockResolvedValueOnce(uploadedVideoFixture);

      mockGetObjectMetadata.mockResolvedValue({
        ...validMetadata,
        contentType: 'VIDEO/MP4',
      });

      mockMarkUploadedIfUploading.mockResolvedValue({ count: 1 });
      mockQueueForProcessing.mockResolvedValue(queuedVideoFixture);

      const result = await completeVideoUpload(VIDEO_ID, USER_ID);

      expect(result).toEqual(queuedVideoFixture);
      expect(mockMarkUploadedIfUploading).toHaveBeenCalledWith(VIDEO_ID, USER_ID);
      expect(mockQueueForProcessing).toHaveBeenCalledWith(VIDEO_ID, USER_ID);
    });

    it('should throw VIDEO_NOT_FOUND when the video disappears after updating', async () => {
      mockFindById.mockResolvedValueOnce(videoFixture).mockResolvedValueOnce(null);

      mockGetObjectMetadata.mockResolvedValue(validMetadata);
      mockMarkUploadedIfUploading.mockResolvedValue({ count: 1 });

      await expect(completeVideoUpload(VIDEO_ID, USER_ID)).rejects.toMatchObject({
        message: 'Video not found',
        statusCode: 404,
        code: 'VIDEO_NOT_FOUND',
      });
    });

    it('should throw VIDEO_COMPLETION_FAILED when the conditional update does not complete the upload', async () => {
      mockFindById.mockResolvedValueOnce(videoFixture).mockResolvedValueOnce(videoFixture);

      mockGetObjectMetadata.mockResolvedValue(validMetadata);
      mockMarkUploadedIfUploading.mockResolvedValue({ count: 0 });

      await expect(completeVideoUpload(VIDEO_ID, USER_ID)).rejects.toMatchObject({
        message: 'Video completion failed',
        statusCode: 409,
        code: 'VIDEO_COMPLETION_FAILED',
      });
    });
  });
});
