# PROJECT AEGIS

An original first-person powered-armor flight game built with TypeScript, Three.js, and Vite.

## Current milestone: Connected World Prototype 0.2
The browser-based prototype now includes a procedural connected world with distinct regions: Manhattan-inspired city, Hong Kong-inspired harbor, San Francisco-inspired hills and bridge, Neo City, the AEGIS Estate, and an aerial command carrier. All environments and designs are original creations inspired by broad architectural themes.

## Requirements
- Node.js 20 or newer
- npm

## Run locally
```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Controls
- WASD: move
- Mouse: look around (click the scene to enable pointer lock)
- Space / Shift: move up / down
- E: boost
- Ctrl: precision movement
- Escape: release mouse

## Deployment
The production Worker is connected to the `main` branch through Cloudflare Workers Builds. A push to `main` should trigger a production build and deployment.

## Project structure
- `src`: game source code
- `public`: static assets
- `docs`: design and development plans

All characters, suit designs, logos, environments, and story elements are original creations.
