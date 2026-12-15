
#!/bin/sh

set -eu

: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"
: "${POSTGRES_TEST_DB:?POSTGRES_TEST_DB is required}"

export PGPASSWORD="$POSTGRES_PASSWORD"

echo "Checking test database: ${POSTGRES_TEST_DB}"

DATABASE_EXISTS=$(
  psql \
    --host=postgres \
    --port=5432 \
    --username="$POSTGRES_USER" \
    --dbname=postgres \
    --tuples-only \
    --no-align \
    --command="SELECT 1 FROM pg_database WHERE datname = '${POSTGRES_TEST_DB}'"
)

if [ "$DATABASE_EXISTS" = "1" ]; then
  echo "Test database '${POSTGRES_TEST_DB}' already exists."
else
  echo "Creating test database '${POSTGRES_TEST_DB}'..."

  createdb \
    --host=postgres \
    --port=5432 \
    --username="$POSTGRES_USER" \
    --maintenance-db=postgres \
    --owner="$POSTGRES_USER" \
    "$POSTGRES_TEST_DB"

  echo "Test database '${POSTGRES_TEST_DB}' created successfully."
fi
