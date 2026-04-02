// Element ref
const video = document.getElementById("webcam");
const overlayCanvas = document.getElementById("overlayCanvas");
const overlayCtx = overlayCanvas.getContext("2d");
const gestureCursor = document.getElementById("gestureCursor");
const statusText = document.getElementById("statusText");

// Gesture timing constarints
// How long (in ms) the user must hover over a button before it activates
const HOLD_DURATION_MS = 1000;
// Minimum time (in ms) between two activations, prevents double-triggers
const ACTIVATION_COOLDOWN_MS = 1000;

// Gesture state
// The DOM element currently being hovered
let hoverTarget = null;
// Timestamp when hovering over current target began
let hoverStartTime = 0;
// Timestamp of the last successful activation
let lastActivationTime = 0;
// Tracks pinch state from previous frame (for edge detection)
let wasPinched = false;
// Whether a hand is currently visible in the camera
let handDetected = false;

// Clamps a value between min and max
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Updates the status text shown to the user
function setStatus(text) {
  statusText.textContent = text;
}

// Resizes the overlay canvas to always match the viewport (called on load and resize)
function resizeCanvas() {
  overlayCanvas.width = window.innerWidth;
  overlayCanvas.height = window.innerHeight;
}

// Moves and updates the gesture cursor dot to follow the index fingertip.
// holdProgress (0–100) fills the circular progress ring around the cursor.
// isTargeting adds a highlight style when hovering over a button.
function updateCursor(x, y, isTargeting, holdProgress) {
  gestureCursor.classList.remove("hidden");
  gestureCursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  gestureCursor.style.setProperty("--hold-progress", String(clamp(holdProgress, 0, 100)));
  gestureCursor.classList.toggle("targeting", isTargeting);
}

// Hides the cursor and resets its progress ring (called when hand leaves frame)
function hideCursor() {
  gestureCursor.classList.add("hidden");
  gestureCursor.style.setProperty("--hold-progress", "0");
  gestureCursor.classList.remove("targeting");
}

// Checks which gesture-target element (if any) contains the given screen coordinates.
// Uses getBoundingClientRect() so the hit area matches the element's CSS layout box.
// NOTE: if buttons appear wider than their visual size, the CSS width of .action-button
// is wider than the visible SVG graphic — see style.css fix above.
function getHoveredTarget(x, y) {
  const targets = Array.from(document.querySelectorAll(".gesture-target"));
  for (const element of targets) {
    const rect = element.getBoundingClientRect();
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return element;
    }
  }
  return null;
}

// Maps a button's data-action value to a URL and navigates there after a short delay.
// The delay gives the status text time to update visually before the page changes.
function routeTo(action) {
  const routes = {
    map: "./map/",
    health: "./health-scan/",
    train: "./train/"
  };
  const destination = routes[action];
  if (!destination) return;
  setStatus(`Opening ${action.toUpperCase()}...`);
  window.setTimeout(() => {
    window.location.href = destination;
  }, 180);
}

// Reads the data-action attribute from a gesture target and calls routeTo()
function activateTarget(target) {
  const action = target?.dataset?.action;
  if (!action) return;
  routeTo(action);
}

// Draws the hand skeleton (bones + joint dots) onto the overlay canvas.
// Coordinates are mirrored on the X axis (1 - x) to match the CSS-mirrored webcam feed.
function drawHand(landmarks) {
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
  overlayCtx.lineWidth = 2;
  overlayCtx.strokeStyle = "rgba(193, 132, 79, 0.55)";
  overlayCtx.fillStyle = "rgba(231, 191, 147, 0.65)";

  // Draw lines between connected landmark pairs (knuckles, finger bones, etc.)
  const connections = window.HAND_CONNECTIONS || [];
  for (const [start, end] of connections) {
    const a = landmarks[start];
    const b = landmarks[end];
    overlayCtx.beginPath();
    overlayCtx.moveTo((1 - a.x) * overlayCanvas.width, a.y * overlayCanvas.height);
    overlayCtx.lineTo((1 - b.x) * overlayCanvas.width, b.y * overlayCanvas.height);
    overlayCtx.stroke();
  }

  // Draw a filled circle at each landmark (joint) position
  for (const point of landmarks) {
    overlayCtx.beginPath();
    overlayCtx.arc((1 - point.x) * overlayCanvas.width, point.y * overlayCanvas.height, 3, 0, Math.PI * 2);
    overlayCtx.fill();
  }
}

