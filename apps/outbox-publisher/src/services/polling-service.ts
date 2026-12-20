import type { ConfirmChannel } from 'amqplib';
import { processOutboxBatch } from './outbox-publisher-service.js';
import { logger } from '../config/logger.js';

const POLLING_INTERVAL_MS = 5000;

const sleep = (ms: number): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};

export async function startPolling(
  channel: ConfirmChannel,
  publisherId: string,
  signal: AbortSignal,
): Promise<void> {
  while (!signal.aborted) {
    try {
      await processOutboxBatch(channel, publisherId);
    } catch (error) {
      console.error('Outbox batch processing failed:', error);
    }

    if (signal.aborted) {
      break;
    }
    await sleep(POLLING_INTERVAL_MS);
  }
  logger.info('Outbox polling stopped.');
}
