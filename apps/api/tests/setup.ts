process.env.NODE_ENV = 'test';

process.env.S3_REGION = 'us-east-1';
process.env.S3_ACCESS_KEY = 'test-access-key';
process.env.S3_SECRET_KEY = 'test-secret-key';
process.env.S3_BUCKET = 'test-videos';
process.env.DATABASE_URL = 'postgresql://ci_user:ci_password@localhost:5432/video_platform';
