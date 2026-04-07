// ======== Hue sensor config =============
const HUE_MOTION_RID  = 'b45259b5-d7ec-40ae-9d9c-8da7a1658041';

// == Sensor definitions ==
// Each entry represents one physical (or planned) sensor on the floor map.
// x/y are SVG coordinates matching the sensor dot positions in map.html.
// hueRid: set to HUE_MOTION_RID if wired to a real Hue sensor, null if simulated.
// To add a new sensor: copy this entry, give it a new key (e.g. S5), set x/y on the SVG.
// S5: {
//   id: 'S5',
//   label: 'Sensor S5',          // Display name shown in the modal
//   room: 'X.XXX',               // Must match a ROOMS key or 'Corridor'
//   x: ?,                        // Same cx value as the SVG dot (for reference)
//   y: ?,                        // Same cy value as the SVG dot (for reference)
//   hueRid: HUE_MOTION_RID,      // Set a new HUE_MOTION_RID if wired to real Hue sensor
//   //       ↑ set to null if this is a simulated / future sensor
//   notes: 'Describe physical location here',
// },
const SENSORS = {
  // S1: { id: 'S1', label: 'Sensor S1', room: '2.506', x: 430, y: 505,
  S1: { id: 'S1', label: 'Sensor S1', room: '2.507', x: 430, y: 505,
        hueRid: HUE_MOTION_RID, // real motion from Hue
        notes: 'Corridor between rooms 2.507 and 2.508' },
  S2: { id: 'S2', label: 'Sensor S2', room: '2.501', x: 437, y: 130,
        hueRid: null, // no Hue sensor wired here yet
        notes: 'North-east office room 2.501' },
  S3: { id: 'S3', label: 'Sensor S3', room: '2.402', x: 720, y: 395,
        hueRid: null,
        notes: 'Wing B — large room 2.402' },
  // S4: { id: 'S4', label: 'Sensor S4', room: 'Corridor', x: 300, y: 342,
  S4: { id: 'S4', label: 'Sensor S4', room: 'Stairwell', x: 300, y: 342,
        hueRid: null,
        notes: 'Central stairwell corridor' },
};

// ===== Room metadata ======
// Displayed in the modal when a room is clicked on the map.
// To add a new room (Don't forget to also define it in the html file):
//'X.XXX': { name: 'Your Room Name', type: 'Office', capacity: 6 },
//                                        ^ pick one:        ^ null if not applicable
//                'Office' | 'Meeting' | 'Open plan' | 'Utility' | 'Corridor' | 'Exit'
//                                                             
//};
// capacity: max occupancy, or null if not applicable (for corridors, exits, etc.)
const ROOMS = {
  '2.501': { name: 'Office North', type: 'Office', capacity: 8 },
  '2.502': { name: 'Corridor North', type: 'Corridor', capacity: null },
  '2.503': { name: 'Office West A', type: 'Office', capacity: 4 },
  '2.504': { name: 'Office West B', type: 'Office', capacity: 4 },
  '2.505': { name: 'Open Area', type: 'Open plan', capacity: null },
  '2.506': { name: 'Corridor Central', type: 'Corridor', capacity: null },
  '2.507': { name: 'Meeting Room A', type: 'Meeting', capacity: 6 },
  '2.508': { name: 'Meeting Room B', type: 'Meeting', capacity: 6 },
  '2.509': { name: 'Office Central', type: 'Office', capacity: 3 },
  '2.510': { name: 'Storage / Print', type: 'Utility', capacity: null },
  '2.511': { name: 'Open Office South', type: 'Open plan', capacity: 12 },
  '2.521': { name: 'Server Room', type: 'Utility', capacity: null },
  '2.522': { name: 'Office South A', type: 'Office', capacity: 2 },
  '2.523': { name: 'Office South B', type: 'Office', capacity: 2 },
  '2.400': { name: 'Corridor Wing B', type: 'Corridor', capacity: null },
  '2.401': { name: 'Office B1', type: 'Office', capacity: 3 },
  '2.402': { name: 'Open Space Wing B', type: 'Open plan', capacity: 10 },
  '2.403': { name: 'Office B3', type: 'Office', capacity: 3 },
  '2.404': { name: 'Office B4', type: 'Office', capacity: 3 },
  '2.405': { name: 'Corridor B South', type: 'Corridor', capacity: null },
  '2.406': { name: 'Exit / Stairwell B', type: 'Exit', capacity: null },
  'Corridor': { name: 'Main Corridor', type: 'Corridor', capacity: null },
  'Stairwell': { name: 'Stairwell / Lift Core', type: 'Corridor', capacity: null },
};

