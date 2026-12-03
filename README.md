<div align="center">
  <img src="docs/images/banner-light.png" alt="Monospace — a local-first study workspace" width="100%" />
</div>

<h1 align="center">Monospace</h1>

<p align="center">
  Notes, PDFs, tasks, a planner and a focus timer in one quiet window.<br />
  No account, no server, no tracking. Everything stays on your device.
</p>

<p align="center">
  <a href="https://github.com/TheDeductor/monospace/actions/workflows/ci.yml">
    <img src="https://github.com/TheDeductor/monospace/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-00c9c8" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=next.js" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/PWA-offline--ready-00c9c8" alt="Offline ready" />
</p>

---

## Why Monospace

- **Your work stays yours.** Notes, PDFs and files live in your browser's storage — nothing is uploaded anywhere.
- **It works offline.** Install it once and it opens with the Wi-Fi off.
- **One window.** Read a PDF, take notes and run a focus timer side by side, without alt-tabbing between five apps.

## Screenshots

Light theme, the default:

![Dashboard — today's schedule, tasks and recent subjects](docs/images/dashboard-light.png)

| Planner | Focus mode |
| --- | --- |
| ![Calendar and day timeline](docs/images/planner-light.png) | ![PDF and notes beside a focus timer](docs/images/focus-light.png) |

<details>
<summary>Dark theme</summary>

![The dashboard in dark theme](docs/images/dashboard-dark.png)

</details>

## Features

- **Subject workspaces** — colour-coded subjects holding their own files, notes, tasks and links.
- **PDF reader** — renders locally with PDF.js; no upload, no conversion.
- **Markdown notes** — auto-saving editor with a full-screen view.
- **Tasks** — priorities, due dates, subtasks, recurring tasks and drag-to-schedule.
- **Planner** — month calendar plus a day timeline for study blocks.
- **Focus mode** — full-screen timer with the document and notes beside it; every finished session is logged.
- **Command palette** — `Ctrl`/`Cmd` + `K` from anywhere.
- **Automatic backups** — write the whole workspace (including uploaded files) to a file on your disk as you edit.
- **Light and dark** — warm paper or deep space, remembered between visits.

## Your data

Monospace has no backend. Two things store your work:

| What | Where |
| --- | --- |
| Notes, tasks, planner, settings | IndexedDB in your browser |
| Uploaded file bytes | IndexedDB, one entry per file |
| Offline app shell | Cache Storage (service worker) |

That means a few things are worth knowing:

- **Clearing "cookies and other site data" deletes your workspace.** Clearing only the cache does not.
- Each browser and device has its own copy — they do not sync.
- Set up **Settings → Data Safety → Choose backup file** and point it at a synced folder (Dropbox, iCloud, OneDrive). Then your data survives a cleared browser, and you always have a restorable JSON file.
- **Export Workspace Data** in Settings gives you the same file on demand.

## Getting started

**Requirements:** Node.js 20 or newer, and npm.

```bash
git clone https://github.com/TheDeductor/monospace.git
cd monospace
npm install
npm run dev
```

Open <http://localhost:3000>.

For a production build:

```bash
npm run build
npm start
```

## Install it as an app

The offline service worker only runs in a production build, so use `npm start` or a deployed URL.

1. Open the app over HTTPS (or `localhost`).
2. Chrome/Edge: click the install icon in the address bar. Safari/iOS: Share → *Add to Home Screen*.
3. Visit each screen once while online — after that the app opens with no connection.

The service worker is registered in production only, so hot reload keeps working in development.

### Deploy your own

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/TheDeductor/monospace)

`netlify.toml` is already configured. Any Node host works the same way: `npm run build` then `npm start`.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl`/`Cmd` + `K` | Command palette |
| `Esc` | Close palette, panel or modal |

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Zustand with IndexedDB persistence (`idb-keyval`) · PDF.js · a hand-written service worker.

## Project structure

```
src/
├── app/                     pages: dashboard, planner, settings, subject/[id], subject/[id]/focus
├── components/              UI, planner, PDF viewer, data-safety and service-worker glue
├── context/                 Zustand store, IndexedDB persistence, backups
├── hooks/                   blob URL resolution
└── lib/                     backup file handling, storage permissions
public/
├── sw.js                    offline service worker
├── offline.html             fallback page
└── manifest.json            PWA manifest
```

## Roadmap

- [x] Local-first storage with export/import
- [x] Offline service worker, persistent storage, automatic file backups
- [ ] Flashcards with spaced repetition
- [ ] Mobile and tablet layouts
- [ ] Full-text search across notes and PDFs
- [ ] Docker image and self-host guide
- [ ] Desktop build (Tauri)
- [ ] Optional end-to-end encrypted sync

## Contributing

Issues and pull requests are welcome. Please run the same checks CI does before opening a PR:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Small, focused changes are easier to review than large ones. If you are planning something bigger, open an issue first so we can agree on the approach.

## License

[MIT](LICENSE) © TheDeductor
