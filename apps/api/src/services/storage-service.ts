import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { s3Client } from '../config/storage.js';

const bucketName = process.env.S3_BUCKET;

if (!bucketName) {
  throw new Error('S3_BUCKET environment variable is required');
}

interface IGenerateUploadUrlInput {
  key: string;
  contentType: string;
  expiresIn?: number;
}

export interface IObjectMetadata {
  contentLength: number | undefined;
  contentType: string | undefined;
  eTag: string | undefined;
}

export async function generateUploadUrl({
  key,
  contentType,
  expiresIn = 900,
}: IGenerateUploadUrlInput): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    ContentType: contentType,
  });

  return getSignedUrl(s3Client, command, { expiresIn });
}

export async function getObjectMetadata(key: string): Promise<IObjectMetadata | null> {
  try {
    const response = await s3Client.send(
      new HeadObjectCommand({
        Bucket: bucketName,
        Key: key,
      }),
    );

    return {
      contentLength: response.ContentLength,
      contentType: response.ContentType,
      eTag: response.ETag,
    };
  } catch (error: unknown) {
    const isNotFound =
      typeof error === 'object' &&
      error !== null &&
      (('$metadata' in error &&
        typeof error.$metadata === 'object' &&
        error.$metadata !== null &&
        'httpStatusCode' in error.$metadata &&
        error.$metadata.httpStatusCode === 404) ||
        ('name' in error && (error.name === 'NotFound' || error.name === 'NoSuchKey')));

    if (isNotFound) {
      return null;
    }

    throw error;
  }
}

export async function deleteObject(key: string): Promise<void> {
  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: key,
    }),
  );
}
