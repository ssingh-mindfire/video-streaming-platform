import { spawn } from 'node:child_process';

export interface VideoMetadata {
  durationSeconds: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string | null;
  formatName: string;
  bitRate: number | null;
}

interface FFprobeOutput {
  streams?: Array<{
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
  }>;
  format?: {
    duration?: string;
    format_name?: string;
    bit_rate?: string;
  };
}

export async function extractVideoMetadata(
  filePath: string,
  signal?: AbortSignal,
): Promise<VideoMetadata> {
  if (signal?.aborted) {
    throw signal.reason;
  }

  return new Promise((resolve, reject) => {
    const args = [
      '-v',
      'error',
      '-show_entries',
      'format=duration,format_name,bit_rate:stream=codec_type,codec_name,width,height',
      '-of',
      'json',
      filePath,
    ];

    const process = spawn('ffprobe', args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener('abort', handleAbort);
    };

    const succeed = (metadata: VideoMetadata) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(metadata);
    };

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const handleAbort = () => {
      if (!settled) {
        process.kill();
      }
    };

    signal?.addEventListener('abort', handleAbort, { once: true });

    process.stdout.setEncoding('utf8');
    process.stderr.setEncoding('utf8');

    process.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });

    process.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });

    process.on('error', (error) => {
      fail(error);
    });

    process.on('close', (code) => {
      if (settled) return;

      if (signal?.aborted) {
        fail(
          signal.reason instanceof Error ? signal.reason : new Error('FFprobe execution aborted'),
        );
        return;
      }

      if (code !== 0) {
        fail(new Error(`FFprobe failed: ${stderr || `Exit code ${code}`}`));
        return;
      }

      try {
        const output = JSON.parse(stdout) as FFprobeOutput;

        const videoStream = output.streams?.find((stream) => stream.codec_type === 'video');

        const audioStream = output.streams?.find((stream) => stream.codec_type === 'audio');

        const duration = Number(output.format?.duration);
        const width = videoStream?.width;
        const height = videoStream?.height;

        if (
          !Number.isFinite(duration) ||
          duration <= 0 ||
          typeof width !== 'number' ||
          !Number.isInteger(width) ||
          typeof height !== 'number' ||
          !Number.isInteger(height) ||
          !videoStream?.codec_name ||
          !output.format?.format_name
        ) {
          throw new Error('Video metadata is incomplete or invalid');
        }

        succeed({
          durationSeconds: duration,
          width,
          height,
          videoCodec: videoStream.codec_name,
          audioCodec: audioStream?.codec_name ?? null,
          formatName: output.format.format_name,
          bitRate: output.format.bit_rate ? Number(output.format.bit_rate) : null,
        });
      } catch (error) {
        fail(error instanceof Error ? error : new Error('Failed to parse FFprobe output'));
      }
    });
  });
}
