import { S3Client } from '@aws-sdk/client-s3';

const { S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY, S3_FORCE_PATH_STYLE } = process.env;

if (!S3_REGION) {
  throw new Error('S3_REGION environment variable is required');
}

if (!S3_ACCESS_KEY || !S3_SECRET_KEY) {
  throw new Error('S3 credentials are required');
}

export const s3Client = new S3Client({
  region: S3_REGION,
  ...(S3_ENDPOINT && { endpoint: S3_ENDPOINT }),
  credentials: {
    accessKeyId: S3_ACCESS_KEY,
    secretAccessKey: S3_SECRET_KEY,
  },
  forcePathStyle: S3_FORCE_PATH_STYLE === 'true',
});
