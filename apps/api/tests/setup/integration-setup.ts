import { afterAll, beforeAll } from 'vitest';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL is required for integration tests');
}

const databaseName = new URL(databaseUrl).pathname.slice(1);

if (databaseName !== 'video_platform_test') {
  throw new Error('Integration tests must use the dedicated video_platform_test database');
}

let disconnectDatabase: (() => Promise<void>) | undefined;

beforeAll(async () => {
  const { prisma } = await import('../../src/config/database.js');

  await prisma.$connect();

  disconnectDatabase = () => prisma.$disconnect();
});

afterAll(async () => {
  await disconnectDatabase?.();
});
