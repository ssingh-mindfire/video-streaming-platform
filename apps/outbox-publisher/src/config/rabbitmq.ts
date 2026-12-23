import amqp from 'amqplib';

export const QUEUE_NAME = 'video.processing';
export const DLQ_NAME = 'video.processing.dlq';

export async function createRabbitMQConnections() {
  const rabbitmqURL = process.env.RABBITMQ_URL;

  if (!rabbitmqURL) {
    throw new Error('RABBITMQ_URL environment variable is not configured');
  }

  const connection = await amqp.connect(rabbitmqURL);

  try {
    const channel = await connection.createConfirmChannel();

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

    return { connection, channel };
  } catch (error) {
    await connection.close();
    throw error;
  }
}