// ====== Application state =======
const state = {
  motion: false,        // Latest motion value from the Hue sensor (true = motion detected)
  woz: {},              // Wizard of Oz heat state per sensor: { sensorId: bool }
  polling: false,    // Whether the Hue polling interval is currently active
  timer: null,    // Reference to the setInterval timer for polling
  activeSensor: null,   // ID of the sensor whose modal is currently open
};

// ===== Elements refs ======
const canvas = document.getElementById('mapCanvas'); // The pannable/zoomable SVG wrapper
const wrap   = document.getElementById('mapWrap'); // The fixed viewport container
const video = document.getElementById('webcam'); // Hidden webcam feed for MediaPipe
const overlayCanvas = document.getElementById('overlayCanvas');
const overlayCtx = overlayCanvas.getContext('2d');
const gestureCursor = document.getElementById('gestureCursor');

// ========== Gesture timing constants =============
// How long (in ms) the user must hover over a button before it activates
const HOLD_DURATION_MS = 1000;
// Minimum time (in ms) between two activations, prevents double-triggers
const ACTIVATION_COOLDOWN_MS = 1000;
// CSS selector for all elements that can be gesture-activated
const INTERACTIVE_SELECTOR = '.nav-link, #pollBtn, .zoom-btn, .reset-btn, .room, .sensor-group, .modal-close, #wozToggle, .toggle';

// ===== Pan / zoom state =======
// Current map translation and zoom level
let tx = 40, ty = 20, scale = 1;
// Whether mouse-drag pan is active
let dragging = false;
// Drag start positions
let startX, startY, startTx, startTy;
// Gesture state
// DOM element currently under the fingertip
let hoverTarget = null;
// When hovering over current target began
let hoverStartTime = 0;
// Timestamp of the last activation
let lastActivationTime = 0;
// Prevents re-triggering the same target immediately
let activationLockTarget = null;
// Used to calculate two-hand zoom delta
let lastTwoHandPinchDistance = null;
// Whether one-hand pinch-pan is in progress
let pinchPanActive = false;
// Previous pinch midpoint for delta pan
let lastPinchPanX = 0;
let lastPinchPanY = 0;
// Whether a hand is currently visible
let handDetected = false;

