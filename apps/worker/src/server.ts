import { prisma } from '@video-platform/database';

import { logger } from './config/logger.js';
import { createRabbitMQConnection } from './config/rabbitmq.js';
import { startVideoProcessingConsumer } from './consumers/video-processing-consumer.js';
import { recoverExpiredProcessingJobs } from './repository/job-recovery-repository.js';

import { randomUUID } from 'node:crypto';

const workerId = `video-worker-${randomUUID()}`;

async function startWorker(): Promise<void> {
  let rabbitmq: Awaited<ReturnType<typeof createRabbitMQConnection>> | undefined;
  let isShuttingDown = false;

  try {
    await prisma.$connect();
    logger.info('Worker connected to PostgreSQL');

    // Recover jobs left in PROCESSING after a worker crash or restart.
    const recoveredJobs = await recoverExpiredProcessingJobs();

    logger.info({ recoveredJobs }, 'Expired processing jobs recovery completed');

    rabbitmq = await createRabbitMQConnection();
    logger.info('Worker connected to RabbitMQ');

    await startVideoProcessingConsumer(rabbitmq.channel, workerId);

    logger.info('Video Processing Worker started');

    const shutdown = async (signal: string): Promise<void> => {
      if (isShuttingDown) return;

      isShuttingDown = true;
      logger.info(`${signal} received. Shutting down worker...`);

      try {
        if (rabbitmq) {
          await rabbitmq.channel.close();
          await rabbitmq.connection.close();
        }

        await prisma.$disconnect();

        logger.info('Worker stopped successfully');
        process.exitCode = 0;
      } catch (error) {
        logger.error({ err: error }, 'Error during worker shutdown');
        process.exitCode = 1;
      }
    };

    process.once('SIGINT', () => void shutdown('SIGINT'));
    process.once('SIGTERM', () => void shutdown('SIGTERM'));
  } catch (error) {
    logger.error({ err: error }, 'Failed to start Worker');

    if (rabbitmq) {
      await rabbitmq.connection.close().catch(() => undefined);
    }

    await prisma.$disconnect();
    process.exitCode = 1;
  }
}

void startWorker();
