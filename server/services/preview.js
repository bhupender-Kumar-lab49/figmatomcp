import path from 'path';
import fs from 'fs-extra';
import os from 'os';
import { v4 as uuid } from 'uuid';
import { execSync } from 'child_process';
import express from 'express';
import http from 'http';

// Track active preview servers so we can clean them up
const activePreviews = new Map(); // id → { server, tmpDir, port }

const MIN_PORT = 4000;
const MAX_PORT = 4999;
let nextPort = MIN_PORT;

function getNextPort() {
  const port = nextPort;
  nextPort = nextPort >= MAX_PORT ? MIN_PORT : nextPort + 1;
  return port;
}

/**
 * Build the generated React project and serve it on a dynamic port.
 *
 * @param {Array<{path: string, content: string}>} files - generated project files
 * @param {string} hostOrigin - the origin of the main server, e.g. http://localhost:3001
 * @returns {{ previewUrl: string, previewId: string }}
 */
export async function buildAndServePreview(files, hostOrigin) {
  const previewId = uuid().slice(0, 8);
  const tmpDir = path.join(os.tmpdir(), `figma-preview-${previewId}`);
  await fs.ensureDir(tmpDir);

  // Write all generated project files
  for (const file of files) {
    const filePath = path.join(tmpDir, file.path);
    await fs.ensureDir(path.dirname(filePath));
    await fs.writeFile(filePath, file.content, 'utf-8');
  }

  // Install dependencies and build
  execSync('npm install --prefer-offline --no-audit --no-fund', {
    cwd: tmpDir,
    stdio: 'pipe',
    timeout: 120_000,
    env: { ...process.env, NODE_ENV: 'development' },
  });

  execSync('npx vite build', {
    cwd: tmpDir,
    stdio: 'pipe',
    timeout: 60_000,
    env: { ...process.env, NODE_ENV: 'production' },
  });

  const distDir = path.join(tmpDir, 'dist');
  if (!await fs.pathExists(distDir)) {
    throw new Error('Build failed — dist directory not found');
  }

  // Serve the built output on a dynamic port
  const port = getNextPort();
  const app = express();
  app.use(express.static(distDir));
  // SPA fallback
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });

  const server = http.createServer(app);

  await new Promise((resolve, reject) => {
    server.listen(port, () => resolve());
    server.on('error', reject);
  });

  activePreviews.set(previewId, { server, tmpDir, port });

  // Auto-cleanup after 30 minutes
  setTimeout(() => {
    destroyPreview(previewId);
  }, 30 * 60 * 1000);

  const previewUrl = `http://localhost:${port}`;
  console.log(`Preview ${previewId} running at ${previewUrl}`);

  return { previewUrl, previewId };
}

/**
 * Destroy a running preview — stop server and clean up temp files.
 */
export async function destroyPreview(previewId) {
  const entry = activePreviews.get(previewId);
  if (!entry) return false;

  entry.server.close();
  await fs.remove(entry.tmpDir).catch(() => {});
  activePreviews.delete(previewId);
  console.log(`Preview ${previewId} destroyed`);
  return true;
}

/**
 * List all active previews.
 */
export function listPreviews() {
  return Array.from(activePreviews.entries()).map(([id, { port }]) => ({
    id,
    port,
    url: `http://localhost:${port}`,
  }));
}
