import type { ConfirmChannel } from 'amqplib';

import {
  claimOutboxEvents,
  markOutboxEventPublished,
  releaseOutboxEvent,
} from '../repositories/outbox-repository.js';

import { publishToQueue } from './rabbitmq-publisher-service.js';
import { logger } from '../config/logger.js';

const BATCH_SIZE = 10;
const LEASE_SECONDS = 60;
const MAX_RETRY_DELAY_SECONDS = 300;

function getRetryDelay(attempts: number): number {
  return Math.min(5 * 2 ** (attempts - 1), MAX_RETRY_DELAY_SECONDS);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isVideoProcessingMessage(payload: unknown): payload is { videoId: string; jobId: string } {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }

  const message = payload as Record<string, unknown>;

  return typeof message.videoId === 'string' && typeof message.jobId === 'string';
}

export async function processOutboxBatch(
  channel: ConfirmChannel,
  publisherId: string,
): Promise<void> {
  const events = await claimOutboxEvents({
    publisherId,
    batchSize: BATCH_SIZE,
    leaseSeconds: LEASE_SECONDS,
  });

  for (const event of events) {
    if (
      event.eventType !== 'VIDEO_PROCESSING_REQUESTED' ||
      !isVideoProcessingMessage(event.payload)
    ) {
      const released = await releaseOutboxEvent({
        eventId: event.id,
        lockToken: event.lockToken,
        errorMessage: 'Unsupported event type or invalid payload',
        retryDelaySeconds: MAX_RETRY_DELAY_SECONDS,
      });

      if (!released) {
        logger.warn(`Could not release invalid event ${event.id}`);
      }

      continue;
    }

    try {
      await publishToQueue(channel, event.payload);
    } catch (error) {
      const released = await releaseOutboxEvent({
        eventId: event.id,
        lockToken: event.lockToken,
        errorMessage: getErrorMessage(error),
        retryDelaySeconds: getRetryDelay(event.attempts),
      });

      if (!released) {
        logger.warn(`Could not release failed event ${event.id}`);
      }

      continue;
    }

    const published = await markOutboxEventPublished(event.id, event.lockToken);

    if (!published) {
      logger.warn(`Could not mark event ${event.id} as published`);
    }
  }
}
