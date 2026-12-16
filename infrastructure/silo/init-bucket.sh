
#!/bin/sh

set -eu

: "${S3_BUCKET:?S3_BUCKET is required}"
: "${S3_TEST_BUCKET:?S3_TEST_BUCKET is required}"
: "${S3_ENDPOINT:?S3_ENDPOINT is required}"

MAX_ATTEMPTS=30
ERROR_FILE=/tmp/s3-error

create_bucket() {
  BUCKET="$1"
  ATTEMPT=1

  echo "Initializing S3 bucket: ${BUCKET}"

  while [ "$ATTEMPT" -le "$MAX_ATTEMPTS" ]; do
    if aws s3api create-bucket \
      --bucket "$BUCKET" \
      --endpoint-url "$S3_ENDPOINT" \
      2>"$ERROR_FILE"; then
      echo "Bucket '${BUCKET}' created successfully."
      return 0
    fi

    if grep -q "BucketAlreadyOwnedByYou" "$ERROR_FILE"; then
      echo "Bucket '${BUCKET}' already exists and is owned by us."
      return 0
    fi

    if grep -qE "InvalidAccessKeyId|SignatureDoesNotMatch|AccessDenied" "$ERROR_FILE"; then
      echo "Bucket initialization failed due to an authentication or permission error:"
      cat "$ERROR_FILE"
      return 1
    fi

    echo "Bucket initialization attempt ${ATTEMPT}/${MAX_ATTEMPTS} failed:"
    cat "$ERROR_FILE"

    ATTEMPT=$((ATTEMPT + 1))
    sleep 2
  done

  echo "Failed to initialize bucket '${BUCKET}' after ${MAX_ATTEMPTS} attempts."
  return 1
}

create_bucket "$S3_BUCKET"
create_bucket "$S3_TEST_BUCKET"

echo "S3 bucket initialization completed successfully."
