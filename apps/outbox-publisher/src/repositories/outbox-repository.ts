import { prisma } from '../config/database.js';

export interface ClaimedOutboxEvent {
  id: string;
  aggregateId: string;
  eventType: string;
  payload: unknown;
  attempts: number;
  lockedBy: string;
  lockToken: string;
}

interface ClaimOutboxEventsInput {
  publisherId: string;
  batchSize: number;
  leaseSeconds: number;
}

export async function claimOutboxEvents({
  publisherId,
  batchSize,
  leaseSeconds,
}: ClaimOutboxEventsInput): Promise<ClaimedOutboxEvent[]> {
  return prisma.$queryRaw<ClaimedOutboxEvent[]>`
    WITH eligible_events AS (
      SELECT id
      FROM outbox_events
      WHERE published_at IS NULL
        AND available_at <= NOW()
        AND (
          locked_at IS NULL
          OR locked_at < NOW() - make_interval(secs => ${leaseSeconds})
        )
      ORDER BY created_at ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE outbox_events AS event
    SET
      locked_at = NOW(),
      locked_by = ${publisherId},
      lock_token = gen_random_uuid(),
      attempts = event.attempts + 1
    FROM eligible_events
    WHERE event.id = eligible_events.id
    RETURNING
      event.id,
      event.aggregate_id AS "aggregateId",
      event.event_type AS "eventType",
      event.payload,
      event.attempts,
      event.locked_by AS "lockedBy",
      event.lock_token AS "lockToken"
  `;
}

export async function markOutboxEventPublished(
  eventId: string,
  lockToken: string,
): Promise<boolean> {
  const result = await prisma.$executeRaw`
    UPDATE outbox_events
    SET
      published_at = NOW(),
      locked_at = NULL,
      locked_by = NULL,
      lock_token = NULL,
      last_error = NULL
    WHERE id = ${eventId}::uuid
      AND lock_token = ${lockToken}::uuid
      AND published_at IS NULL
  `;

  return result === 1;
}

interface ReleaseOutboxEventInput {
  eventId: string;
  lockToken: string;
  errorMessage: string;
  retryDelaySeconds: number;
}

export async function releaseOutboxEvent({
  eventId,
  lockToken,
  errorMessage,
  retryDelaySeconds,
}: ReleaseOutboxEventInput): Promise<boolean> {
  const result = await prisma.$executeRaw`
    UPDATE outbox_events
    SET
      available_at = NOW() + make_interval(secs => ${retryDelaySeconds}),
      locked_at = NULL,
      locked_by = NULL,
      lock_token = NULL,
      last_error = ${errorMessage}
    WHERE id = ${eventId}::uuid
      AND lock_token = ${lockToken}::uuid
      AND published_at IS NULL
  `;

  return result === 1;
}
