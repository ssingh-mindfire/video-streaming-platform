import { spawn } from 'node:child_process';

export async function generateThumbnail(
  inputPath: string,
  outputPath: string,
  durationSeconds: number,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    throw signal.reason;
  }

  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new Error('Invalid video duration for thumbnail generation');
  }

  const timestamp = durationSeconds * 0.1;

  return new Promise((resolve, reject) => {
    const args = [
      '-v',
      'error',
      '-ss',
      String(timestamp),
      '-i',
      inputPath,
      '-frames:v',
      '1',
      '-q:v',
      '2',
      '-y',
      outputPath,
    ];

    const child = spawn('ffmpeg', args, {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    });

    let stderr = '';
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener('abort', handleAbort);
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const handleAbort = () => {
      if (!settled) {
        child.kill();
      }
    };

    signal?.addEventListener('abort', handleAbort, { once: true });

    child.stderr.setEncoding('utf8');

    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });

    child.on('error', (error) => {
      fail(error);
    });

    child.on('close', (code) => {
      if (settled) return;

      if (signal?.aborted) {
        fail(
          signal.reason instanceof Error
            ? signal.reason
            : new Error('Thumbnail generation aborted'),
        );
        return;
      }

      if (code !== 0) {
        fail(new Error(`FFmpeg thumbnail generation failed: ${stderr || `Exit code ${code}`}`));
        return;
      }

      succeed();
    });
  });
}
