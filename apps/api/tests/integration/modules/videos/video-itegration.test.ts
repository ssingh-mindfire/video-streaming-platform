import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import app from '../../../../src/app.js';
import {
  createTestVideo,
  deleteTestVideo,
  deleteTestUser,
  findTestVideo,
} from '../../../helpers/video-test-helper.js';

import { uploadTestObject, deleteTestObject } from '../../../helpers/storage-test-helper.js';

async function createAuthenticatedUser() {
  const credentials = {
    name: 'Video Integration User',
    email: `video-test-${randomUUID()}@example.com`,
    password: 'TestPassword123!',
  };

  const registerResponse = await request(app)
    .post('/api/auth/register')
    .send(credentials)
    .expect(201);

  const loginResponse = await request(app)
    .post('/api/auth/login')
    .send({
      email: credentials.email,
      password: credentials.password,
    })
    .expect(200);

  return {
    userId: registerResponse.body.data.id,
    accessToken: loginResponse.body.data.accessToken,
  };
}

describe('POST /api/videos', () => {
  let videoId: string | undefined;
  let userId: string | undefined;
  let accessToken: string;

  beforeEach(async () => {
    const user = await createAuthenticatedUser();
    userId = user.userId;
    accessToken = user.accessToken;
  });

  afterEach(async () => {
    if (videoId) {
      await deleteTestVideo(videoId);
      videoId = undefined;
    }

    if (userId) {
      await deleteTestUser(userId);
      userId = undefined;
    }
  });

  it('should create a video and persist it in the database', async () => {
    const title = `Integration test video ${randomUUID()}`;

    const input = {
      title,
      originalName: 'sample-video.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 1024,
    };

    const response = await request(app)
      .post('/api/videos')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(input)
      .expect(201);

    videoId = response.body.data.id;

    expect(response.body).toMatchObject({
      success: true,
      message: 'Video created successfully',
      data: {
        title,
        originalName: input.originalName,
        status: 'UPLOADING',
        sizeBytes: '1024',
      },
    });

    const savedVideo = await findTestVideo(videoId as string);

    expect(savedVideo).not.toBeNull();

    expect(savedVideo).toMatchObject({
      title,
      originalName: input.originalName,
      mimeType: input.mimeType,
      sizeBytes: BigInt(input.sizeBytes),
      status: 'UPLOADING',
      userId,
    });

    expect(savedVideo?.originalKey).toMatch(/^original\/.+$/);
  });

  it('should reject an invalid request body', async () => {
    const response = await request(app)
      .post('/api/videos')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: '',
        originalName: 'sample-video.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 1024,
      })
      .expect(400);

    expect(response.body.success).toBe(false);
  });

  it('should reject requests without authentication', async () => {
    const response = await request(app)
      .post('/api/videos')
      .send({
        title: 'Unauthenticated video',
        originalName: 'sample-video.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 1024,
      })
      .expect(401);

    expect(response.body.success).toBe(false);
  });
});

describe('POST /api/videos/:id/upload-url', () => {
  let videoId: string | undefined;

  let userId: string;
  let accessToken: string;

  let otherUserId: string | undefined;
  let otherAccessToken: string | undefined;

  beforeEach(async () => {
    const user = await createAuthenticatedUser();

    userId = user.userId;
    accessToken = user.accessToken;
  });

  afterEach(async () => {
    if (videoId) {
      await deleteTestVideo(videoId);
      videoId = undefined;
    }

    if (otherUserId) {
      await deleteTestUser(otherUserId);
      otherUserId = undefined;
      otherAccessToken = undefined;
    }

    if (userId) {
      await deleteTestUser(userId);
      userId = '';
    }
  });

  it('should generate a presigned upload URL for an existing video', async () => {
    const video = await createTestVideo({ userId });
    videoId = video.id;

    const response = await request(app)
      .post(`/api/videos/${video.id}/upload-url`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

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
    const response = await request(app)
      .post(`/api/videos/${randomUUID()}/upload-url`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(404);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VIDEO_NOT_FOUND',
        message: 'Video not found',
      },
    });
  });

  it('should return 409 when the video is not in UPLOADING status', async () => {
    const video = await createTestVideo({
      userId,
      status: 'UPLOADED',
    });

    videoId = video.id;

    const response = await request(app)
      .post(`/api/videos/${video.id}/upload-url`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(409);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VIDEO_NOT_AVAILABLE_FOR_UPLOAD',
        message: 'Video is not available for upload',
      },
    });
  });

  it('should reject an invalid video ID', async () => {
    const response = await request(app)
      .post('/api/videos/invalid-uuid/upload-url')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(400);

    expect(response.body.success).toBe(false);
  });

  it('should return 404 when another user tries to access the video', async () => {
    const video = await createTestVideo({ userId });
    videoId = video.id;

    const otherUser = await createAuthenticatedUser();

    otherUserId = otherUser.userId;
    otherAccessToken = otherUser.accessToken;

    const response = await request(app)
      .post(`/api/videos/${video.id}/upload-url`)
      .set('Authorization', `Bearer ${otherAccessToken}`)
      .expect(404);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VIDEO_NOT_FOUND',
        message: 'Video not found',
      },
    });
  });
});

