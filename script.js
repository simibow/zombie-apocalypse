const video = document.getElementById("webcam");
const overlayCanvas = document.getElementById("overlayCanvas");
const overlayCtx = overlayCanvas.getContext("2d");
const gestureCursor = document.getElementById("gestureCursor");
const statusText = document.getElementById("statusText");

const HOLD_DURATION_MS = 800;
const ACTIVATION_COOLDOWN_MS = 900;

let hoverTarget = null;
let hoverStartTime = 0;
let lastActivationTime = 0;
let wasPinched = false;
let handDetected = false;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function setStatus(text) {
  statusText.textContent = text;
}

function resizeCanvas() {
  overlayCanvas.width = window.innerWidth;
  overlayCanvas.height = window.innerHeight;
}

function updateCursor(x, y, isTargeting, holdProgress) {
  gestureCursor.classList.remove("hidden");
  gestureCursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  gestureCursor.style.setProperty("--hold-progress", String(clamp(holdProgress, 0, 100)));
  gestureCursor.classList.toggle("targeting", isTargeting);
}

function hideCursor() {
  gestureCursor.classList.add("hidden");
  gestureCursor.style.setProperty("--hold-progress", "0");
  gestureCursor.classList.remove("targeting");
}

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

function activateTarget(target) {
  const action = target?.dataset?.action;
  if (!action) return;
  routeTo(action);
}

function drawHand(landmarks) {
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
  overlayCtx.lineWidth = 2;
  overlayCtx.strokeStyle = "rgba(193, 132, 79, 0.55)";
  overlayCtx.fillStyle = "rgba(231, 191, 147, 0.65)";

  const connections = window.HAND_CONNECTIONS || [];
  for (const [start, end] of connections) {
    const a = landmarks[start];
    const b = landmarks[end];
    overlayCtx.beginPath();
    overlayCtx.moveTo((1 - a.x) * overlayCanvas.width, a.y * overlayCanvas.height);
    overlayCtx.lineTo((1 - b.x) * overlayCanvas.width, b.y * overlayCanvas.height);
    overlayCtx.stroke();
  }

  for (const point of landmarks) {
    overlayCtx.beginPath();
    overlayCtx.arc((1 - point.x) * overlayCanvas.width, point.y * overlayCanvas.height, 3, 0, Math.PI * 2);
    overlayCtx.fill();
  }
}

function processGesture(landmarks) {
  const now = performance.now();
  const indexTip = landmarks[8];
  const thumbTip = landmarks[4];
  const cursorX = (1 - indexTip.x) * window.innerWidth;
  const cursorY = indexTip.y * window.innerHeight;

  const target = getHoveredTarget(cursorX, cursorY);
  if (target !== hoverTarget) {
    if (hoverTarget) hoverTarget.classList.remove("hovered");
    hoverTarget = target;
    hoverStartTime = now;
  }

  let holdProgress = 0;
  if (hoverTarget) {
    hoverTarget.classList.add("hovered");
    holdProgress = ((now - hoverStartTime) / HOLD_DURATION_MS) * 100;
  }

  updateCursor(cursorX, cursorY, Boolean(hoverTarget), holdProgress);

  const distance = Math.hypot(
    thumbTip.x - indexTip.x,
    thumbTip.y - indexTip.y,
    thumbTip.z - indexTip.z
  );
  const isPinched = distance < 0.055;
  const canActivate = now - lastActivationTime > ACTIVATION_COOLDOWN_MS;
  const holdCompleted = hoverTarget && holdProgress >= 100;
  const pinchTriggered = hoverTarget && isPinched && !wasPinched;

  if ((holdCompleted || pinchTriggered) && canActivate) {
    activateTarget(hoverTarget);
    lastActivationTime = now;
    hoverStartTime = now;
  }

  wasPinched = isPinched;
}

function onHandsResults(results) {
  const landmarks = results.multiHandLandmarks?.[0];

  if (!landmarks) {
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

  if (!handDetected) {
    setStatus("Hand detected. Hover and hold over MAP, HEALTH SCAN, or TRAIN MODE.");
  }

  handDetected = true;
  drawHand(landmarks);
  processGesture(landmarks);
}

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

  const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
  });

  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.7
  });

  hands.onResults(onHandsResults);

  const camera = new Camera(video, {
    onFrame: async () => {
      await hands.send({ image: video });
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
