# Figma → React Converter

Convert Figma designs into React components with one click — and optionally push them straight to GitHub.

## Features

- **Figma Integration** — Paste any Figma file/design URL + your PAT token
- **Auto React Conversion** — Generates JSX components with CSS from your Figma frames
- **GitHub Push** — Optionally create a new repo or push to an existing one
- **SSH & Token Auth** — Supports GitHub PAT or falls back to your SSH key (`github.com-personal`)
- **Live Preview** — Browse generated code in-browser before pushing

## Quick Start

```bash
# 1. Install all dependencies
npm run setup

# 2. Start dev server (backend + frontend)
npm run dev
```

Open **http://localhost:5173** in your browser.

## How It Works

1. Enter your **Figma URL** and **Figma PAT token**
2. Click **Preview Code** to see the generated React components
3. Optionally toggle **Push to GitHub**:
   - Provide a **repo name** (auto-generated from Figma file name if empty)
   - Provide a **GitHub token** for HTTPS auth, or leave empty to use SSH
   - Provide an existing **repo URL** or leave empty to create a new one
4. Click **Convert & Push to GitHub**

## Architecture

```
figmatomcp/
├── server/
│   ├── index.js                 # Express server
│   ├── routes/convert.js        # API endpoints
│   └── services/
│       ├── figma.js             # Figma REST API client
│       ├── converter.js         # Figma JSON → React components
│       └── github.js            # GitHub repo creation & push
├── client/                      # React (Vite) frontend
│   └── src/
│       ├── App.jsx              # Main UI
│       └── App.css              # Styles
└── package.json
```

## API Endpoints

| Method | Path           | Description                            |
|--------|----------------|----------------------------------------|
| POST   | `/api/preview` | Convert Figma → React (no push)        |
| POST   | `/api/convert` | Convert Figma → React + push to GitHub |

## Getting a Figma PAT

1. Go to **Figma → Settings → Account → Personal access tokens**
2. Generate a new token with **File read** scope
3. Copy and paste it into the app

## License

MIT
