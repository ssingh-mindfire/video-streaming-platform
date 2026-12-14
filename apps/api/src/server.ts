import type { Server } from 'node:http';

import app from './app.js';
import { prisma } from './config/database.js';
import { logger } from './config/logger.js';

const PORT = Number(process.env.API_PORT) || 4000;

const server: Server = app.listen(PORT, () => {
  logger.info({ port: PORT }, 'Video Streaming API started successfully');
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutdown signal received');

  server.close(async (error) => {
    if (error) {
      logger.error({ err: error }, 'Error closing HTTP server');
      process.exitCode = 1;
    }

    try {
      await prisma.$disconnect();
      logger.info('Database connection closed successfully');
    } catch (disconnectError) {
      logger.error({ err: disconnectError }, 'Failed to close database connection');
      process.exitCode = 1;
    }

    logger.info('API shutdown completed');
  });
}

process.on('SIGINT', () => {
  logger.info('SIGINT received');
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM received');
  void shutdown('SIGTERM');
});
