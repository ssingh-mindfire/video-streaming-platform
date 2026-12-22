import { logger } from '../config/logger.js';
import { renewJobLease, type RenewJobLeaseInput } from '../repository/job-lease-repository.js';

const HEARTBEAT_INTERVAL_MS = 20_000;

// Stop conservatively before the actual 60-second lease expires.
const LEASE_SAFETY_TIMEOUT_MS = 55_000;

interface JobHeartbeat {
  ownershipLost: Promise<void>;
  stop: () => void;
}

export function startJobHeartbeat(input: RenewJobLeaseInput): JobHeartbeat {
  let stopped = false;

  let heartbeatTimer: ReturnType<typeof setTimeout>;
  let leaseSafetyTimer: ReturnType<typeof setTimeout>;

  let resolveOwnershipLost!: () => void;

  const ownershipLost = new Promise<void>((resolve) => {
    resolveOwnershipLost = resolve;
  });

  function stop(): void {
    if (stopped) return;

    stopped = true;

    clearTimeout(heartbeatTimer);
    clearTimeout(leaseSafetyTimer);
  }

  function markOwnershipLost(reason: string): void {
    if (stopped) return;

    logger.error(
      {
        jobId: input.jobId,
        workerId: input.workerId,
        reason,
      },
      'Worker lost processing job ownership',
    );

    stop();
    resolveOwnershipLost();
  }

  function resetLeaseSafetyTimer(): void {
    clearTimeout(leaseSafetyTimer);

    leaseSafetyTimer = setTimeout(() => {
      markOwnershipLost('Lease renewal could not be confirmed before safety deadline');
    }, LEASE_SAFETY_TIMEOUT_MS);
  }

  async function renewHeartbeat(): Promise<void> {
    if (stopped) return;

    try {
      const renewed = await renewJobLease(input);

      if (!renewed) {
        markOwnershipLost('Database rejected lease renewal');
        return;
      }

      logger.debug({ jobId: input.jobId }, 'Processing job lease renewed');

      resetLeaseSafetyTimer();
    } catch (error) {
      logger.error(
        { err: error, jobId: input.jobId },
        'Failed to renew processing job lease; will retry',
      );
    }

    if (!stopped) {
      heartbeatTimer = setTimeout(() => {
        void renewHeartbeat();
      }, HEARTBEAT_INTERVAL_MS);
    }
  }

  resetLeaseSafetyTimer();

  heartbeatTimer = setTimeout(() => {
    void renewHeartbeat();
  }, HEARTBEAT_INTERVAL_MS);

  return {
    ownershipLost,
    stop,
  };
}
