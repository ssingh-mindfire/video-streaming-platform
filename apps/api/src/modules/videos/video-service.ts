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
  const video = await videoRepository.findById(videoId, userId);

  if (!video) {
    throw new AppError('Video not found', 404, 'VIDEO_NOT_FOUND');
  }

  // Idempotency
  if (video.status === 'UPLOADED') {
    return video;
  }

  if (video.status !== 'UPLOADING') {
    throw new AppError(
      'Video is not available for completion',
      409,
      'VIDEO_NOT_AVAILABLE_FOR_COMPLETION',
    );
  }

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

  await videoRepository.markUploadedIfUploading(videoId, userId);

  const updatedVideo = await videoRepository.findById(videoId, userId);

  if (!updatedVideo) {
    throw new AppError('Video not found', 404, 'VIDEO_NOT_FOUND');
  }

  if (updatedVideo.status !== 'UPLOADED') {
    throw new AppError('Video completion failed', 409, 'VIDEO_COMPLETION_FAILED');
  }

  return updatedVideo;
}
