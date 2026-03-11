import { useState } from 'react';
import axios from 'axios';
import './App.css';

const API = 'http://localhost:3001/api';

export default function App() {
  const [figmaUrl, setFigmaUrl] = useState('');
  const [figmaToken, setFigmaToken] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [repoName, setRepoName] = useState('');
  const [pushToGithub, setPushToGithub] = useState(false);
  const [livePreview, setLivePreview] = useState(true);

  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [result, setResult] = useState(null);
  const [activeFile, setActiveFile] = useState(0);
  const [activeTab, setActiveTab] = useState('preview'); // 'preview' | 'code'

  async function handleGenerate() {
    if (!figmaUrl || !figmaToken) {
      setStatusMsg({ type: 'error', message: 'Please provide a Figma URL and PAT token.' });
      return;
    }
    setLoading(true);
    setResult(null);

    const isFullConvert = pushToGithub;
    const endpoint = isFullConvert ? 'convert' : 'preview';

    const steps = ['Fetching Figma design...'];
    if (livePreview) steps.push('Building live preview...');
    if (pushToGithub) steps.push('Pushing to GitHub...');
    setStatusMsg({ type: 'info', message: steps.join(' → ') });

    try {
      const { data } = await axios.post(`${API}/${endpoint}`, {
        figmaUrl,
        figmaToken,
        githubUrl: githubUrl || undefined,
        githubToken: githubToken || undefined,
        repoName: repoName || undefined,
        pushToGithub,
        livePreview,
      });
      setResult(data);
      setActiveFile(0);
      if (data.previewUrl) setActiveTab('preview');
      else setActiveTab('code');

      const parts = [`Generated ${data.fileCount} files from "${data.projectName}"`];
      if (data.previewUrl) parts.push('Live preview is running!');
      if (data.repoUrl) parts.push('Pushed to GitHub!');
      setStatusMsg({ type: 'success', message: parts.join(' — ') });
    } catch (err) {
      setStatusMsg({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setLoading(false);
    }
  }

  async function handleStopPreview() {
    if (!result?.previewId) return;
    try {
      await axios.delete(`${API}/previews/${result.previewId}`);
      setResult(prev => ({ ...prev, previewUrl: null, previewId: null }));
      setStatusMsg({ type: 'info', message: 'Live preview stopped.' });
    } catch {
      // ignore
    }
  }

  return (
    <div className="app">
      <header className="header">
        <h1>Figma → React</h1>
        <p>Convert Figma designs into React components, preview live, and push to GitHub</p>
      </header>

      <div className="form-card">
        {/* Figma section */}
        <div className="section-label">Figma</div>

        <div className="form-group">
          <label>Figma URL</label>
          <input
            type="url"
            placeholder="https://www.figma.com/design/ABC123..."
            value={figmaUrl}
            onChange={e => setFigmaUrl(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>Figma Personal Access Token</label>
          <input
            type="password"
            placeholder="figd_..."
            value={figmaToken}
            onChange={e => setFigmaToken(e.target.value)}
          />
        </div>

        <hr className="section-divider" />

        {/* Options */}
        <div className="section-label">Options</div>

        <div className="checkbox-group">
          <input
            type="checkbox"
            id="livePreviewToggle"
            checked={livePreview}
            onChange={e => setLivePreview(e.target.checked)}
          />
          <label htmlFor="livePreviewToggle">
            Build & run live preview <span className="optional">(gives you a URL to test the app)</span>
          </label>
        </div>

        <div className="checkbox-group">
          <input
            type="checkbox"
            id="pushToggle"
            checked={pushToGithub}
            onChange={e => setPushToGithub(e.target.checked)}
          />
          <label htmlFor="pushToggle">Push generated code to GitHub</label>
        </div>

        {pushToGithub && (
          <>
            <div className="form-group">
              <label>
                Repository Name <span className="optional">(auto-generated if empty)</span>
              </label>
              <input
                type="text"
                placeholder="my-figma-app"
                value={repoName}
                onChange={e => setRepoName(e.target.value)}
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>
                  GitHub Repo URL <span className="optional">(optional — creates new if empty)</span>
                </label>
                <input
                  type="url"
                  placeholder="https://github.com/user/repo"
                  value={githubUrl}
                  onChange={e => setGithubUrl(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>
                  GitHub Token <span className="optional">(optional — uses SSH if empty)</span>
                </label>
                <input
                  type="password"
                  placeholder="ghp_..."
                  value={githubToken}
                  onChange={e => setGithubToken(e.target.value)}
                />
              </div>
            </div>
          </>
        )}

        <div className="btn-row">
          <button className="btn btn-primary" onClick={handleGenerate} disabled={loading}>
            {loading ? 'Processing...' : livePreview ? 'Generate & Preview' : 'Generate Code'}
          </button>
        </div>
      </div>

      {/* Status */}
      {statusMsg && (
        <div className={`status-bar ${statusMsg.type}`}>
          {statusMsg.type === 'info' && <div className="spinner" />}
          {statusMsg.type === 'success' && <span>✓</span>}
          {statusMsg.type === 'error' && <span>✕</span>}
          <span>{statusMsg.message}</span>
        </div>
      )}

      {/* Live preview + GitHub URL bar */}
      {(result?.previewUrl || result?.repoUrl) && (
        <div className="links-bar">
          {result.previewUrl && (
            <div className="link-item preview-link">
              <span className="link-icon">▶</span>
              <span>
                Live Preview:{' '}
                <a href={result.previewUrl} target="_blank" rel="noopener noreferrer">
                  {result.previewUrl}
                </a>
              </span>
              <button className="btn-stop" onClick={handleStopPreview} title="Stop preview server">
                ■ Stop
              </button>
            </div>
          )}
          {result.repoUrl && (
            <div className="link-item repo-link">
              <span className="link-icon">⬡</span>
              <span>
                GitHub:{' '}
                <a href={result.repoUrl} target="_blank" rel="noopener noreferrer">
                  {result.repoUrl}
                </a>
              </span>
            </div>
          )}
        </div>
      )}

      {/* Result tabs: Live Preview iframe / Code view */}
      {result?.files?.length > 0 && (
        <div className="result-section">
          <div className="result-header">
            <div className="result-tabs">
              {result.previewUrl && (
                <button
                  className={`result-tab ${activeTab === 'preview' ? 'active' : ''}`}
                  onClick={() => setActiveTab('preview')}
                >
                  Live Preview
                </button>
              )}
              <button
                className={`result-tab ${activeTab === 'code' ? 'active' : ''}`}
                onClick={() => setActiveTab('code')}
              >
                Generated Code
              </button>
            </div>
            <span className="meta">{result.fileCount} files &middot; {result.projectName}</span>
          </div>

          {activeTab === 'preview' && result.previewUrl && (
            <div className="iframe-container">
              <iframe
                src={result.previewUrl}
                title="Live Preview"
                sandbox="allow-scripts allow-same-origin"
              />
            </div>
          )}

          {activeTab === 'code' && (
            <>
              <div className="file-tabs">
                {result.files.map((file, i) => (
                  <button
                    key={file.path}
                    className={`file-tab ${i === activeFile ? 'active' : ''}`}
                    onClick={() => setActiveFile(i)}
                  >
                    {file.path}
                  </button>
                ))}
              </div>
              <div className="code-view">
                <pre>{result.files[activeFile]?.content}</pre>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
