# PROJECT AEGIS

An original first-person powered-armor flight game.

## Current milestone: Foundation
This repository starts the browser-based prototype using TypeScript, Three.js, and Vite. The first playable milestone is a first-person test chamber with a helmet-style HUD and visible forearm/hand assemblies. Flight controls and detailed suit assets will be added in later milestones.

## Requirements
- Node.js 20 or newer
- npm

## Run locally
```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Controls (prototype)
- WASD: move
- Mouse: look around (click the scene to enable pointer lock)
- Space / Shift: move up / down
- Escape: release mouse

## Project structure
- `src/core`: application and scene setup
- `src/suit`: procedural prototype suit geometry
- `src/hud`: helmet interface
- `src/flight`: movement controls
- `public/models`: future original 3D assets
- `docs`: design and development plans

All characters, suit designs, logos, environments, and story elements will be original creations.
