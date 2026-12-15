import type { Request, Response } from 'express';

import { createVideoSchema, videoIdSchema } from './video-validation.js';

import { completeVideoUpload, createVideo, createVideoUploadUrl } from './video-service.js';

export async function createVideoController(req: Request, res: Response) {
  const input = createVideoSchema.parse(req.body);

  const video = await createVideo(input);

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

  const result = await createVideoUploadUrl(id);

  return res.ok(result, 'Upload URL generated successfully');
}

export async function completeVideoUploadController(req: Request, res: Response) {
  const { id } = videoIdSchema.parse(req.params);

  const video = await completeVideoUpload(id);

  return res.ok(
    {
      ...video,
      sizeBytes: video.sizeBytes.toString(),
    },
    'Video upload completed successfully',
  );
}
