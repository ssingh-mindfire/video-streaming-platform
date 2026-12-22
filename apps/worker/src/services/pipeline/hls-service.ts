import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';

export interface HlsRendition {
  width: number;
  height: number;
  bandwidth: number;
  playlistPath: string;
}

export async function generateHls(
  inputPath: string,
  outputDir: string,
  signal?: AbortSignal,
): Promise<string> {
  if (signal?.aborted) {
    throw signal.reason;
  }

  await mkdir(outputDir, { recursive: true });

  const playlistPath = join(outputDir, 'index.m3u8');
  const segmentPattern = join(outputDir, 'segment_%03d.ts');

  return new Promise((resolve, reject) => {
    const args = [
      '-v',
      'error',
      '-i',
      inputPath,
      '-c',
      'copy',
      '-f',
      'hls',
      '-hls_time',
      '6',
      '-hls_playlist_type',
      'vod',
      '-hls_flags',
      'independent_segments',
      '-hls_segment_filename',
      segmentPattern,
      '-y',
      playlistPath,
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
      resolve(playlistPath);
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

    child.on('error', fail);

    child.on('close', (code) => {
      if (settled) return;

      if (signal?.aborted) {
        fail(signal.reason instanceof Error ? signal.reason : new Error('HLS generation aborted'));
        return;
      }

      if (code !== 0) {
        fail(new Error(`FFmpeg HLS generation failed: ${stderr || `Exit code ${code}`}`));
        return;
      }

      succeed();
    });
  });
}

export async function createMasterPlaylist(
  outputPath: string,
  renditions: HlsRendition[],
): Promise<string> {
  if (renditions.length === 0) {
    throw new Error('At least one HLS rendition is required');
  }

  for (const rendition of renditions) {
    if (
      !Number.isInteger(rendition.width) ||
      rendition.width <= 0 ||
      !Number.isInteger(rendition.height) ||
      rendition.height <= 0 ||
      !Number.isFinite(rendition.bandwidth) ||
      rendition.bandwidth <= 0 ||
      !rendition.playlistPath
    ) {
      throw new Error('Invalid HLS rendition configuration');
    }
  }

  const sortedRenditions = [...renditions].sort((a, b) => b.height - a.height);

  const playlistContent = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    ...sortedRenditions.flatMap((rendition) => [
      `#EXT-X-STREAM-INF:BANDWIDTH=${Math.ceil(rendition.bandwidth)},RESOLUTION=${rendition.width}x${rendition.height}`,
      rendition.playlistPath,
    ]),
    '',
  ].join('\n');

  await writeFile(outputPath, playlistContent, 'utf8');

  return outputPath;
}
