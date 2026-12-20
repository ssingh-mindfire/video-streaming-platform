import amqp from 'amqplib';

export async function createRabbitMQConnections() {
  const rabbitmqURL = process.env.RABBITMQ_URL;

  if (!rabbitmqURL) {
    throw new Error('RABBITMQ_URL environment variable is not configured');
  }

  const connection = await amqp.connect(rabbitmqURL);
  const channel = await connection.createConfirmChannel();

  return {
    connection,
    channel,
  };
}
