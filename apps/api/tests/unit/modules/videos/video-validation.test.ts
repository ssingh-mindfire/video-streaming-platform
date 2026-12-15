import { describe, it, expect } from 'vitest';

import {
  videoIdSchema,
  createVideoSchema,
  type CreateVideoInput,
} from '../../../../src/modules/videos/video-validation.js';

const validVideoInput: CreateVideoInput = {
  title: 'Sample Video',
  originalName: 'sample-video.mp4',
  mimeType: 'video/mp4',
  sizeBytes: 1024,
};

describe('createVideoSchema', () => {
  describe('valid input', () => {
    it('should accept valid video input', () => {
      const result = createVideoSchema.safeParse(validVideoInput);

      expect(result.success).toBe(true);
    });

    it.each(['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska'])(
      'should accept supported MIME type %S',
      (mimeType) => {
        const result = createVideoSchema.safeParse({
          ...validVideoInput,
          mimeType,
        });

        expect(result.success).toBe(true);
      },
    );

    it('should trim whitespace from title and original filename', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        title: '  Sample Video  ',
        originalName: '  sample-video.mp4  ',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.title).toBe('Sample Video');
        expect(result.data.originalName).toBe('sample-video.mp4');
      }
    });

    it('should accept maximum allowed title length', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        title: 'a'.repeat(200),
      });

      expect(result.success).toBe(true);
    });

    it('should accept maximum allowed filename length', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        originalName: 'a'.repeat(250),
      });

      expect(result.success).toBe(true);
    });

    it('should accept maximum safe integer as file size', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        sizeBytes: Number.MAX_SAFE_INTEGER,
      });

      expect(result.success).toBe(true);
    });
  });

  describe('invalid input', () => {
    it('should reject an empty title', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        title: '',
      });

      expect(result.success).toBe(false);
    });

    it('should reject a whitespace-only title', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        title: '   ',
      });

      expect(result.success).toBe(false);
    });

    it('should reject a title exceeding 200 characters', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        title: 'a'.repeat(201),
      });

      expect(result.success).toBe(false);
    });

    it('should reject an empty original filename', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        originalName: '',
      });

      expect(result.success).toBe(false);
    });

    it('should reject a filename exceeding 250 characters', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        originalName: 'a'.repeat(251),
      });

      expect(result.success).toBe(false);
    });

    it('should reject an unsupported MIME type', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        mimeType: 'application/pdf',
      });

      expect(result.success).toBe(false);
    });

    it.each([0, -1, -100])('should reject invalid file size: %s', (sizeBytes) => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        sizeBytes,
      });

      expect(result.success).toBe(false);
    });

    it('should reject decimal file size', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        sizeBytes: 1024.5,
      });

      expect(result.success).toBe(false);
    });

    it('should reject file size exceeding maximum safe integer', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        sizeBytes: Number.MAX_SAFE_INTEGER + 1,
      });

      expect(result.success).toBe(false);
    });

    it('should reject a string value for file size', () => {
      const result = createVideoSchema.safeParse({
        ...validVideoInput,
        sizeBytes: '1024',
      });

      expect(result.success).toBe(false);
    });

    it('should reject missing required fields', () => {
      const result = createVideoSchema.safeParse({});

      expect(result.success).toBe(false);
    });
  });
});

describe('videoIdSchema', () => {
  it('should accept a valid UUID', () => {
    const sampleUUID = crypto.randomUUID();
    const result = videoIdSchema.safeParse({
      id: sampleUUID,
    });

    expect(result.success).toBe(true);
  });

  it('should reject an invalid UUID', () => {
    const result = videoIdSchema.safeParse({
      id: 'invalid-id',
    });

    expect(result.success).toBe(false);
  });

  it('should reject a missing ID', () => {
    const result = videoIdSchema.safeParse({});

    expect(result.success).toBe(false);
  });
});
