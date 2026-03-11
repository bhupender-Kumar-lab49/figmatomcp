import axios from 'axios';

/**
 * Parse a Figma URL to extract the file key and optional node ID.
 * Supports formats:
 *   https://www.figma.com/design/<key>/...
 *   https://www.figma.com/file/<key>/...
 *   https://www.figma.com/proto/<key>/...
 */
export function parseFigmaUrl(url) {
  const match = url.match(/figma\.com\/(?:file|design|proto)\/([a-zA-Z0-9]+)/);
  if (!match) throw new Error('Invalid Figma URL. Expected a figma.com/file, /design or /proto link.');
  const fileKey = match[1];

  let nodeId = null;
  const nodeMatch = url.match(/node-id=([^&]+)/);
  if (nodeMatch) {
    nodeId = decodeURIComponent(nodeMatch[1]);
  }

  return { fileKey, nodeId };
}

/**
 * Fetch a Figma file (or specific node subtree) using the Figma REST API.
 */
export async function fetchFigmaFile(fileKey, token, nodeId) {
  const headers = { 'X-Figma-Token': token };

  // If a specific node is requested, fetch only that subtree
  const params = nodeId ? { ids: nodeId } : {};

  const { data } = await axios.get(`https://api.figma.com/v1/files/${encodeURIComponent(fileKey)}`, {
    headers,
    params,
  });

  return data;
}

/**
 * Fetch images for exportable nodes.
 */
export async function fetchFigmaImages(fileKey, token, nodeIds, format = 'svg') {
  if (!nodeIds.length) return {};
  const headers = { 'X-Figma-Token': token };
  const { data } = await axios.get(`https://api.figma.com/v1/images/${encodeURIComponent(fileKey)}`, {
    headers,
    params: { ids: nodeIds.join(','), format },
  });
  return data.images || {};
}
