
#!/bin/sh

set -eu

: "${RABBITMQ_USER:?RABBITMQ_USER is required}"
: "${RABBITMQ_PASSWORD:?RABBITMQ_PASSWORD is required}"
: "${RABBITMQ_TEST_VHOST:?RABBITMQ_TEST_VHOST is required}"

echo "Initializing RabbitMQ test virtual host: ${RABBITMQ_TEST_VHOST}"

rabbitmqctl await_startup

if rabbitmqctl list_vhosts name --silent | grep -Fxq "$RABBITMQ_TEST_VHOST"; then
  echo "Virtual host '${RABBITMQ_TEST_VHOST}' already exists."
else
  rabbitmqctl add_vhost "$RABBITMQ_TEST_VHOST"
  echo "Virtual host '${RABBITMQ_TEST_VHOST}' created successfully."
fi

rabbitmqctl set_permissions \
  -p "$RABBITMQ_TEST_VHOST" \
  "$RABBITMQ_USER" \
  ".*" \
  ".*" \
  ".*"

echo "Permissions configured for '${RABBITMQ_USER}'."
echo "RabbitMQ test initialization completed successfully."
