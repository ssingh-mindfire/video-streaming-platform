import 'dotenv/config';

import { CreateBucketCommand, HeadBucketCommand } from '@aws-sdk/client-s3';

import { s3Client } from '../config/storage.js';

const bucketName = process.env.S3_BUCKET;

async function createBucket() {
  if (!bucketName) {
    throw new Error('S3_BUCKET is not configured');
  }

  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: bucketName }));

    console.log(`Bucket "${bucketName}" already exists.`);
  } catch (error) {
    const statusCode = (error as { $metadata?: { httpStatusCode?: number } }).$metadata
      ?.httpStatusCode;

    if (statusCode !== 404) {
      throw error;
    }

    await s3Client.send(new CreateBucketCommand({ Bucket: bucketName }));

    console.log(`Bucket "${bucketName}" created successfully.`);
  } finally {
    s3Client.destroy();
  }
}

void createBucket().catch((error) => {
  console.error('Bucket initialization failed:', error);
  process.exitCode = 1;
});
