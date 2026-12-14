import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { s3Client } from '../config/storage.js';
import { generateUploadUrl, getObjectMetadata, deleteObject } from '../services/storage-service.js';

async function testUpload() {
  const key = `test/${randomUUID()}.txt`;

  try {
    // Generate a presigned URL
    const uploadUrl = await generateUploadUrl({
      key,
      contentType: 'text/plain',
    });

    console.log('Presigned URL generated successfully', uploadUrl);

    // Upload a test object using the S3 SDK
    await s3Client.send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: key,
        Body: 'Storage service integration test',
        ContentType: 'text/plain',
      }),
    );

    console.log('Test object uploaded successfully');

    // Verify object exists
    const exists = await getObjectMetadata(key);
    console.log('Object exists:', exists);

    // Clean up test object
    await deleteObject(key);
    console.log('Test object deleted successfully');
  } catch (error) {
    console.error('Storage service test failed:', error);
    process.exitCode = 1;
  } finally {
    s3Client.destroy();
  }
}

void testUpload();
