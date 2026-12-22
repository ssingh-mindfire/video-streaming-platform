import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';

export interface JobWorkspace {
  rootDir: string;
  sourcePath: string;
  thumbnailPath: string;
  renditionsDir: string;
  hlsDir: string;
}

export async function createJobWorkspace(jobId: string): Promise<JobWorkspace> {
  const rootDir = await mkdtemp(join(tmpdir(), `video-worker-${jobId}-`));

  const workspace: JobWorkspace = {
    rootDir,
    sourcePath: join(rootDir, 'source'),
    thumbnailPath: join(rootDir, 'thumbnail.jpeg'),
    renditionsDir: join(rootDir, 'rendition'),
    hlsDir: join(rootDir, 'hls'),
  };

  await mkdir(workspace.renditionsDir, { recursive: true });
  await mkdir(workspace.hlsDir, { recursive: true });

  return workspace;
}

export async function cleanupJobWorkspace(workspace: JobWorkspace): Promise<void> {
  await rm(workspace.rootDir, {
    recursive: true,
    force: true,
  });
}
