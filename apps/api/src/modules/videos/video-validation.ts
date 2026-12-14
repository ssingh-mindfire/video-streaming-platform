import { z } from 'zod';

const allowedMimeTypes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska'];

export const createVideoSchema = z.object({
  title: z.string().trim().min(1).max(200),
  originalName: z.string().trim().min(1).max(250),
  mimeType: z.enum(allowedMimeTypes as [string, ...string[]]),
  sizeBytes: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const videoIdSchema = z.object({
  id: z.uuid(),
});

export type CreateVideoInput = z.infer<typeof createVideoSchema>;
