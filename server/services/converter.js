import prettier from 'prettier';

// ── Helpers ──────────────────────────────────────────────────────

function sanitizeName(name) {
  return name
    .replace(/[^a-zA-Z0-9_ ]/g, '')
    .replace(/\s+(.)/g, (_, c) => c.toUpperCase())
    .replace(/\s/g, '')
    .replace(/^[^a-zA-Z]/, 'C');
}

function componentName(name) {
  const s = sanitizeName(name);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function rgbaString(color, opacity = 1) {
  if (!color) return 'transparent';
  const r = Math.round((color.r || 0) * 255);
  const g = Math.round((color.g || 0) * 255);
  const b = Math.round((color.b || 0) * 255);
  const a = +(opacity * (color.a ?? 1)).toFixed(2);
  return a === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`;
}

function extractFills(node) {
  const fills = node.fills?.filter(f => f.visible !== false) || [];
  if (!fills.length) return {};
  const fill = fills[0];
  if (fill.type === 'SOLID') {
    return { backgroundColor: rgbaString(fill.color, fill.opacity) };
  }
  if (fill.type === 'GRADIENT_LINEAR' && fill.gradientStops) {
    const stops = fill.gradientStops
      .map(s => `${rgbaString(s.color)} ${Math.round(s.position * 100)}%`)
      .join(', ');
    return { background: `linear-gradient(180deg, ${stops})` };
  }
  return {};
}

function extractStrokes(node) {
  const strokes = node.strokes?.filter(s => s.visible !== false) || [];
  if (!strokes.length) return {};
  const stroke = strokes[0];
  const weight = node.strokeWeight || 1;
  const color = stroke.type === 'SOLID' ? rgbaString(stroke.color, stroke.opacity) : '#000';
  return { border: `${weight}px solid ${color}` };
}

function extractBorderRadius(node) {
  if (node.cornerRadius) return { borderRadius: `${node.cornerRadius}px` };
  if (node.rectangleCornerRadii) {
    const [tl, tr, br, bl] = node.rectangleCornerRadii;
    return { borderRadius: `${tl}px ${tr}px ${br}px ${bl}px` };
  }
  return {};
}

function extractEffects(node) {
  const effects = node.effects?.filter(e => e.visible !== false) || [];
  const shadows = effects.filter(e => e.type === 'DROP_SHADOW' || e.type === 'INNER_SHADOW');
  if (!shadows.length) return {};
  const val = shadows
    .map(s => {
      const c = rgbaString(s.color);
      const inset = s.type === 'INNER_SHADOW' ? 'inset ' : '';
      return `${inset}${s.offset?.x || 0}px ${s.offset?.y || 0}px ${s.radius || 0}px ${c}`;
    })
    .join(', ');
  return { boxShadow: val };
}

function buildLayoutStyle(node) {
  const style = {};

  // Auto layout (Figma's flex)
  if (node.layoutMode) {
    style.display = 'flex';
    style.flexDirection = node.layoutMode === 'VERTICAL' ? 'column' : 'row';

    if (node.primaryAxisAlignItems) {
      const map = { MIN: 'flex-start', CENTER: 'center', MAX: 'flex-end', SPACE_BETWEEN: 'space-between' };
      style.justifyContent = map[node.primaryAxisAlignItems] || 'flex-start';
    }
    if (node.counterAxisAlignItems) {
      const map = { MIN: 'flex-start', CENTER: 'center', MAX: 'flex-end' };
      style.alignItems = map[node.counterAxisAlignItems] || 'flex-start';
    }
    if (node.itemSpacing) style.gap = `${node.itemSpacing}px`;
  }

  // Padding
  const pt = node.paddingTop, pr = node.paddingRight, pb = node.paddingBottom, pl = node.paddingLeft;
  if (pt || pr || pb || pl) {
    style.padding = `${pt || 0}px ${pr || 0}px ${pb || 0}px ${pl || 0}px`;
  }

  // Sizing
  if (node.absoluteBoundingBox) {
    const { width, height } = node.absoluteBoundingBox;
    if (width) style.width = `${width}px`;
    if (height) style.height = `${height}px`;
  }

  // Constraints → grow
  if (node.layoutGrow === 1) {
    style.flex = 1;
    delete style.width;
    delete style.height;
  }

  return style;
}

function buildTextStyle(node) {
  const s = node.style || {};
  const style = {};
  if (s.fontFamily) style.fontFamily = `'${s.fontFamily}', sans-serif`;
  if (s.fontSize) style.fontSize = `${s.fontSize}px`;
  if (s.fontWeight) style.fontWeight = s.fontWeight;
  if (s.lineHeightPx) style.lineHeight = `${s.lineHeightPx}px`;
  if (s.letterSpacing) style.letterSpacing = `${s.letterSpacing}px`;
  if (s.textAlignHorizontal) style.textAlign = s.textAlignHorizontal.toLowerCase();

  // Text colour from fills
  const fills = node.fills?.filter(f => f.visible !== false) || [];
  if (fills.length && fills[0].type === 'SOLID') {
    style.color = rgbaString(fills[0].color, fills[0].opacity);
  }

  return style;
}

// ── Style object → CSS string ────────────────────────────────────

function styleToCSS(style) {
  return Object.entries(style)
    .map(([k, v]) => {
      const prop = k.replace(/([A-Z])/g, '-$1').toLowerCase();
      return `  ${prop}: ${v};`;
    })
    .join('\n');
}

// ── Main converter ───────────────────────────────────────────────

let classCounter = 0;
let collectedCSS = [];

function resetState() {
  classCounter = 0;
  collectedCSS = [];
}

function nodeToJSX(node, indent = 2) {
  if (node.visible === false) return '';
  const pad = ' '.repeat(indent);

  // Text nodes
  if (node.type === 'TEXT') {
    const cls = `text-${++classCounter}`;
    const style = { ...buildTextStyle(node), ...buildLayoutStyle(node) };
    collectedCSS.push(`.${cls} {\n${styleToCSS(style)}\n}`);
    const text = (node.characters || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `${pad}<span className="${cls}">${text}</span>`;
  }

  // Vector / image-like nodes → placeholder svg
  if (['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'ELLIPSE', 'REGULAR_POLYGON'].includes(node.type)) {
    const cls = `icon-${++classCounter}`;
    const { width, height } = node.absoluteBoundingBox || { width: 24, height: 24 };
    collectedCSS.push(`.${cls} {\n  width: ${width}px;\n  height: ${height}px;\n}`);
    return `${pad}<div className="${cls}" />`;
  }

  // Container / frame nodes
  const children = node.children || [];
  const cls = `el-${++classCounter}`;
  const style = {
    ...buildLayoutStyle(node),
    ...extractFills(node),
    ...extractStrokes(node),
    ...extractBorderRadius(node),
    ...extractEffects(node),
  };

  if (node.opacity !== undefined && node.opacity !== 1) {
    style.opacity = node.opacity;
  }
  if (node.clipsContent) style.overflow = 'hidden';

  collectedCSS.push(`.${cls} {\n${styleToCSS(style)}\n}`);

  if (!children.length) {
    return `${pad}<div className="${cls}" />`;
  }

  const childJSX = children.map(c => nodeToJSX(c, indent + 2)).filter(Boolean).join('\n');
  return `${pad}<div className="${cls}">\n${childJSX}\n${pad}</div>`;
}

// ── Public API ───────────────────────────────────────────────────

export async function figmaToReact(figmaData) {
  const pages = figmaData.document?.children || [];
  if (!pages.length) throw new Error('No pages found in Figma file');

  const files = [];

  for (const page of pages) {
    const topFrames = (page.children || []).filter(c =>
      ['FRAME', 'COMPONENT', 'COMPONENT_SET', 'SECTION'].includes(c.type)
    );

    if (!topFrames.length) continue;

    for (const frame of topFrames) {
      resetState();
      const name = componentName(frame.name || 'Component');
      const jsx = nodeToJSX(frame);
      const css = collectedCSS.join('\n\n');

      const rawComponent = `
import React from 'react';
import './${name}.css';

export default function ${name}() {
  return (
${jsx}
  );
}
`;

      let component;
      try {
        component = await prettier.format(rawComponent, { parser: 'babel', singleQuote: true, semi: true });
      } catch {
        component = rawComponent;
      }

      let formattedCSS;
      try {
        formattedCSS = await prettier.format(css, { parser: 'css' });
      } catch {
        formattedCSS = css;
      }

      files.push({ path: `src/components/${name}/${name}.jsx`, content: component });
      files.push({ path: `src/components/${name}/${name}.css`, content: formattedCSS });
    }
  }

  // Generate an index that re-exports everything
  const exports = files
    .filter(f => f.path.endsWith('.jsx'))
    .map(f => {
      const name = f.path.split('/').slice(-1)[0].replace('.jsx', '');
      return `export { default as ${name} } from './components/${name}/${name}';`;
    })
    .join('\n');

  files.push({ path: 'src/index.js', content: exports + '\n' });

  // App.jsx that renders all components
  const imports = files
    .filter(f => f.path.endsWith('.jsx') && f.path.includes('/components/'))
    .map(f => {
      const name = f.path.split('/').slice(-1)[0].replace('.jsx', '');
      return `import ${name} from './components/${name}/${name}';`;
    });

  const renders = files
    .filter(f => f.path.endsWith('.jsx') && f.path.includes('/components/'))
    .map(f => {
      const name = f.path.split('/').slice(-1)[0].replace('.jsx', '');
      return `      <${name} />`;
    });

  const appContent = `import React from 'react';
${imports.join('\n')}

export default function App() {
  return (
    <div style={{ padding: '2rem' }}>
${renders.join('\n')}
    </div>
  );
}
`;

  files.push({ path: 'src/App.jsx', content: appContent });

  // package.json for the generated React project
  files.push({
    path: 'package.json',
    content: JSON.stringify(
      {
        name: 'figma-generated-app',
        version: '0.1.0',
        private: true,
        type: 'module',
        scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
        dependencies: { react: '^18.3.0', 'react-dom': '^18.3.0' },
        devDependencies: { '@vitejs/plugin-react': '^4.3.0', vite: '^5.4.0' },
      },
      null,
      2
    ) + '\n',
  });

  files.push({
    path: 'vite.config.js',
    content: `import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\n\nexport default defineConfig({\n  plugins: [react()],\n});\n`,
  });

  files.push({
    path: 'index.html',
    content: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Figma Generated App</title>\n</head>\n<body>\n  <div id="root"></div>\n  <script type="module" src="/src/main.jsx"></script>\n</body>\n</html>\n`,
  });

  files.push({
    path: 'src/main.jsx',
    content: `import React from 'react';\nimport ReactDOM from 'react-dom/client';\nimport App from './App';\n\nReactDOM.createRoot(document.getElementById('root')).render(\n  <React.StrictMode>\n    <App />\n  </React.StrictMode>\n);\n`,
  });

  // ── Infrastructure / Docker files ──────────────────────────────

  files.push({
    path: 'Dockerfile',
    content: `# Stage 1: Build
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: Serve
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
`,
  });

  files.push({
    path: 'nginx.conf',
    content: `server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~* \\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript image/svg+xml;
}
`,
  });

  files.push({
    path: 'docker-compose.yml',
    content: `version: "3.9"
services:
  app:
    build: .
    ports:
      - "3000:80"
    restart: unless-stopped
`,
  });

  files.push({
    path: '.dockerignore',
    content: `node_modules
dist
.git
.env
*.md
`,
  });

  files.push({
    path: '.gitignore',
    content: `node_modules
dist
.env
*.log
.DS_Store
`,
  });

  files.push({
    path: 'README.md',
    content: `# Figma Generated App

React components auto-generated from Figma.

## Development

\`\`\`bash
npm install
npm run dev
\`\`\`

## Production (Docker)

\`\`\`bash
docker compose up --build
\`\`\`

Open http://localhost:3000
`,
  });

  return files;
}
