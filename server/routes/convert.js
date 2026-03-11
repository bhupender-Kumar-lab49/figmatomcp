import { Router } from 'express';
import { parseFigmaUrl, fetchFigmaFile } from '../services/figma.js';
import { figmaToReact } from '../services/converter.js';
import { pushToGitHub } from '../services/github.js';
import { buildAndServePreview, destroyPreview, listPreviews } from '../services/preview.js';

export const convertRoute = Router();

/**
 * POST /api/convert
 * Body: { figmaUrl, figmaToken, githubUrl?, githubToken?, repoName? }
 *
 * 1. Fetch Figma file data
 * 2. Convert to React components
 * 3. Optionally push to GitHub
 * 4. Return generated files and repo URL
 */
convertRoute.post('/convert', async (req, res) => {
  try {
    const { figmaUrl, figmaToken, githubUrl, githubToken, repoName, pushToGithub, livePreview } = req.body;

    if (!figmaUrl || !figmaToken) {
      return res.status(400).json({ error: 'figmaUrl and figmaToken are required.' });
    }

    // 1. Parse URL & fetch
    const { fileKey, nodeId } = parseFigmaUrl(figmaUrl);
    const figmaData = await fetchFigmaFile(fileKey, figmaToken, nodeId);

    // 2. Convert
    const files = await figmaToReact(figmaData);

    let repoUrl = null;
    let previewUrl = null;
    let previewId = null;

    // 3. Optionally push to GitHub
    if (pushToGithub) {
      const name =
        repoName ||
        figmaData.name?.replace(/[^a-zA-Z0-9-_]/g, '-').toLowerCase() ||
        'figma-generated-react';

      const result = await pushToGitHub({
        files,
        repoName: name,
        githubToken: githubToken || undefined,
        githubUrl: githubUrl || undefined,
      });
      repoUrl = result.repoUrl;
    }

    // 4. Optionally build & serve a live preview
    if (livePreview) {
      const origin = `${req.protocol}://${req.get('host')}`;
      const preview = await buildAndServePreview(files, origin);
      previewUrl = preview.previewUrl;
      previewId = preview.previewId;
    }

    res.json({
      success: true,
      projectName: figmaData.name,
      fileCount: files.length,
      files: files.map(f => ({ path: f.path, content: f.content })),
      repoUrl,
      previewUrl,
      previewId,
    });
  } catch (err) {
    console.error('Conversion error:', err);
    const status = err.response?.status || 500;
    const message = err.response?.data?.err || err.message || 'Internal server error';
    res.status(status).json({ error: message });
  }
});

/**
 * POST /api/preview
 * Convert and optionally build+serve a live preview.
 */
convertRoute.post('/preview', async (req, res) => {
  try {
    const { figmaUrl, figmaToken, livePreview } = req.body;

    if (!figmaUrl || !figmaToken) {
      return res.status(400).json({ error: 'figmaUrl and figmaToken are required.' });
    }

    const { fileKey, nodeId } = parseFigmaUrl(figmaUrl);
    const figmaData = await fetchFigmaFile(fileKey, figmaToken, nodeId);
    const files = await figmaToReact(figmaData);

    let previewUrl = null;
    let previewId = null;

    if (livePreview) {
      const origin = `${req.protocol}://${req.get('host')}`;
      const preview = await buildAndServePreview(files, origin);
      previewUrl = preview.previewUrl;
      previewId = preview.previewId;
    }

    res.json({
      success: true,
      projectName: figmaData.name,
      fileCount: files.length,
      files: files.map(f => ({ path: f.path, content: f.content })),
      previewUrl,
      previewId,
    });
  } catch (err) {
    console.error('Preview error:', err);
    const status = err.response?.status || 500;
    const message = err.response?.data?.err || err.message || 'Internal server error';
    res.status(status).json({ error: message });
  }
});

/**
 * GET /api/previews
 * List all active live previews.
 */
convertRoute.get('/previews', (_req, res) => {
  res.json({ previews: listPreviews() });
});

/**
 * DELETE /api/previews/:id
 * Destroy a specific live preview.
 */
convertRoute.delete('/previews/:id', async (req, res) => {
  const ok = await destroyPreview(req.params.id);
  if (ok) {
    res.json({ success: true, message: 'Preview destroyed.' });
  } else {
    res.status(404).json({ error: 'Preview not found.' });
  }
});
