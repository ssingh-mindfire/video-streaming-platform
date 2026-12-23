import { readFile, stat } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { extractVideoMetadata } from './metadata-service.js';

export interface ValidateMp4Input {
  filePath: string;
  expectedHeight: number;
  signal?: AbortSignal;
}

export async function validateMp4Output({
  filePath,
  expectedHeight,
  signal,
}: ValidateMp4Input): Promise<void> {
  if (signal?.aborted) {
    throw signal.reason;
  }

  if (!Number.isInteger(expectedHeight) || expectedHeight <= 0) {
    throw new Error('Invalid expected video height');
  }

  // 1. Verify that the output file exists and is not empty.
  const fileStats = await stat(filePath);

  if (!fileStats.isFile() || fileStats.size === 0) {
    throw new Error(`Invalid or empty MP4 output: ${filePath}`);
  }

  // 2. Extract actual metadata using FFprobe.
  const metadata = await extractVideoMetadata(filePath, signal);

  // 3. Verify the generated resolution.
  if (metadata.height !== expectedHeight) {
    throw new Error(
      `Unexpected video height. Expected ${expectedHeight}p, received ${metadata.height}p`,
    );
  }

  // 4. Verify the video codec.
  if (metadata.videoCodec !== 'h264') {
    throw new Error(`Unexpected video codec: ${metadata.videoCodec}`);
  }

  // 5. Verify that the video has a valid duration.
  if (metadata.durationSeconds <= 0) {
    throw new Error('Invalid video duration');
  }
}

export async function validateHlsRendition(
  playlistPath: string,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    throw signal.reason;
  }

  // 1. Verify that the playlist exists and is not empty.
  const playlistStats = await stat(playlistPath);

  if (!playlistStats.isFile() || playlistStats.size === 0) {
    throw new Error(`Invalid or empty HLS playlist: ${playlistPath}`);
  }

  // 2. Read the playlist content.
  const playlistContent = await readFile(playlistPath, 'utf8');

  if (signal?.aborted) {
    throw signal.reason;
  }

  const lines = playlistContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  // 3. Verify the HLS playlist header.
  if (lines[0] !== '#EXTM3U') {
    throw new Error('Invalid HLS playlist header');
  }

  // 4. Verify that this is a completed VOD playlist.
  if (!lines.includes('#EXT-X-ENDLIST')) {
    throw new Error('HLS playlist is incomplete: ENDLIST is missing');
  }

  // 5. Extract segment references.
  const segmentPaths = lines.filter((line) => !line.startsWith('#'));

  if (segmentPaths.length === 0) {
    throw new Error('HLS playlist does not contain any segments');
  }

  const playlistDirectory = resolve(dirname(playlistPath));

  // 6. Verify every referenced segment.
  for (const segmentPath of segmentPaths) {
    if (signal?.aborted) {
      throw signal.reason;
    }

    if (isAbsolute(segmentPath)) {
      throw new Error(`Absolute HLS segment path is not allowed: ${segmentPath}`);
    }

    const resolvedSegmentPath = resolve(playlistDirectory, segmentPath);
    const relativeSegmentPath = relative(playlistDirectory, resolvedSegmentPath);

    if (
      relativeSegmentPath === '..' ||
      relativeSegmentPath.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)
    ) {
      throw new Error(`HLS segment path escapes playlist directory: ${segmentPath}`);
    }

    const segmentStats = await stat(resolvedSegmentPath);

    if (!segmentStats.isFile() || segmentStats.size === 0) {
      throw new Error(`Invalid or empty HLS segment: ${resolvedSegmentPath}`);
    }
  }
}

export async function validateMasterPlaylist(
  masterPlaylistPath: string,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    throw signal.reason;
  }

  // 1. Verify master playlist exists.
  const fileStats = await stat(masterPlaylistPath);

  if (!fileStats.isFile() || fileStats.size === 0) {
    throw new Error(`Invalid or empty master playlist: ${masterPlaylistPath}`);
  }

  // 2. Read playlist content.
  const content = await readFile(masterPlaylistPath, 'utf8');

  if (signal?.aborted) {
    throw signal.reason;
  }

  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines[0] !== '#EXTM3U') {
    throw new Error('Invalid master playlist header');
  }

  // 3. Find all stream declarations.
  const renditionPaths: string[] = [];

  for (let index = 0; index < lines.length; index++) {
    if (!lines[index]?.startsWith('#EXT-X-STREAM-INF:')) {
      continue;
    }

    const renditionPath = lines[index + 1];

    if (!renditionPath || renditionPath.startsWith('#')) {
      throw new Error('Master playlist contains an invalid rendition reference');
    }

    renditionPaths.push(renditionPath);
  }

  if (renditionPaths.length === 0) {
    throw new Error('Master playlist does not contain any renditions');
  }

  // 4. Resolve and validate every referenced media playlist.
  const masterDirectory = resolve(dirname(masterPlaylistPath));

  for (const renditionPath of renditionPaths) {
    if (signal?.aborted) {
      throw signal.reason;
    }

    if (isAbsolute(renditionPath)) {
      throw new Error(`Absolute rendition path is not allowed: ${renditionPath}`);
    }

    const resolvedPath = resolve(masterDirectory, renditionPath);
    const relativePath = relative(masterDirectory, resolvedPath);

    if (
      relativePath === '..' ||
      relativePath.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)
    ) {
      throw new Error(`Rendition path escapes master playlist directory: ${renditionPath}`);
    }

    await validateHlsRendition(resolvedPath, signal);
  }
}
