# Project Architecture
This document explains how the app is structured, what each part is responsible for, and how the parts work together.
![Architecture Diagram](assets/images/architecture_diagram.png)
![Architecture Diagram Sensors](assets/images/software-zombies.drawio.png)

## 1. Summary
This project is a multi-screen web app where a Node/Express server hosts static pages, and each page runs its own gesture-driven frontend logic using MediaPipe Hands.

## 2. System Context
User + Webcam -> Browser -> (MediaPipe + Server) -> Hue

- The browser is the center (UI, input, gesture tracking, gameplay, map interactions).
- The server mainly serves files and provides one proxy API endpoint for Hue.
- Hue is only used by map mode and is optional. The app can still run without it, but there will be no live sensor data.

## 3. Main Modules And Responsibilities
Dashboard -> Health / Train / Map

Module summary:
- `Dashboard`: entry screen, routes to other modes with hover-and-hold gesture.
- `Health Scan`: simulated vitals + health recommendations modal + gesture-only interactions.
- `Train`: zombie shooter with gesture-based start/restart and pinch shooting during gameplay.
- `Map`: pannable/zoomable SVG map + room/sensor modals + Hue motion polling.
- `Server`: static file hosting and Hue API proxy.
- `Shared assets`: common SVG HUD/buttons/backgrounds and image assets reused across screens.

## 4. Runtime Gesture Pipeline (All Frontend Screens)
Most screens follow the same loop:
Camera frame (Cam) -> MediaPipe (MP) -> JS logic (JS = screen script) -> UI update/action (UI = DOM + Canvas)

  Cam->>MP: current video frame
  MP->>JS: hand landmarks
  JS->>JS: detect gesture (hover/pinch)
  JS->>UI: update cursor + progress + hand skeleton
  JS->>UI: activate target when hold/pinch condition is met

Common patterns:
1. Initialize `Hands` and `Camera`.
2. On each frame, send video image to MediaPipe.
3. Receive landmarks in `onResults`.
4. Convert normalized coordinates (0..1) to screen pixels.
5. Find hovered target using hit testing.
6. Track hold duration and activation cooldown.
7. Fire action (navigation, button click, shoot, modal open/close).

## 5. Data Flow By Feature

### Dashboard Flow
1. Detect fingertip position.
2. Check overlap with `.gesture-target` buttons.
3. Hold long enough to trigger `routeTo`.
4. Navigate to selected mode.

### Health Scan Flow
1. Gesture target filtering decides what can be clicked.
2. `SCAN` generates fake vitals in JS (`generateVitals`).
3. Values render to UI and health bar.
4. `INSTRUCTIONS` builds recommendation text from latest vitals.
5. Modal flow restricts interactions to modal controls only while open.

### Train Flow
1. Before start / after game over: hover-hold activates menu buttons.
2. During active gameplay: button gestures are disabled.
3. Pinch gesture triggers shooting.
4. Game loop updates zombies, score, timer, and health.

### Map Flow
1. Hover-hold triggers map UI actions and modal controls.
2. Two-hand pinch distance changes zoom.
3. One-hand thumb-index pinch drag pans map.
4. Optional polling calls `/api/hue` for motion status.
5. Modal shows room/sensor metadata and local state.

## 6. Backend Architecture
`server.js` has two responsibilities:
1. Serve static frontend files.
2. Proxy `GET /api/hue?resource=...&rid=...` to Hue Bridge.

Why a proxy exists:
- Keeps browser from directly dealing with Hue endpoint details.
- Centralizes bridge request handling in one place.
- Makes frontend request shape simple (`/api/hue`).

## 7. Directory Structure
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

- Put feature-specific behavior in that feature folder.
- Put reusable visuals in `assets/`.
- Keep cross-feature backend logic in `server.js`.

## 8. Key Architecture Decisions
1. Feature-by-screen separation
Each screen has independent HTML/CSS/JS to keep development within the team clean.

2. Shared gesture UX language
Hover-hold, cooldown, cursor ring, and hand skeleton visuals are consistent across modules.

3. Shared UI assets
SVG assets are centralized so style stays aligned between health/train/dashboard/map.

4. Backend
Backend avoids business logic; frontend owns interaction state while server mostly proxies/serves.

## 9. Quality Attributes
- Usability: consistent gesture interactions across screens reduce learning effort.
- Ability to modify: each mode can change independently with little cross-impact.
- Performance: per-screen logic runs locally in browser without server back and forth.
- Reliability: cooldown and target-lock reduce repeated activations.

## 10. How To Create Architecture For A New Feature
1. Define the feature boundary (what belongs inside it).
2. List inputs/outputs (camera, API, user actions, UI updates).
3. Reuse shared primitives (gesture cursor, hold logic, assets).
4. Decide if data is local-only or needs backend endpoint.
5. Add one diagram showing where the new feature plugs in.
6. Keep folder ownership clear (`feature/index.html`, `feature/css`, `feature/src`).

## 11. Future improvements
- Move gesture helpers into a shared utility module to remove duplicated logic.
- Move Hues from hardcoded values into global variables.
- Create a CSS for common styling among all pages