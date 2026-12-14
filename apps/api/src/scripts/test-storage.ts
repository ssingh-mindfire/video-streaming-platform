import 'dotenv/config';
import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { s3Client } from '../config/storage.js';

async function testStorage() {
  try {
    const result = await s3Client.send(new ListBucketsCommand({}));
    console.log('S3 connection successful!');
    console.log(
      'Available buckets:',
      result.Buckets?.map((bucket) => bucket.Name),
    );
  } catch (error) {
    console.error('S3 connection failed', error);
    process.exitCode = 1;
  } finally {
    s3Client.destroy();
  }
}

void testStorage();
