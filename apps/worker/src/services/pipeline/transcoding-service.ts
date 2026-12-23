import { spawn } from 'node:child_process';

const SUPPORTED_RESOLUTIONS = [1080, 720, 480, 360];

export function getTargetResolutions(sourceHeight: number): number[] {
  if (!Number.isInteger(sourceHeight) || sourceHeight <= 0) {
    throw new Error('Source video height must be a positive integer');
  }

  const resolutions = SUPPORTED_RESOLUTIONS.filter((resolution) => resolution <= sourceHeight);

  // For videos below our lowest supported resolution,
  // generate one rendition at the source's native height.
  if (resolutions.length === 0) {
    return [sourceHeight];
  }

  return resolutions;
}

export async function transcodeVideo(
  inputPath: string,
  outputPath: string,
  targetHeight: number,
  sourceHeight: number,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    throw signal.reason;
  }

  if (!Number.isInteger(targetHeight) || targetHeight <= 0 || targetHeight > sourceHeight) {
    throw new Error('Invalid target resolution for source video');
  }

  return new Promise((resolve, reject) => {
    const args = [
      '-v',
      'error',
      '-i',
      inputPath,
      '-vf',
      `scale=-2:${targetHeight}:flags=lanczos`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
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
          signal.reason instanceof Error ? signal.reason : new Error('Video transcoding aborted'),
        );
        return;
      }

      if (code !== 0) {
        fail(new Error(`FFmpeg transcoding failed: ${stderr || `Exit code ${code}`}`));
        return;
      }

      succeed();
    });
  });
}
