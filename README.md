# Zombie Apocalypse: Gesture-Controlled Survival Hub
A browser-based interactive project where all interactions are controlled with hand tracking (MediaPipe Hands).

The project includes:
- A **Dashboard** (main entry) with gesture navigation
- A **Health Scan** mode with simulated vitals + health based instructions panel
- A **Train Mode** zombie shooter
- A **Map** mode with pan/zoom, room/sensor modals, and optional motion polling

## What This Project Demonstrates
- Real-time hand tracking in the browser
- Hover-and-hold gesture UX activation
- Pinch-based gesture actions
- Multi-screen interaction flow without traditional mouse input
- Shared visual asset system using global SVG/UI assets

## Tech Stack
- Frontend: HTML, CSS, vanilla JavaScript
- Gesture Tracking: MediaPipe Hands + camera_utils + drawing_utils (CDN)
- Backend: Node.js + Express + node-fetch
- External Integration: Philips Hue Bridge (optional, for map motion polling)

## Project Structure
.
├── index.html              # Dashboard
├── style.css               # Dashboard styles
├── script.js               # Dashboard gesture logic
├── health-scan/
│   ├── index.html
│   ├── css/style.css
│   └── src/script.js
├── train/
│   ├── index.html
│   ├── css/style.css
│   └── src/script.js
├── map/
│   ├── index.html
│   ├── css/map_style.css
│   └── src/map.js
├── assets/
│   ├── images/
│   │   └── zombie.gif
│   └── ui/                # shared SVG UI backgrounds/buttons
├── server.js              # Express server + Hue proxy route
├── package.json
└── README.md
```

## How To Run
1. Install dependencies:
```bash
npm install
```
2. Start server:
```bash
npm start
```
3. Open:
```text
http://localhost:3000
```

## Camera & Gesture Requirements
- Allow camera access in your browser.
- For best results:
  - Use good lighting
  - Keep one hand visible
  - Stay in front of the camera

## Gesture Controls

### Dashboard (`/`)
- **Hover + hold** on a mode button to open it.
- Modes:
  - `MAP`
  - `HEALTH SCAN`
  - `TRAIN MODE`

### Health Scan (`/health-scan`)
- **Hover + hold** to activate buttons.
- `SCAN` generates simulated vitals.
- `INSTRUCTIONS` opens a modal with recommendations.
- `Back to dashboard` returns to `/`.

### Train Mode (`/train`)
- Before game starts: **hover + hold** on `START GAME`.
- During gameplay: **pinch (thumb + index)** to shoot.
- After game over: **hover + hold** on `RESTART` or `BACK TO DASHBOARD`.

### Map (`/map`)
- **Two-hand pinch distance** controls zoom in/out.
- **One-hand thumb+index pinch drag** pans the map.
- **Hover + hold** activates controls and opens room/sensor modals.
- Modal close is intentionally limited to the close button flow (no backdrop auto-close).

## Hue Integration (Map Mode)
Map mode can poll a Hue motion resource via backend proxy:
- Frontend calls: `GET /api/hue?resource=motion&rid=<RID>`
- Backend forwards request to Hue Bridge.

Current bridge IP/key are hardcoded in `server.js`.
For production or team use, move these into environment variables.

## Important Notes
- This project currently relies on MediaPipe scripts loaded from CDN.
- Gesture interaction is the primary UX path; mouse support is partial and mode-dependent.
- Some UI artwork is deliberately stretched to fit panel containers.

## Troubleshooting
- **No hand detected**:
  - Check camera permission
  - Improve lighting
  - Keep hand fully inside camera frame
- **Map/Hue data not updating**:
  - Verify Hue Bridge IP, key, and network access in `server.js`
- **Mode not opening on hover**:
  - Hold long enough to complete progress ring
  - Avoid rapid repeated gestures (cooldown is enabled)

## Development Notes
- Shared UI graphics in `assets/ui` for reuse across screens.
- Zombie image in `assets/images/zombie.gif`.
- Gesture timing constants are configurable per screen (e.g. hold duration, cooldown) in each script.

## License
No license.