// ============ Map transform =============
// Applies the current tx/ty/scale to the map canvas element via CSS transform
function applyTransform() {
  canvas.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`;
}

// Generic clamp utility
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Resizes the gesture overlay canvas to always fill the viewport
function resizeOverlay() {
  overlayCanvas.width = window.innerWidth;
  overlayCanvas.height = window.innerHeight;
}

// ====== Gesture cursor ==========
// Moves the cursor to (x, y), updates the hold-progress ring, and applies
// the 'targeting' highlight style when hovering over an interactive element
function updateCursor(x, y, isTargeting, holdProgress) {
  gestureCursor.classList.remove('hidden');
  gestureCursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  gestureCursor.style.setProperty('--hold-progress', String(clamp(holdProgress, 0, 100)));
  gestureCursor.classList.toggle('targeting', isTargeting);
}

// Hides the cursor and resets its ring (called when no hand is visible)
function hideCursor() {
  gestureCursor.classList.add('hidden');
  gestureCursor.classList.remove('targeting');
  gestureCursor.style.setProperty('--hold-progress', '0');
}

// Resets all hover-related state — called when the hand leaves the frame
// or a two-hand gesture takes over
function clearHoverState() {
  if (hoverTarget) hoverTarget.classList.remove('gesture-hovered');
  hoverTarget = null;
  hoverStartTime = 0;
  activationLockTarget = null;
  gestureCursor.style.setProperty('--hold-progress', '0');
  gestureCursor.classList.remove('targeting');
}

// ===== Hit detection =====
// Returns the closest interactive ancestor of whatever element is at (x, y).
// Uses document.elementFromPoint so it works with the SVG map and DOM buttons alike.
function getGestureTarget(x, y) {
  const element = document.elementFromPoint(x, y);
  if (!element) return null;
  const directTarget = element.closest(INTERACTIVE_SELECTOR);
  return directTarget || null;
}

// Fires a synthetic click on a target element so that existing onClick/addEventListener
// handlers don't need to be duplicated for gesture interaction
function dispatchGestureClick(target) {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
}

// Zooms by `factor` centred on screen point (mx, my).
// Used by both the scroll wheel handler and two-hand pinch gesture.
function zoomAt(mx, my, factor) {
  tx = mx - (mx - tx) * factor;
  ty = my - (my - ty) * factor;
  scale = clamp(scale * factor, 0.3, 3);
  applyTransform();
}

// ====== Hand skeleton rendering ========
// Draws skeleton lines and joint dots for all detected hands onto the overlay canvas.
// Coordinates are mirrored on X (1 - x) to match the CSS-mirrored webcam video.
function drawHands(landmarkSets) {
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
  overlayCtx.lineWidth = 2;
  overlayCtx.strokeStyle = "rgba(193, 132, 79, 0.55)";
  overlayCtx.fillStyle = "rgba(231, 191, 147, 0.65)";

  const connections = window.HAND_CONNECTIONS || [];
  for (const landmarks of landmarkSets) {
    // Draw bones between connected landmark pairs
    for (const [start, end] of connections) {
      const a = landmarks[start];
      const b = landmarks[end];
      overlayCtx.beginPath();
      overlayCtx.moveTo((1 - a.x) * overlayCanvas.width, a.y * overlayCanvas.height);
      overlayCtx.lineTo((1 - b.x) * overlayCanvas.width, b.y * overlayCanvas.height);
      overlayCtx.stroke();
    }

    // Draw a dot at each joint
    for (const point of landmarks) {
      overlayCtx.beginPath();
      overlayCtx.arc((1 - point.x) * overlayCanvas.width, point.y * overlayCanvas.height, 3, 0, Math.PI * 2);
      overlayCtx.fill();
    }
  }
}

// ===== Hover and hold activation ==========
// Called each frame with the index fingertip landmark.
// Tracks which interactive element the fingertip is over, calculates hold progress,
// and fires a click once the hold completes (if cooldown has elapsed).
function handleHoverTargets(indexTip, now) {
  const cursorX = (1 - indexTip.x) * window.innerWidth;
  const cursorY = indexTip.y * window.innerHeight;
  const target = getGestureTarget(cursorX, cursorY);

  // If the fingertip has moved to a new target, reset the hold timer
  if (target !== hoverTarget) {
    if (hoverTarget) hoverTarget.classList.remove('gesture-hovered');
    // If moving away from the locked target, clear the lock
    if (activationLockTarget && target !== activationLockTarget) {
      activationLockTarget = null;
    }
    hoverTarget = target;
    hoverStartTime = now;
  }

  // Calculate hold progress; locked targets show 0 to prevent instant re-trigger
  let holdProgress = 0;
  const isLockedTarget = Boolean(hoverTarget && hoverTarget === activationLockTarget);
  if (hoverTarget) {
    hoverTarget.classList.add('gesture-hovered');
    holdProgress = isLockedTarget ? 0 : ((now - hoverStartTime) / HOLD_DURATION_MS) * 100;
  }

  updateCursor(cursorX, cursorY, Boolean(hoverTarget) && !isLockedTarget, holdProgress);

  // Activate when hold completes and cooldown has passed
  const canActivate = now - lastActivationTime > ACTIVATION_COOLDOWN_MS;
  if (hoverTarget && !isLockedTarget && holdProgress >= 100 && canActivate) {
    dispatchGestureClick(hoverTarget);
    // Lock to prevent immediate re-activation
    activationLockTarget = hoverTarget;
    lastActivationTime = now;
    hoverStartTime = now;
  }
}

// ===== Mouse / scroll / touch map controls =======
// Start a mouse-drag pan (skip if clicking a room or sensor directly)
wrap.addEventListener('mousedown', e => {
  if (e.target.closest('.sensor-group') || e.target.closest('.room')) return;
  dragging = true; startX = e.clientX; startY = e.clientY; startTx = tx; startTy = ty;
});
// Update pan while dragging
window.addEventListener('mousemove', e => {
  if (!dragging) return;
  tx = startTx + (e.clientX - startX);
  ty = startTy + (e.clientY - startY);
  applyTransform();
});
window.addEventListener('mouseup', () => dragging = false);

// Scroll-wheel zoom, centred on the mouse cursor position
wrap.addEventListener('wheel', e => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.1 : 0.91;
  const rect = wrap.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  tx = mx - (mx - tx) * factor;
  ty = my - (my - ty) * factor;
  scale *= factor;
  scale = Math.min(3, Math.max(0.3, scale));
  applyTransform();
}, { passive: false });

// Single-finger touch pan
let lastTouch = null;
wrap.addEventListener('touchstart', e => { lastTouch = e.touches[0]; }, { passive: true });
wrap.addEventListener('touchmove', e => {
  if (!lastTouch) return;
  const t = e.touches[0];
  tx += t.clientX - lastTouch.clientX;
  ty += t.clientY - lastTouch.clientY;
  lastTouch = t;
  applyTransform();
}, { passive: true });
wrap.addEventListener('touchend', () => lastTouch = null);

// Zoom buttons (+ / −) — zoom centred on the map viewport midpoint
function zoom(f) {
  const cx = wrap.clientWidth / 2, cy = wrap.clientHeight / 2;
  zoomAt(cx, cy, f);
}

// Reset button — restores original pan position and scale
function resetView() {
  tx = 40; ty = 20; scale = 1;
  applyTransform();
}

// ==== Room clicks ======
// Attach a click listener to every SVG room shape.
// Highlights the selected room and opens the info modal.
document.querySelectorAll('.room').forEach(el => {
  el.addEventListener('click', () => {
    const rid = el.dataset.room;
    openRoomModal(rid);
    document.querySelectorAll('.room').forEach(r => r.classList.remove('selected'));
    el.classList.add('selected');
  });
});

// Populates and opens the modal for a given room ID.
// Shows room name, type, capacity, and any sensors assigned to that room.
function openRoomModal(rid) {
  const room = ROOMS[rid] || { name: rid, type: '—', capacity: null };
  document.getElementById('modalRoomId').textContent = rid;
  document.getElementById('modalRoomName').textContent = room.name + ' · ' + room.type;

  // Find all sensors whose room field matches this room ID
  const sensors = Object.values(SENSORS).filter(s => s.room === rid);
  const sensorsHtml = sensors.length
    ? sensors.map(s => sensorRowHtml(s)).join('')
    : '<div style="font-size:16px;color:var(--muted);padding:10px 0">No sensor assigned to this room.</div>';

  document.getElementById('modalSensors').innerHTML = sensorsHtml;

  const meta = [];
  if (room.capacity) meta.push(`<b>${room.capacity}</b> person capacity`);
  meta.push(`Room ID: <b>${rid}</b>`);
  document.getElementById('modalMeta').innerHTML = meta.join(' &nbsp;·&nbsp; ');

  // Only show the Wizard of Oz heat toggle if this room has a sensor
  document.getElementById('wozRow').style.display = sensors.length ? 'flex' : 'none';

  if (sensors.length) {
    state.activeSensor = sensors[0].id;
    refreshWozToggle();
  }

  document.getElementById('modal').classList.add('open');
}

// Builds the HTML for a sensor's motion + heat status rows inside the modal
function sensorRowHtml(s) {
  // Only use real Hue motion data if this sensor has a hueRid; otherwise show false
  const motion = s.hueRid ? state.motion : false;
  const heat   = state.woz[s.id] || false;
  return `
    <div class="sensor-row">
      <span class="sensor-row-label"> ${s.label}</span>
      <span class="sensor-row-val ${motion ? 'motion-yes' : 'motion-no'}">
        ${motion ? '● Motion' : '○ No motion'}
      </span>
    </div>
    <div class="sensor-row">
      <span class="sensor-row-label"> Heat presence</span>
      <span class="sensor-row-val ${heat ? 'heat-yes' : 'heat-no'}">
        ${heat ? '● Warm' : '○ Cool'}
      </span>
    </div>`;
}

// Opens the modal focused on a specific sensor dot (rather than a room).
// Called by the onclick on SVG sensor group elements.
function openSensorModal(sid) {
  const s = SENSORS[sid];
  state.activeSensor = sid;
  document.getElementById('modalRoomId').textContent = s.label;
  document.getElementById('modalRoomName').textContent = `Room ${s.room} · ${s.notes}`;

  const motion = s.hueRid ? state.motion : false;
  const heat   = state.woz[sid] || false;
  document.getElementById('modalSensors').innerHTML = sensorRowHtml(s);
  document.getElementById('modalMeta').innerHTML =
    `Hue linked: <b>${s.hueRid ? 'Yes' : 'No (simulated)'}</b>`;
  document.getElementById('wozRow').style.display = 'flex';
  refreshWozToggle();
  document.getElementById('modal').classList.add('open');
}

// Closes the modal and deselects any highlighted room
function closeModal() {
  document.getElementById('modal').classList.remove('open');
  document.querySelectorAll('.room').forEach(r => r.classList.remove('selected'));
  state.activeSensor = null;
}

// ===== Wizard of Oz heat simulation toggle ======
// Flips the simulated heat state for the currently open sensor,
// then re-renders the modal content and sensor dot on the map
function toggleWoz() {
  if (!state.activeSensor) return;
  state.woz[state.activeSensor] = !state.woz[state.activeSensor];
  refreshWozToggle();
  updateSensorDots();
  // Re-render the sensor rows in the modal to reflect the new heat state
  const s = SENSORS[state.activeSensor];
  document.getElementById('modalSensors').innerHTML = sensorRowHtml(s);
}

// Syncs the toggle button's visual on/off state with the current WoZ value
function refreshWozToggle() {
  const toggle = document.getElementById('wozToggle');
  const on = state.woz[state.activeSensor] || false;
  toggle.className = 'toggle' + (on ? ' on' : '');
}

// ====== Sensor dot rendering ======
// Updates every sensor dot on the SVG map based on current motion + heat state:
// Green  = motion AND heat detected
// Red    = motion only (no heat)
// Idle   = no activity
function updateSensorDots() {
  Object.values(SENSORS).forEach(s => {
    const motion = s.hueRid ? state.motion : false;
    const heat   = state.woz[s.id] || false;

    const dot   = document.getElementById(`dot-${s.id}`);
    const pulse = document.getElementById(`pulse-${s.id}`);
    if (!dot || !pulse) return;

    if (motion && heat) {
      // Green: motion + heat
      dot.setAttribute('fill', 'var(--green)');
      dot.setAttribute('filter', 'url(#glow-green)');
      pulse.setAttribute('stroke', 'var(--green)');
      pulse.className.baseVal = 'sensor-pulse';
    } else if (motion && !heat) {
      // Red: motion only
      dot.setAttribute('fill', 'var(--red)');
      dot.setAttribute('filter', 'url(#glow-red)');
      pulse.setAttribute('stroke', 'var(--red)');
      pulse.className.baseVal = 'sensor-pulse-red';
    } else {
      // Idle
      dot.setAttribute('fill', 'var(--sensor-idle)');
      dot.removeAttribute('filter');
      pulse.setAttribute('stroke', '#3a4560');
      pulse.className.baseVal = 'sensor-pulse';
    }
  });
}

// ==== Hue polling =====
// Toggles the Hue polling on/off
function togglePoll() {
  state.polling ? stopPoll() : startPoll();
  console.log("toggled polling")
}

// Starts the polling interval and kicks off the first request immediately
function startPoll() {
  state.polling = true;
  document.getElementById('pollBtn').textContent = '⏹ Stop';
  document.getElementById('pollBtn').classList.add('stop');
  setStatus('connecting', 'Connecting…');
  console.log("started polling")
  doPoll();
  state.timer = setInterval(doPoll, 2500);
}

// Stops the polling interval and resets the button/status
function stopPoll() {
  state.polling = false;
  clearInterval(state.timer);
  document.getElementById('pollBtn').textContent = '▶ Start';
  document.getElementById('pollBtn').classList.remove('stop');
  setStatus('idle', 'Idle');
  console.log("stopped polling")
}

// Fetches the current motion state from the Node proxy (/api/hue),
// updates state.motion, and re-renders all sensor dots
async function doPoll() {
  try {
    const url = `/api/hue?resource=motion&rid=${HUE_MOTION_RID}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    // Extract the boolean motion value from the Hue CLIP v2 response shape
    state.motion = data.data[0]?.motion?.motion ?? false;
    setStatus('connected', state.motion ? 'Motion detected!' : 'Live');
    console.log("Motion detected!")
    updateSensorDots();
  } catch (e) {
    setStatus('error', 'Error');
  }
}

