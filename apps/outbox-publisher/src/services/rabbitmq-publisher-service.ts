import type { ConfirmChannel } from 'amqplib';

const QUEUE_NAME = 'video.processing';
const DLQ_NAME = 'video.processing.dlq';

export interface VideoProcessingMessage {
  videoId: string;
  jobId: string;
}

export async function publishToQueue(channel: ConfirmChannel, message: VideoProcessingMessage) {
  await channel.assertQueue(DLQ_NAME, {
    durable: true,
  });

  await channel.assertQueue(QUEUE_NAME, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': '',
      'x-dead-letter-routing-key': DLQ_NAME,
    },
  });

  await new Promise<void>((resolve, reject) => {
    channel.sendToQueue(
      QUEUE_NAME,
      Buffer.from(JSON.stringify(message)),
      {
        persistent: true,
        contentType: 'application/json',
        messageId: message.jobId,
        type: 'VIDEO_PROCESSING_REQUESTED',
      },
      (error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      },
    );
  });
}
