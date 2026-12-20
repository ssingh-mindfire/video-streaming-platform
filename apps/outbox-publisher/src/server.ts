import { randomUUID } from 'node:crypto';

import { prisma } from './config/database.js';
import { createRabbitMQConnections } from './config/rabbitmq.js';
import { startPolling } from './services/polling-service.js';
import { logger } from './config/logger.js';

async function startServer(): Promise<void> {
  const publisherId = `outbox-publisher-${randomUUID()}`;
  const abortController = new AbortController();

  const { connection, channel } = await createRabbitMQConnections();

  logger.info(`Outbox Publisher started: ${publisherId}`);

  const shutdown = async (signal: string): Promise<void> => {
    logger.info(`${signal} received. Shutting down...`);

    abortController.abort();

    try {
      await pollingPromise;

      await channel.close();
      await connection.close();
      await prisma.$disconnect();

      logger.info('Outbox Publisher stopped.');
    } catch (error) {
      logger.error({ err: error }, 'Error during shutdown:');
      process.exitCode = 1;
    }
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  const pollingPromise = startPolling(channel, publisherId, abortController.signal);

  await pollingPromise;
}

startServer().catch(async (error: unknown) => {
  logger.error({ err: error }, 'Failed to start Outbox Publisher:');
  await prisma.$disconnect();
  process.exit(1);
});
