import { randomUUID } from 'node:crypto';

import { prisma } from './config/database.js';
import { createRabbitMQConnections } from './config/rabbitmq.js';
import { startPolling } from './services/polling-service.js';

async function startServer(): Promise<void> {
  const publisherId = `outbox-publisher-${randomUUID()}`;
  const abortController = new AbortController();

  const { connection, channel } = await createRabbitMQConnections();

  console.info(`Outbox Publisher started: ${publisherId}`);

  const shutdown = async (signal: string): Promise<void> => {
    console.info(`${signal} received. Shutting down...`);

    abortController.abort();

    try {
      await pollingPromise;

      await channel.close();
      await connection.close();
      await prisma.$disconnect();

      console.info('Outbox Publisher stopped.');
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exitCode = 1;
    }
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  const pollingPromise = startPolling(channel, publisherId, abortController.signal);

  await pollingPromise;
}

startServer().catch(async (error: unknown) => {
  console.error('Failed to start Outbox Publisher:', error);
  await prisma.$disconnect();
  process.exit(1);
});
