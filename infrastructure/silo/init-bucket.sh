
#!/bin/sh

set -eu

: "${S3_BUCKET:?S3_BUCKET is required}"
: "${S3_ENDPOINT:?S3_ENDPOINT is required}"

MAX_ATTEMPTS=30
ATTEMPT=1
ERROR_FILE=/tmp/s3-error

echo "Initializing S3 bucket: ${S3_BUCKET}"

while [ "$ATTEMPT" -le "$MAX_ATTEMPTS" ]; do
  if aws s3api create-bucket \
    --bucket "$S3_BUCKET" \
    --endpoint-url "$S3_ENDPOINT" \
    2>"$ERROR_FILE"; then
    echo "Bucket '${S3_BUCKET}' created successfully."
    exit 0
  fi

  if grep -q "BucketAlreadyOwnedByYou" "$ERROR_FILE"; then
    echo "Bucket '${S3_BUCKET}' already exists and is owned by us."
    exit 0
  fi

  if grep -qE "InvalidAccessKeyId|SignatureDoesNotMatch|AccessDenied" "$ERROR_FILE"; then
    echo "Bucket initialization failed due to an authentication or permission error:"
    cat "$ERROR_FILE"
    exit 1
  fi

  echo "Bucket initialization attempt ${ATTEMPT}/${MAX_ATTEMPTS} failed:"
  cat "$ERROR_FILE"

  ATTEMPT=$((ATTEMPT + 1))
  sleep 2
done

echo "Failed to initialize bucket '${S3_BUCKET}' after ${MAX_ATTEMPTS} attempts."
exit 1
