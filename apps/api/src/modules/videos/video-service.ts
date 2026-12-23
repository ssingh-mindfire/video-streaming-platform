import { randomUUID } from 'node:crypto';

import { generateUploadUrl, getObjectMetadata } from '../../services/storage-service.js';

import type { CreateVideoInput } from './video-validation.js';
import { videoRepository } from './video-repository.js';
import { AppError } from '../../errors/app-error.js';

const UPLOAD_URL_EXPIRY_SECONDS = 900;

export const createVideo = async (data: CreateVideoInput, userId: string) => {
  // Generate the object key on the server.
  const originalKey = `original/${randomUUID()}`;

  return videoRepository.create({
    ...data,
    originalKey,
    userId,
  });
};

export async function createVideoUploadUrl(videoId: string, userId: string) {
  const video = await videoRepository.findById(videoId, userId);

  if (!video) {
    throw new AppError('Video not found', 404, 'VIDEO_NOT_FOUND');
  }
  if (video.status !== 'UPLOADING') {
    throw new AppError('Video is not available for upload', 409, 'VIDEO_NOT_AVAILABLE_FOR_UPLOAD');
  }
  const uploadUrl = await generateUploadUrl({
    key: video.originalKey,
    contentType: video.mimeType,
    expiresIn: UPLOAD_URL_EXPIRY_SECONDS,
  });

  return {
    videoId: video.id,
    uploadUrl,
    expiresIn: UPLOAD_URL_EXPIRY_SECONDS,
    objectKey: video.originalKey,
    method: 'PUT' as const,
    headers: {
      'Content-Type': video.mimeType,
    },
  };
}

export async function completeVideoUpload(videoId: string, userId: string) {
  let video = await videoRepository.findById(videoId, userId);

  if (!video) {
    throw new AppError('Video not found', 404, 'VIDEO_NOT_FOUND');
  }

  // Step 1: Verify the uploaded object before marking it UPLOADED.
  if (video.status === 'UPLOADING') {
    const metadata = await getObjectMetadata(video.originalKey);

    if (!metadata) {
      throw new AppError('Uploaded object not found', 409, 'UPLOADED_OBJECT_NOT_FOUND');
    }

    if (metadata.contentLength === undefined) {
      throw new AppError(
        'Uploaded object size is unavailable',
        422,
        'UPLOADED_OBJECT_SIZE_UNAVAILABLE',
      );
    }

    if (BigInt(metadata.contentLength) !== video.sizeBytes) {
      throw new AppError('Uploaded file size does not match', 422, 'UPLOADED_OBJECT_SIZE_MISMATCH');
    }

    if (
      !metadata.contentType ||
      metadata.contentType.toLowerCase() !== video.mimeType.toLowerCase()
    ) {
      throw new AppError(
        'Uploaded file content type does not match',
        422,
        'UPLOADED_OBJECT_CONTENT_TYPE_MISMATCH',
      );
    }

    const updateResult = await videoRepository.markUploadedIfUploading(videoId, userId);

    video = await videoRepository.findById(videoId, userId);

    if (!video) {
      throw new AppError('Video not found', 404, 'VIDEO_NOT_FOUND');
    }

    if (updateResult.count === 0 && video.status === 'UPLOADING') {
      throw new AppError('Video completion failed', 409, 'VIDEO_COMPLETION_FAILED');
    }
  }

  // Step 2: Schedule processing only after upload verification.
  if (video.status === 'UPLOADED') {
    const queuedVideo = await videoRepository.queueForProcessing(videoId, userId);

    if (!queuedVideo) {
      throw new AppError('Video not found', 404, 'VIDEO_NOT_FOUND');
    }

    return queuedVideo;
  }

  // Idempotency: processing has already been scheduled or finished.
  if (['QUEUED', 'PROCESSING', 'COMPLETE', 'FAILED'].includes(video.status)) {
    return video;
  }

  throw new AppError(
    'Video is not available for completion',
    409,
    'VIDEO_NOT_AVAILABLE_FOR_COMPLETION',
  );
}

export async function listVideos(userId: string, role: string) {
  return videoRepository.list(userId, role);
}

export async function retryVideo(videoId: string, userId: string, role: string) {
  return videoRepository.retryFailedVideo(videoId, userId, role);
}
