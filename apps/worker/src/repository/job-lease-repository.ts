import { prisma, ProcessingStatus } from '@video-platform/database';

const LEASE_DURATION_SECONDS = 60;

export interface RenewJobLeaseInput {
  jobId: string;
  workerId: string;
  lockToken: string;
}

export async function renewJobLease(input: RenewJobLeaseInput): Promise<boolean> {
  const updatedRows = await prisma.$executeRaw`
    UPDATE processing_jobs
    SET
      heartbeat_at = NOW(),
      lease_expires_at = NOW() +
        (${LEASE_DURATION_SECONDS} * INTERVAL '1 second'),
      updated_at = NOW()
    WHERE
      id = ${input.jobId}::uuid
      AND worker_id = ${input.workerId}
      AND lock_token = ${input.lockToken}::uuid
      AND status = ${ProcessingStatus.PROCESSING}::"ProcessingStatus"
      AND lease_expires_at > NOW()
  `;

  return updatedRows === 1;
}
