import axios from 'axios';
import path from 'path';
import fs from 'fs-extra';
import { v4 as uuid } from 'uuid';
import simpleGit from 'simple-git';
import os from 'os';

/**
 * Create a GitHub repo and push generated files to it.
 *
 * @param {Object} opts
 * @param {Array}  opts.files        - [{ path, content }]
 * @param {string} opts.repoName     - desired repo name
 * @param {string} [opts.githubToken]  - GitHub PAT (optional — if missing we use SSH)
 * @param {string} [opts.githubUrl]    - existing repo URL to push to (optional)
 * @param {string} [opts.sshHost]      - SSH host alias, defaults to 'github.com-personal'
 * @returns {{ repoUrl: string }}
 */
export async function pushToGitHub({ files, repoName, githubToken, githubUrl, sshHost = 'github.com-personal' }) {
  const tmpDir = path.join(os.tmpdir(), `figma-react-${uuid()}`);
  await fs.ensureDir(tmpDir);

  try {
    // Write all generated files
    for (const file of files) {
      const filePath = path.join(tmpDir, file.path);
      await fs.ensureDir(path.dirname(filePath));
      await fs.writeFile(filePath, file.content, 'utf-8');
    }

    // Add a README
    await fs.writeFile(
      path.join(tmpDir, 'README.md'),
      `# ${repoName}\n\nReact components generated from Figma design.\n\n## Getting Started\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n`,
      'utf-8'
    );

    // Add .gitignore
    await fs.writeFile(
      path.join(tmpDir, '.gitignore'),
      'node_modules\ndist\n.env\n',
      'utf-8'
    );

    const git = simpleGit(tmpDir);
    await git.init();
    await git.addConfig('user.name', 'Figma to React');
    await git.addConfig('user.email', 'figma-to-react@generated.local');

    let remoteUrl = githubUrl;

    // If no existing repo URL, create one via GitHub API or construct SSH URL
    if (!remoteUrl) {
      if (githubToken) {
        // Create repo via API
        const { data } = await axios.post(
          'https://api.github.com/user/repos',
          { name: repoName, private: false, description: 'Generated React components from Figma' },
          { headers: { Authorization: `Bearer ${githubToken}`, Accept: 'application/vnd.github+json' } }
        );
        // Use HTTPS remote with embedded token
        remoteUrl = data.clone_url.replace('https://', `https://x-access-token:${githubToken}@`);
      } else {
        // SSH fallback — create repo using gh CLI or push to assumed URL
        // We'll use the SSH host alias from ~/.ssh/config
        remoteUrl = `git@${sshHost}:bhupenderkumar/${repoName}.git`;
      }
    } else {
      // If user provided a URL and a token, inject token for HTTPS auth
      if (githubToken && remoteUrl.startsWith('https://')) {
        remoteUrl = remoteUrl.replace('https://', `https://x-access-token:${githubToken}@`);
      }
    }

    await git.add('.');
    await git.commit('Initial commit — Figma to React generated components');
    await git.addRemote('origin', remoteUrl);
    await git.branch(['-M', 'main']);
    await git.push('origin', 'main', ['--set-upstream']);

    // Return a clean public URL (without token)
    const publicUrl = remoteUrl
      .replace(/x-access-token:[^@]+@/, '')
      .replace(`git@${sshHost}:`, 'https://github.com/');

    return { repoUrl: publicUrl.replace(/\.git$/, '') };
  } finally {
    await fs.remove(tmpDir);
  }
}