// Updates the status indicator dot and label in the top bar
function setStatus(s, label) {
  const dot = document.getElementById('sDot');
  dot.className = 'sdot' + (s === 'connected' ? ' on' : s === 'error' ? ' err' : '');
  document.getElementById('sLabel').textContent = label;
}

// ============== Gesture Tracking ==================
// Called every frame by MediaPipe Hands with detection results.
// Handles three interaction modes depending on how many hands are visible:
// 0 hands → clear all gesture state
// 2 hands → two-finger pinch zoom
// 1 hand  → hover/hold activation OR one-hand pinch pan
function onHandsResults(results) {
  const hands = results.multiHandLandmarks || [];
  const modalOpen = document.getElementById('modal')?.classList.contains('open');

  // No hands detected
  if (!hands.length) {
    if (handDetected) setStatus('idle', 'No hand');
    handDetected = false;
    overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    clearHoverState();
    hideCursor();
    lastTwoHandPinchDistance = null;
    pinchPanActive = false;
    return;
  }

  handDetected = true;
  drawHands(hands);
  const now = performance.now();

  // Two hands detected: pinch to zoom
  if (hands.length >= 2) {
    // Use index fingertips of both hands as the two zoom points
    const a = hands[0][8];
    const b = hands[1][8];
    const ax = (1 - a.x) * window.innerWidth;
    const ay = a.y * window.innerHeight;
    const bx = (1 - b.x) * window.innerWidth;
    const by = b.y * window.innerHeight;
    const midpointX = (ax + bx) / 2;
    const midpointY = (ay + by) / 2;
    const pinchDistance = Math.hypot(ax - bx, ay - by);

    if (lastTwoHandPinchDistance !== null) {
      // Calculate zoom factor from change in distance between fingertips
      const factor = clamp(pinchDistance / lastTwoHandPinchDistance, 0.94, 1.06);
      if (Math.abs(factor - 1) > 0.004) { // Dead zone to avoid jitter
        const rect = wrap.getBoundingClientRect();
        zoomAt(midpointX - rect.left, midpointY - rect.top, factor);
      }
    }

    lastTwoHandPinchDistance = pinchDistance;
    pinchPanActive = false;
    clearHoverState();
    updateCursor(midpointX, midpointY, true, 0);
    return;
  }

  // One hand
  const primary = hands[0];
  const indexTip = primary[8]; // Index fingertip
  const thumbTip = primary[4]; // Thumb tip

  // Measure 2D distance between index and thumb to detect a pinch
  const oneHandPinchDistance = Math.hypot(
    thumbTip.x - indexTip.x,
    thumbTip.y - indexTip.y
  );
  // Hysteresis thresholds: looser exit (0.16) than entry (0.11) to avoid flickering
  const oneHandPinchActive = pinchPanActive
    ? oneHandPinchDistance < 0.16
    : oneHandPinchDistance < 0.11;

  // One-hand pinch = pan the map (only when modal is closed)
  if (oneHandPinchActive && !modalOpen) {
    // Use midpoint of index and thumb as the pan anchor
    const pinchX = ((1 - indexTip.x) + (1 - thumbTip.x)) * 0.5 * window.innerWidth;
    const pinchY = (indexTip.y + thumbTip.y) * 0.5 * window.innerHeight;

    if (!pinchPanActive) {
      // First frame of pinch — record start position
      pinchPanActive = true;
      lastPinchPanX = pinchX;
      lastPinchPanY = pinchY;
    } else {
      // Subsequent frames — pan by delta
      tx += pinchX - lastPinchPanX;
      ty += pinchY - lastPinchPanY;
      applyTransform();
      lastPinchPanX = pinchX;
      lastPinchPanY = pinchY;
    }

    lastTwoHandPinchDistance = null;
    clearHoverState();
    updateCursor(pinchX, pinchY, true, 0);
    return;
  }

  // One hand, no pinch → normal hover/hold targeting
  pinchPanActive = false;
  lastTwoHandPinchDistance = null;
  handleHoverTargets(indexTip, now);
}