describe('POST /api/videos/:id/complete', () => {
  let videoId: string | undefined;
  let objectKey: string | undefined;

  let userId: string;
  let accessToken: string;

  let otherUserId: string | undefined;
  let otherAccessToken: string | undefined;

  beforeEach(async () => {
    const user = await createAuthenticatedUser();

    userId = user.userId;
    accessToken = user.accessToken;
  });

  afterEach(async () => {
    if (objectKey) {
      await deleteTestObject(objectKey);
      objectKey = undefined;
    }

    if (videoId) {
      await deleteTestVideo(videoId);
      videoId = undefined;
    }

    if (otherUserId) {
      await deleteTestUser(otherUserId);
      otherUserId = undefined;
      otherAccessToken = undefined;
    }

    if (userId) {
      await deleteTestUser(userId);
      userId = '';
    }
  });

  it('should complete an upload and update the video status', async () => {
    const video = await createTestVideo({
      userId,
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

    const response = await request(app)
      .post(`/api/videos/${video.id}/complete`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      success: true,
      message: 'Video upload completed successfully',
      data: {
        id: video.id,
        status: 'UPLOADED',
        sizeBytes: '1024',
      },
    });

    const savedVideo = await findTestVideo(video.id);

    expect(savedVideo?.status).toBe('UPLOADED');
  });

  it('should reject an invalid video ID', async () => {
    const response = await request(app)
      .post('/api/videos/invalid-uuid/complete')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(400);

    expect(response.body.success).toBe(false);
  });

  it('should return 404 when the video does not exist', async () => {
    const response = await request(app)
      .post(`/api/videos/${randomUUID()}/complete`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(404);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VIDEO_NOT_FOUND',
      },
    });
  });

  it('should return 409 when the uploaded object does not exist', async () => {
    const video = await createTestVideo({ userId });
    videoId = video.id;

    const response = await request(app)
      .post(`/api/videos/${video.id}/complete`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(409);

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
    const video = await createTestVideo({ userId });
    videoId = video.id;
    objectKey = video.originalKey;

    await uploadTestObject({
      key: video.originalKey,
      contentType: 'video/mp4',
      body: Buffer.alloc(512),
    });

    const response = await request(app)
      .post(`/api/videos/${video.id}/complete`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(422);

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
    const video = await createTestVideo({ userId });
    videoId = video.id;
    objectKey = video.originalKey;

    await uploadTestObject({
      key: video.originalKey,
      contentType: 'video/webm',
      body: Buffer.alloc(1024),
    });

    const response = await request(app)
      .post(`/api/videos/${video.id}/complete`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(422);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'UPLOADED_OBJECT_CONTENT_TYPE_MISMATCH',
      },
    });
  });

  it('should return the existing video when upload completion is repeated', async () => {
    const video = await createTestVideo({ userId });
    videoId = video.id;
    objectKey = video.originalKey;

    await uploadTestObject({ key: video.originalKey });

    await request(app)
      .post(`/api/videos/${video.id}/complete`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const repeatedResponse = await request(app)
      .post(`/api/videos/${video.id}/complete`)
      .set('Authorization', `Bearer ${accessToken}`)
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
    const video = await createTestVideo({ userId });
    videoId = video.id;
    objectKey = video.originalKey;

    await uploadTestObject({ key: video.originalKey });

    const [firstResponse, secondResponse] = await Promise.all([
      request(app)
        .post(`/api/videos/${video.id}/complete`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200),

      request(app)
        .post(`/api/videos/${video.id}/complete`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200),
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

  it('should return 404 when another user tries to complete the video upload', async () => {
    const video = await createTestVideo({ userId });
    videoId = video.id;

    const otherUser = await createAuthenticatedUser();

    otherUserId = otherUser.userId;
    otherAccessToken = otherUser.accessToken;

    const response = await request(app)
      .post(`/api/videos/${video.id}/complete`)
      .set('Authorization', `Bearer ${otherAccessToken}`)
      .expect(404);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VIDEO_NOT_FOUND',
        message: 'Video not found',
      },
    });

    const savedVideo = await findTestVideo(video.id);

    expect(savedVideo?.status).toBe('UPLOADING');
  });

  it('should reject requests without authentication', async () => {
    const video = await createTestVideo({ userId });
    videoId = video.id;

    const response = await request(app).post(`/api/videos/${video.id}/complete`).expect(401);

    expect(response.body.success).toBe(false);
  });
});
