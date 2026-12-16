import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import app from '../../../../src/app.js';
import {
  createTestVideo,
  deleteTestVideo,
  findTestVideo,
} from '../../../helpers/video-test-helper.js';
import { uploadTestObject, deleteTestObject } from '../../../helpers/storage-test-helper.js';

describe('POST /api/videos', () => {
  let videoId: string | undefined;

  afterEach(async () => {
    if (!videoId) return;

    await deleteTestVideo(videoId);
    videoId = undefined;
  });

  it('should create a video and persist it in the database', async () => {
    const title = `Integration test video ${randomUUID()}`;

    const input = {
      title: title,
      originalName: 'sample-video.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 1024,
    };

    const response = await request(app).post('/api/videos').send(input).expect(201);

    videoId = response.body.data.id;

    expect(response.body).toMatchObject({
      success: true,
      message: 'Video created successfully',
      data: {
        title: title,
        originalName: input.originalName,
        status: 'UPLOADING',
        sizeBytes: '1024',
      },
    });

    const savedVideo = await findTestVideo(response.body.data.id);

    expect(savedVideo).not.toBeNull();

    expect(savedVideo).toMatchObject({
      title: title,
      originalName: input.originalName,
      mimeType: input.mimeType,
      sizeBytes: BigInt(input.sizeBytes),
      status: 'UPLOADING',
    });

    expect(savedVideo?.originalKey).toMatch(/^original\/.+$/);
  });

  it('should reject an invalid request body', async () => {
    const response = await request(app)
      .post('/api/videos')
      .send({
        title: '',
        originalName: 'sample-video.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 1024,
      })
      .expect(400);

    expect(response.body.success).toBe(false);
  });
});

describe('POST /api/videos/:id/upload-url', () => {
  let videoId: string | undefined;

  afterEach(async () => {
    if (!videoId) return;

    await deleteTestVideo(videoId);

    videoId = undefined;
  });

  it('should generate a presigned upload URL for an existing video', async () => {
    const video = await createTestVideo();
    videoId = video.id;

    const response = await request(app).post(`/api/videos/${video.id}/upload-url`).expect(200);

    expect(response.body).toMatchObject({
      success: true,
      message: 'Upload URL generated successfully',
      data: {
        videoId: video.id,
        expiresIn: 900,
        objectKey: video.originalKey,
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
        },
      },
    });

    const uploadUrl = new URL(response.body.data.uploadUrl);

    expect(uploadUrl.protocol).toBe('http:');
    expect(uploadUrl.searchParams.has('X-Amz-Signature')).toBe(true);
    expect(uploadUrl.searchParams.has('X-Amz-Credential')).toBe(true);
    expect(uploadUrl.searchParams.get('X-Amz-Expires')).toBe('900');
  });

  it('should return 404 when the video does not exist', async () => {
    const response = await request(app).post(`/api/videos/${randomUUID()}/upload-url`).expect(404);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VIDEO_NOT_FOUND',
        message: 'Video not found',
      },
    });
  });

  it('should return 409 when the video is not in UPLOADING status', async () => {
    const video = await createTestVideo({ status: 'UPLOADED' });

    const response = await request(app).post(`/api/videos/${video.id}/upload-url`).expect(409);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VIDEO_NOT_AVAILABLE_FOR_UPLOAD',
        message: 'Video is not available for upload',
      },
    });
  });

  it('should reject an invalid video ID', async () => {
    const response = await request(app).post('/api/videos/invalid-uuid/upload-url').expect(400);

    expect(response.body.success).toBe(false);
  });
});