// ===== Gesture tracking initialisation =====
// Sets up MediaPipe Hands with the webcam and starts processing frames.
// maxNumHands: 2 to support both the pinch-zoom and hover-hold interactions.
async function startGestureTracking() {
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus('error', 'Camera API missing');
    return;
  }
  if (typeof window.Hands === 'undefined' || typeof window.Camera === 'undefined') {
    setStatus('error', 'Gesture libs missing');
    return;
  }

  resizeOverlay();
  const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
  });
  hands.setOptions({
    maxNumHands: 2, // Support two hands for pinch-zoom
    modelComplexity: 1, // Full accuracy model
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.7
  });
  hands.onResults(onHandsResults);

  const camera = new Camera(video, {
    onFrame: async () => {
      await hands.send({ image: video }); // Feed each webcam frame to MediaPipe
    },
    width: 960,
    height: 540
  });

  try {
    await camera.start();
    setStatus('idle', 'Gesture control ready');
  } catch (error) {
    setStatus('error', 'Camera blocked');
  }
}

//====== Init =======
// Render initial (idle) sensor dot states on the map
updateSensorDots();
// Apply the default pan/zoom position
applyTransform();
// Size the gesture canvas to the viewport
resizeOverlay();
window.addEventListener('resize', resizeOverlay);
startGestureTracking();
