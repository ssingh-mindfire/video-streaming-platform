import { prisma } from '@video-platform/database';

async function startWorker() {
  try {
    await prisma.$connect();

    console.log('Worker connected to PostgreSQL');
  } catch (error) {
    console.error('Failed to start worker:', error);
    await prisma.$disconnect();
    process.exitCode = 1;
  }
}

async function shutdown(signal: string) {
  console.log(`${signal} received. Shutting down worker...`);

  try {
    await prisma.$disconnect();
    console.log('Database connection closed');
    process.exitCode = 0;
  } catch (error) {
    console.error('Error during shutdown:', error);
    process.exitCode = 1;
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

void startWorker();
