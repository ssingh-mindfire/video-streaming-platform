import amqp, { type Channel, type ChannelModel } from 'amqplib';

export const QUEUE_NAME = 'video.processing';
export const DLQ_NAME = 'video.processing.dlq';

const PREFETCH_COUNT = 2;

export interface RabbitMQConnection {
  connection: ChannelModel;
  channel: Channel;
}

export async function createRabbitMQConnection(): Promise<RabbitMQConnection> {
  const rabbitmqURL = process.env.RABBITMQ_URL;

  if (!rabbitmqURL) {
    throw new Error('RABBITMQ_URL environment variable is not configured');
  }

  const connection = await amqp.connect(rabbitmqURL);

  try {
    const channel = await connection.createChannel();

    // Dead-letter queue must exist before the main queue.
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

    await channel.prefetch(PREFETCH_COUNT);

    return { connection, channel };
  } catch (error) {
    await connection.close();
    throw error;
  }
}
