import { logger } from '../config/logger.js';
import { renewJobLease } from '../repository/job-lease-repository.js';

const HEARTBEAT_INTERVAL_MS = 20_000;

export interface JobHeartbeatInput {
  jobId: string;
  workerId: string;
  lockToken: string;
}

export function startJobHeartbeat(input: JobHeartbeatInput) {
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let renewalInProgress = false;

  const ownershipLost = new Promise<void>((resolve) => {
    const loseOwnership = () => {
      if (stopped) return;

      stopped = true;

      if (timer) {
        clearInterval(timer);
      }

      logger.error({ jobId: input.jobId, workerId: input.workerId }, 'Worker lost job ownership');

      resolve();
    };

    timer = setInterval(async () => {
      if (renewalInProgress || stopped) return;

      renewalInProgress = true;

      try {
        const renewed = await renewJobLease(input);

        if (!renewed) {
          loseOwnership();
        }
      } catch (error) {
        logger.error({ err: error, jobId: input.jobId }, 'Failed to renew job lease');

        // Do not immediately declare ownership lost on a transient
        // database error. The next heartbeat can retry, but the
        // worker must stop before its last confirmed lease expires.
      } finally {
        renewalInProgress = false;
      }
    }, HEARTBEAT_INTERVAL_MS);
  });

  return {
    ownershipLost,

    stop() {
      stopped = true;

      if (timer) {
        clearInterval(timer);
        timer = undefined;
      }
    },
  };
}
