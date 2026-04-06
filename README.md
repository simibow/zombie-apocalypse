# Zombie Apocalypse: Gesture-Controlled Survival Hub

## Overview
A browser-based dashboard for zombie apocalypse survivors in the TQ building where all interactions are controlled with hand tracking.

The project includes:
- A **Dashboard** (main entry) with gesture navigation
- A **Health Scan** mode with simulated vitals + health based instructions panel
- A **Train Mode** zombie shooter
- A **Map** screen with pan/zoom and motion sensor tracking

## Context
In the potential era of a zombie apocalypse, humans struggle to survive. Resources and information how to use survive and defend yourself is scarce and so are basic health needs.

Humans are in hiding and always on the go. Barely any buildings offer shelter, resources or help for the survivors. However, the TQ building with its high-tech equipment and systems turns into a potential sanctuary for not only students, but other survivors alike.

## Project status
This project is a 3-week proof of concept.
- All core systems are implemented and functioning.
- In the health scan page, vitals are simulated.
- In the map page, data from only one sensor is being fetched in order to prove the ability to implement the concept.
- Visuals for the modals, buttons and page elements are vector drawings, created by hand.
- Other assets like the zombie gif in the training page, are taken from the internet.

## What This Project Demonstrates
- Real-time hand tracking in the browser
- Hover-and-hold gesture actions
- Pinch-based gesture actions
- Multi-screen interaction flow without traditional mouse input
- Shared visual asset system using global SVG/UI assets

## Tech Stack
- Frontend: HTML, CSS, JavaScript
- Gesture Tracking: MediaPipe Hands + camera_utils + drawing_utils (CDN)
- Backend: Node.js + Express + node-fetch
- External Integration: Philips Hue Bridge (optional, for motion sensor polling)

## Project Structure
```
/
├── index.html
├── style.css
├── script.js                -> Dashboard module
├── health-scan/             -> Health module
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   └── src/
│       └── script.js
├── train/                   -> Train module
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   └── src/
│       └── script.js
├── map/                     -> Map module
│   ├── index.html
│   ├── css/
│   │   └── map_style.css
│   └── src/
│       └── map.js
├── assets/
│   ├── ui/                  -> Shared SVG UI system
│   └── images/              -> Shared image assets
└── server.js                -> Backend entry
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
- **Bringing two hands close together** controls zoom in.
- **Bringing two hands apart to the sides** controls zoom out.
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
  - Verify Hue Bridge IP and key in `server.js`
  - Hue bridge should be connected to router
  - Verify internet connection
  - Hue app, Hue bridge and dashboard should all the running on the same network
- **Mode not opening on hover**:
  - Hold long enough to complete progress ring
  - Avoid rapid repeated gestures (cooldown is enabled)

## Development Notes
- Shared UI graphics in `assets/ui` for reuse across screens.
- Zombie image in `assets/images/zombie.gif`.
- Gesture timing constants are configurable per screen (e.g. hold duration, cooldown) in each script.

## Future improvements
- Improve accuracy and room placement location in the map page.
- Connect more motion sensors.
- Add mouse fallback on all pages.
- Research and implement how real vitals scanning can be implemented inside the health scan page.

## License
No license.
