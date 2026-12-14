import type { Request, Response } from 'express';

import { createVideoSchema, videoIdSchema } from './video-validation.js';

import { completeVideoUpload, createVideo, createVideoUploadUrl } from './video-service.js';

export async function createVideoController(req: Request, res: Response) {
  const input = createVideoSchema.parse(req.body);

  const video = await createVideo(input);

  return res.status(201).json({
    message: 'Video record created successfully',
    data: video,
  });
}

export async function createUploadUrlController(req: Request, res: Response) {
  const { id } = videoIdSchema.parse(req.params);

  const result = await createVideoUploadUrl(id);

  return res.status(200).json({
    message: 'Upload URL generated successfully',
    data: result,
  });
}

export async function completeVideoUploadController(req: Request, res: Response) {
  const { id } = videoIdSchema.parse(req.params);

  const video = await completeVideoUpload(id);

  return res.status(200).json({
    success: true,
    message: 'Video upload completed successfully',
    data: {
      ...video,
      sizeBytes: video.sizeBytes.toString(),
    },
  });
}
