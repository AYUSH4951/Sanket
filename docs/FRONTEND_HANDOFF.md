# Frontend Handoff Guide

This document explains how the frontend UI teammate integrates React into `app/` on top of the framework-free ES-module plumbing in `app/src/core/`.

## Folder Ownership

### Owned by the Frontend Teammate
You may create and edit:
- `app/index.html`
- `app/src/main.jsx`
- `app/src/App.jsx`
- `app/src/pages/`
- `app/src/components/`
- `app/src/styles/`

### Do Not Edit
Leave these to the plumbing/ML track (or coordinate changes via `docs/INTERFACES.md`):
- `app/src/core/` (framework-free core modules)
- `app/src/ml/` (ML/session adapters)
- `app/tests/` (core unit tests)
- `app/harness.html` and `app/tools/harness/` (plumbing verification harness)
- `backend/` (Python ISL recognizer)
- `docs/INTERFACES.md` (shared module contract)

## Adding React into `app/`

1. Install React and the Vite React plugin inside `app/`:
   ```bash
   cd app
   npm install react react-dom
   npm install -D @vitejs/plugin-react
   ```
2. Open [`app/vite.config.js`](../app/vite.config.js) and:
   - Add `react()` at the `// FRONTEND: add @vitejs/plugin-react here` marker.
   - Add `main: resolve(import.meta.dirname, 'index.html')` to `build.rollupOptions.input` (keep `harness` so `harness.html` continues to build).
3. Create `app/index.html` and `app/src/main.jsx` as the React entry point.

## Importing Core Modules

Import directly from `app/src/core/` using standard ES module paths (no framework wrappers required):

```js
import { on, off, emit } from './core/bus.js';
import { getSettings, updateSettings } from './core/storage.js';
import { createStabilizer } from './core/stabilizer.js';
import { checkPermission, requestPermission } from './core/permissions.js';
import { getCapabilities } from './core/capabilities.js';
```

Subscribe to bus events inside `useEffect` and always return the unsubscribe function:

```js
useEffect(() => on('perm:change', ({ kind, state }) => { /* ... */ }), []);
```

## Module Contract

All shared events and module signatures (implemented and upcoming) are defined in [`docs/INTERFACES.md`](./INTERFACES.md):
- **Implemented (Phase 1)**: `core/bus.js`, `core/storage.js`, `core/stabilizer.js`, `core/permissions.js`, `core/capabilities.js`
- **Upcoming**: `core/alerts.js`, `core/speech.js`, `ml/soundDetector.js`, `ml/signSession.js`
