import { validate as isUUID } from 'uuid';
import type { Channel, ConsumeMessage } from 'amqplib';

import { logger } from '../config/logger.js';
import { QUEUE_NAME } from '../config/rabbitmq.js';
import { claimProcessingJob } from '../repository/job-repository.js';
import { processClaimedJob } from '../services/job-orchestrator.js';

export interface VideoProcessingMessage {
  jobId: string;
  videoId: string;
}

function parseMessage(message: ConsumeMessage): VideoProcessingMessage | null {
  try {
    const payload: unknown = JSON.parse(message.content.toString());

    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('jobId' in payload) ||
      !('videoId' in payload) ||
      typeof payload.jobId !== 'string' ||
      typeof payload.videoId !== 'string' ||
      !isUUID(payload.jobId) ||
      !isUUID(payload.videoId)
    ) {
      return null;
    }

    return {
      jobId: payload.jobId,
      videoId: payload.videoId,
    };
  } catch {
    return null;
  }
}

export async function startVideoProcessingConsumer(
  channel: Channel,
  workerId: string,
): Promise<void> {
  await channel.consume(
    QUEUE_NAME,
    async (message) => {
      if (!message) {
        logger.warn('RabbitMQ consumer was cancelled by the broker');
        return;
      }

      const payload = parseMessage(message);

      if (!payload) {
        logger.error(
          { message: message.content.toString() },
          'Invalid message. Routing to dead-letter queue',
        );

        channel.nack(message, false, false);
        return;
      }

      try {
        const claimedJob = await claimProcessingJob({
          ...payload,
          workerId,
        });

        if (!claimedJob) {
          logger.info(payload, 'Job already claimed or not eligible for processing');
          channel.ack(message);
          return;
        }

        channel.ack(message);

        logger.info({ ...claimedJob }, 'Processing job successfully claimed');

        void processClaimedJob(claimedJob).catch((error) => {
          logger.error(
            {
              err: error,
              jobId: claimedJob.jobId,
              videoId: claimedJob.videoId,
            },
            'Unexpected error while orchestrating processing job',
          );
        });
      } catch (error) {
        logger.error(
          { err: error, ...payload },
          'Failed to claim processing job. Requeuing message',
        );

        channel.nack(message, false, true);
      }
    },
    { noAck: false },
  );

  logger.info(`Listening for messages on queue: ${QUEUE_NAME}`);
}
