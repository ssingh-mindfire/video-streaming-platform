import { readdir } from 'node:fs/promises';
import { extname, join, relative, posix } from 'node:path';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

import { createReadStream, createWriteStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

import { s3Client } from '../config/storage.js';

const bucketName = process.env.S3_BUCKET;

if (!bucketName) {
  throw new Error('S3_BUCKET environment variable is required');
}

interface UploadObjectInput {
  key: string;
  filePath: string;
  contentType: string;
  signal?: AbortSignal | undefined;
}

export async function downloadObject(key: string, destinationPath: string, signal?: AbortSignal) {
  const response = await s3Client.send(
    new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    }),
    signal ? { abortSignal: signal } : {},
  );

  if (!response) {
    throw new Error(`Object body is empty: ${key}`);
  }

  await pipeline(
    response.Body as NodeJS.ReadableStream,
    createWriteStream(destinationPath),
    ...(signal ? [{ signal }] : []),
  );
}

function getContentType(filePath: string): string {
  const extension = extname(filePath).toLowerCase();

  const contentTypes: Record<string, string> = {
    '.m3u8': 'application/vnd.apple.mpegurl',
    '.ts': 'video/mp2t',
    '.mp4': 'video/mp4',
    '.jpg': 'image/jpeg',
  };

  const contentType = contentTypes[extension];

  if (!contentType) {
    throw new Error(`Unsupported upload file type: ${extension}`);
  }

  return contentType;
}

export async function uploadObject({
  key,
  filePath,
  contentType,
  signal,
}: UploadObjectInput): Promise<void> {
  if (signal?.aborted) {
    throw signal.reason;
  }

  const fileStats = await stat(filePath);

  if (!fileStats.isFile() || fileStats.size === 0) {
    throw new Error(`Invalid or empty upload file: ${filePath}`);
  }

  const fileStream = createReadStream(filePath);

  try {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: fileStream,
        ContentType: contentType,
        ContentLength: fileStats.size,
      }),
      signal ? { abortSignal: signal } : {},
    );
  } finally {
    fileStream.destroy();
  }
}

export async function uploadDirectory(
  directoryPath: string,
  objectPrefix: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const uploadedKeys: string[] = [];

  async function uploadRecursively(currentDirectory: string): Promise<void> {
    if (signal?.aborted) {
      throw signal.reason;
    }

    const entries = await readdir(currentDirectory, {
      withFileTypes: true,
    });

    for (const entry of entries) {
      if (signal?.aborted) {
        throw signal.reason;
      }

      const localPath = join(currentDirectory, entry.name);

      if (entry.isDirectory()) {
        await uploadRecursively(localPath);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const relativePath = relative(directoryPath, localPath).replace(/\\/g, '/');

      const objectKey = posix.join(objectPrefix, relativePath);

      await uploadObject({
        key: objectKey,
        filePath: localPath,
        contentType: getContentType(localPath),
        signal,
      });

      uploadedKeys.push(objectKey);
    }
  }

  await uploadRecursively(directoryPath);

  return uploadedKeys;
}