// Called every frame with the 21 hand landmarks from MediaPipe.
// Tracks which button the index fingertip is hovering over, calculates hold progress,
// and triggers activation on either a completed hold or a pinch gesture.
function processGesture(landmarks) {
  const now = performance.now();
  // Landmark 8 = index fingertip, landmark 4 = thumb tip
  const indexTip = landmarks[8];
  const thumbTip = landmarks[4];
  // Convert normalised MediaPipe coordinates (0–1) to screen pixels, mirrored on X
  const cursorX = (1 - indexTip.x) * window.innerWidth;
  const cursorY = indexTip.y * window.innerHeight;

  // Check if the fingertip is over a gesture target
  const target = getHoveredTarget(cursorX, cursorY);
  // If the hovered target changed, reset the hold timer
  if (target !== hoverTarget) {
    if (hoverTarget) hoverTarget.classList.remove("hovered");
    hoverTarget = target;
    hoverStartTime = now;
  }

  // Calculate how far through the hold duration we are (0–100%)
  let holdProgress = 0;
  if (hoverTarget) {
    hoverTarget.classList.add("hovered");
    holdProgress = ((now - hoverStartTime) / HOLD_DURATION_MS) * 100;
  }

  updateCursor(cursorX, cursorY, Boolean(hoverTarget), holdProgress);

  // Measure 3D distance between index tip and thumb tip to detect a pinch
  const distance = Math.hypot(
    thumbTip.x - indexTip.x,
    thumbTip.y - indexTip.y,
    thumbTip.z - indexTip.z
  );
  const isPinched = distance < 0.055;
  const canActivate = now - lastActivationTime > ACTIVATION_COOLDOWN_MS;
  const holdCompleted = hoverTarget && holdProgress >= 100;
  // pinchTriggered fires only on the frame the pinch begins (edge detection via wasPinched)
  const pinchTriggered = hoverTarget && isPinched && !wasPinched;

  // Activate if hold completed OR pinch just started, and cooldown has elapsed
  if ((holdCompleted || pinchTriggered) && canActivate) {
    activateTarget(hoverTarget);
    lastActivationTime = now;
    // reset hold so it doesn't re-trigger immediately
    hoverStartTime = now;
  }

  wasPinched = isPinched;
}

// Called by MediaPipe Hands each frame with detection results.
// Handles the case where no hand is visible, and dispatches to drawHand/processGesture
// when a hand is detected.
function onHandsResults(results) {
  const landmarks = results.multiHandLandmarks?.[0];

  if (!landmarks) {
    // Hand has left the frame
    if (handDetected) {
      setStatus("Hand lost. Raise your hand to choose a mode.");
    }
    handDetected = false;
    overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    hideCursor();
    if (hoverTarget) hoverTarget.classList.remove("hovered");
    hoverTarget = null;
    wasPinched = false;
    return;
  }

  // Hand just appeared
  if (!handDetected) {
    setStatus("Hand detected. Hover and hold over MAP, HEALTH SCAN, or TRAIN MODE.");
  }

  handDetected = true;
  drawHand(landmarks);
  processGesture(landmarks);
}

// Sets up MediaPipe Hands, connects it to the webcam stream, and starts the camera.
// MediaPipe will call onHandsResults() every frame automatically once running.
async function startDashboard() {
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus("Camera API unavailable in this browser.");
    return;
  }
  if (typeof window.Hands === "undefined" || typeof window.Camera === "undefined") {
    setStatus("Gesture tracking libraries failed to load.");
    return;
  }

  resizeCanvas();
  setStatus("Initializing camera...");

  // Configure MediaPipe Hands model
  const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
  });

  hands.setOptions({
    maxNumHands: 1, // Only track one hand at a time
    modelComplexity: 1, // 0 = lite, 1 = full accuracy
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.7
  });

  hands.onResults(onHandsResults);

  // Connect MediaPipe to the webcam using MediaPipe's Camera utility
  const camera = new Camera(video, {
    onFrame: async () => {
      await hands.send({ image: video }); // Send each frame to the Hands model
    },
    width: 1280,
    height: 720
  });

  try {
    await camera.start();
    setStatus("Camera active. Hover and hold over a mode to enter.");
  } catch (error) {
    console.error(error);
    setStatus("Camera permission denied or unavailable.");
  }
}

window.addEventListener("resize", resizeCanvas);
startDashboard();
