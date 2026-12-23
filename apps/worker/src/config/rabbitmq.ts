import amqp, { type Channel, type ChannelModel } from 'amqplib';

const QUEUE_NAME = 'video.processing';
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

    await channel.assertQueue(QUEUE_NAME, {
      durable: true,
    });

    await channel.prefetch(PREFETCH_COUNT);

    return {
      connection,
      channel,
    };
  } catch (error) {
    await connection.close();
    throw error;
  }
}

export { QUEUE_NAME };
