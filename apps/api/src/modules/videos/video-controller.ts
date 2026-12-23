import type { Request, Response } from 'express';

import { createVideoSchema, videoIdSchema } from './video-validation.js';

import {
  completeVideoUpload,
  createVideo,
  createVideoUploadUrl,
  listVideos,
  retryVideo,
} from './video-service.js';
import { AppError } from '../../errors/app-error.js';

function getAuthenticatedUserId(req: Request): string {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  return req.user.id;
}

export async function createVideoController(req: Request, res: Response) {
  const input = createVideoSchema.parse(req.body);

  const userId = getAuthenticatedUserId(req);

  const video = await createVideo(input, userId);

  return res.created(
    {
      ...video,
      sizeBytes: video.sizeBytes.toString(),
    },
    'Video created successfully',
  );
}

export async function createUploadUrlController(req: Request, res: Response) {
  const { id } = videoIdSchema.parse(req.params);
  const userId = getAuthenticatedUserId(req);

  const result = await createVideoUploadUrl(id, userId);

  return res.ok(result, 'Upload URL generated successfully');
}

export async function completeVideoUploadController(req: Request, res: Response) {
  const { id } = videoIdSchema.parse(req.params);

  const userId = getAuthenticatedUserId(req);

  const video = await completeVideoUpload(id, userId);

  return res.ok(
    {
      ...video,
      sizeBytes: video.sizeBytes.toString(),
    },
    'Video upload completed successfully',
  );
}

export async function listVideosController(req: Request, res: Response) {
  const userId = getAuthenticatedUserId(req);
  const role = req.user!.role;

  const videos = await listVideos(userId, role);

  return res.ok(
    videos.map((video) => ({
      ...video,
      sizeBytes: video.sizeBytes.toString(),
    })),
    'Videos fetched successfully',
  );
}

export async function retryVideoController(req: Request, res: Response) {
  const { id } = videoIdSchema.parse(req.params);

  const userId = getAuthenticatedUserId(req);
  const role = req.user!.role;

  const result = await retryVideo(id, userId, role);

  return res.ok(result, 'Video retry scheduled successfully');
}