describe('POST /api/videos/:id/complete', () => {
  let videoId: string | undefined;
  let objectKey: string | undefined;

  afterEach(async () => {
    if (objectKey) {
      await deleteTestObject(objectKey);

      objectKey = undefined;
    }

    if (videoId) {
      await deleteTestVideo(videoId);

      videoId = undefined;
    }
  });

  it('should complete an upload and update the video status', async () => {
    const video = await createTestVideo({
      title: `Upload completion test ${randomUUID()}`,
      originalName: 'sample-video.mp4',
      originalKey: `original/${randomUUID()}`,
      mimeType: 'video/mp4',
      sizeBytes: 1024,
      status: 'UPLOADING',
    });

    videoId = video.id;
    objectKey = video.originalKey;

    await uploadTestObject({ key: video.originalKey });

    const response = await request(app).post(`/api/videos/${video.id}/complete`).expect(200);

    expect(response.body).toMatchObject({
      success: true,
      message: 'Video upload completed successfully',
      data: {
        id: video.id,
        status: 'UPLOADED',
        sizeBytes: '1024',
      },
    });

    const savedVideo = await findTestVideo(videoId);

    expect(savedVideo?.status).toBe('UPLOADED');
  });

  it('should reject an invalid video ID', async () => {
    const response = await request(app).post('/api/videos/invalid-uuid/complete').expect(400);

    expect(response.body.success).toBe(false);
  });

  it('should return 404 when the video does not exist', async () => {
    const response = await request(app).post(`/api/videos/${randomUUID()}/complete`).expect(404);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VIDEO_NOT_FOUND',
      },
    });
  });

  it('should return 409 when the uploaded object does not exist', async () => {
    const video = await createTestVideo();

    const response = await request(app).post(`/api/videos/${video.id}/complete`).expect(409);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'UPLOADED_OBJECT_NOT_FOUND',
      },
    });

    const savedVideo = await findTestVideo(video.id);

    expect(savedVideo?.status).toBe('UPLOADING');
  });

  it('should return 422 when the uploaded object size does not match', async () => {
    const video = await createTestVideo();

    await uploadTestObject({
      key: video.originalKey,
      contentType: 'video/mp4',
      body: Buffer.alloc(512),
    });

    const response = await request(app).post(`/api/videos/${video.id}/complete`).expect(422);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'UPLOADED_OBJECT_SIZE_MISMATCH',
      },
    });

    const savedVideo = await findTestVideo(video.id);

    expect(savedVideo?.status).toBe('UPLOADING');
  });

  it('should return 422 when the uploaded object content type does not match', async () => {
    const video = await createTestVideo();

    await uploadTestObject({
      key: video.originalKey,
      contentType: 'video/webm',
      body: Buffer.alloc(1024),
    });

    const response = await request(app).post(`/api/videos/${video.id}/complete`).expect(422);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'UPLOADED_OBJECT_CONTENT_TYPE_MISMATCH',
      },
    });
  });

  it('should return the existing video when upload completion is repeated', async () => {
    const video = await createTestVideo();

    await uploadTestObject({ key: video.originalKey });

    await request(app).post(`/api/videos/${video.id}/complete`).expect(200);

    const repeatedResponse = await request(app)
      .post(`/api/videos/${video.id}/complete`)
      .expect(200);

    expect(repeatedResponse.body).toMatchObject({
      success: true,
      data: {
        id: video.id,
        status: 'UPLOADED',
        sizeBytes: '1024',
      },
    });
  });

  it('should handle concurrent upload completion requests successfully', async () => {
    const video = await createTestVideo();

    await uploadTestObject({ key: video.originalKey });

    const [firstResponse, secondResponse] = await Promise.all([
      request(app).post(`/api/videos/${video.id}/complete`).expect(200),

      request(app).post(`/api/videos/${video.id}/complete`).expect(200),
    ]);

    expect(firstResponse.body).toMatchObject({
      success: true,
      data: {
        id: video.id,
        status: 'UPLOADED',
        sizeBytes: '1024',
      },
    });

    expect(secondResponse.body).toMatchObject({
      success: true,
      data: {
        id: video.id,
        status: 'UPLOADED',
        sizeBytes: '1024',
      },
    });

    const savedVideo = await findTestVideo(video.id);

    expect(savedVideo?.status).toBe('UPLOADED');
  });
});
