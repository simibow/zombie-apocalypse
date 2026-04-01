const app = document.getElementById("app");
const video = document.getElementById("webcam");
const overlayCanvas = document.getElementById("overlayCanvas");
const overlayCtx = overlayCanvas.getContext("2d"); //drawing tool for the canvas (it's used for the hand "skeleton")

// Gets the interactive elements
const scanBtn = document.getElementById("scanBtn");
const instructionsBtn = document.getElementById("instructionsBtn");
const scanBeam = document.getElementById("scanBeam");
const resultsPanel = document.getElementById("resultsPanel");
const statusText = document.getElementById("statusText");
const gestureCursor = document.getElementById("gestureCursor");
const modal = document.getElementById("modal");
const closeModalBtn = document.getElementById("closeModalBtn");
const instructionsText = document.getElementById("instructionsText");

// Gets placeholders where the after scanned values are shown
const heartbeatValue = document.getElementById("heartbeatValue");
const temperatureValue = document.getElementById("temperatureValue");
const exhaustionValue = document.getElementById("exhaustionValue");
const recoveryValue = document.getElementById("recoveryValue");
const healthValue = document.getElementById("healthValue");
const woundValue = document.getElementById("woundValue");

const HOLD_DURATION_MS = 900; // Hover for 900ms to trigger a button
const ACTIVATION_COOLDOWN_MS = 1000; // Meant to stop multiple follow-up triggers

// The state of the hand 
let handDetected = false; // Is the hand visible on the screen 
let isScanning = false; // Is a scan running 
let hoverTarget = null; // Which button is hovered
let hoverStartTime = 0; // How long have you been hovering over an element
let lastActivationTime = 0; // Check for the cooldown timer
let wasPinched = false; // Pinch state 
let lastData = null; // Latest scan data 

// Keeps the numbers inside a min-max range 
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Generates the fake vitals DETAIL
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min, max) {
  return Math.random() * (max - min) + min;
}

// Generates wound state; if it's around 30% then none, if 56% minor, if 14% major wounds
function pickWoundState() {
  const roll = Math.random();
  if (roll < 0.30) return "No wounds detected";
  if (roll < 0.86) return "Minor wounds detected";
  return "Major wounds detected";
}

// Updates the message 
function setStatus(text) {
  statusText.textContent = text;
}

// Makes the "drawing canvas" or where your hands are detected the same size as the screen
function resizeCanvas() {
  overlayCanvas.width = window.innerWidth;
  overlayCanvas.height = window.innerHeight;
}

// Resets the hover target and cursor progress circle after hovering out
function clearHoverState() {
  if (hoverTarget) {
    hoverTarget.classList.remove("hovered");
  }
  hoverTarget = null;
  hoverStartTime = 0;
  gestureCursor.style.setProperty("--hold-progress", "0");
  gestureCursor.classList.remove("targeting");
}

// DETAIL
function getEligibleTargets() {
  const allTargets = Array.from(document.querySelectorAll(".gesture-target"));
  const isModalVisible = !modal.classList.contains("hidden");
  return allTargets.filter((target) => {
    const hidden = target.classList.contains("hidden") || target.classList.contains("locked");
    if (hidden) return false;
    const insideModal = Boolean(target.closest(".modal"));
    if (isModalVisible) return insideModal;
    return !insideModal;
  });
}

// DETAIL
function getHoveredTarget(x, y) {
  const candidates = getEligibleTargets();
  for (const element of candidates) {
    const rect = element.getBoundingClientRect();
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return element;
    }
  }
  return null;
}

// DETAIL
function getActiveHoldDuration() {
  const isModalVisible = !modal.classList.contains("hidden");
  return isModalVisible ? 550 : HOLD_DURATION_MS;
}

// The cursor gets shown and moved DETAIL
function updateCursor(x, y, isTargeting, holdProgress) {
  gestureCursor.classList.remove("hidden");
  gestureCursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  gestureCursor.style.setProperty("--hold-progress", String(clamp(holdProgress, 0, 100)));
  if (isTargeting) {
    gestureCursor.classList.add("targeting");
  } else {
    gestureCursor.classList.remove("targeting");
  }
}

// When a hand is not detected the cursor is hidden and reset 
function hideCursor() {
  gestureCursor.classList.add("hidden");
  gestureCursor.style.setProperty("--hold-progress", "0");
  gestureCursor.classList.remove("targeting");
}

// Generates random measurements within certain limits 
// The recovery and the health are calculated based on the other values for more precision and realism in the values and recommendations
function generateVitals() {
  const heartbeat = Math.random() < 0.8 ? randomInt(60, 100) : randomInt(101, 120);
  const temperature = Number(randomFloat(36.0, 39.0).toFixed(1));
  const exhaustion = randomInt(1, 10);
  const wound = pickWoundState();

  // The recovery time is calculated based on the exhaustion, the fever, the detected wounds and is min-max 1-72 hours
  let recovery = exhaustion * 5 + randomInt(1, 12);
  if (temperature > 38) recovery += 12;
  if (wound === "Minor wounds detected") recovery += 6;
  if (wound === "Major wounds detected") recovery += 18;
  recovery = clamp(recovery, 1, 72);

  // The health starts at 100 and drops based on the exhaustion, temp, heratbeat, wounds, gets rounded and kept in a range of 1-100
  let health = 100;
  health -= exhaustion * 7;
  health -= Math.max(0, (temperature - 36.8) * 16);
  health -= Math.max(0, heartbeat - 100) * 1.2;
  if (wound === "Minor wounds detected") health -= 12;
  if (wound === "Major wounds detected") health -= 30;
  health += randomInt(-5, 5);
  health = Math.round(clamp(health, 1, 100));

  // Returns all of the values it generated aka the whole vitals object
  return {
    heartbeat,
    temperature,
    exhaustion,
    recovery,
    health,
    wound
  };
}

// Writes the received values in the UI with the according measurements 
function renderVitals(data) {
  heartbeatValue.textContent = `${data.heartbeat} BPM`;
  temperatureValue.textContent = `${data.temperature.toFixed(1)} °C`;
  exhaustionValue.textContent = `${data.exhaustion}/10`;
  recoveryValue.textContent = `${data.recovery} hrs`;
  healthValue.textContent = `${data.health}%`;
  woundValue.textContent = data.wound;
  // Shows the panel with the vitals and the button for instructions
  resultsPanel.classList.remove("hidden");
  instructionsBtn.classList.remove("hidden");
}

// Writes the instructions in the instruction panel based on the generated values 
function buildInstructions(data) {
  const recommendations = [];

  // Rec. based on the heartbeat 
  if (data.heartbeat > 100) {
    recommendations.push(
      `Heartbeat ${data.heartbeat} BPM: Breathing exercise needed (pulse is high).`
    );
  } else {
    recommendations.push(
      `Heartbeat ${data.heartbeat} BPM: Stable, no action needed.`
    );
  }

  // Rec. based on the exhaustion
  if (data.exhaustion >= 7) {
    recommendations.push(
      `Exhaustion ${data.exhaustion}/10: At least 2 days bed rest (severe fatigue).`
    );
  } else if (data.exhaustion >= 5) {
    recommendations.push(
      `Exhaustion ${data.exhaustion}/10: Rest recommended (moderate fatigue).`
    );
  } else {
    recommendations.push(
      `Exhaustion ${data.exhaustion}/10: No urgent rest needed.`
    );
  }

  // Rec. based on the overall health
  if (data.health < 25) {
    recommendations.push(
      `Overall Health ${data.health}%: Seek critical medical care (dangerously low).`
    );
  } else if (data.health < 50) {
    recommendations.push(
      `Overall Health ${data.health}%: Rest or medication needed (below safe baseline).`
    );
  } else {
    recommendations.push(
      `Overall Health ${data.health}%: Acceptable, continue monitoring.`
    );
  }

  // Rec. based on the temp
  if (data.temperature > 38) {
    recommendations.push(
      `Temperature ${data.temperature.toFixed(1)} °C: Medication + cooling needed (fever range).`
    );
  } else if (data.temperature > 37) {
    recommendations.push(
      `Temperature ${data.temperature.toFixed(1)} °C: Cooling advised (above normal).`
    );
  } else {
    recommendations.push(
      `Temperature ${data.temperature.toFixed(1)} °C: Normal, no action needed.`
    );
  }

  // Rec. based on the wound state
  if (data.wound.includes("Minor")) {
    recommendations.push(
      `Wounds: Minor wounds detected, clean and monitor (infection risk).`
    );
  } else if (data.wound.includes("Major")) {
    recommendations.push(
      `Wounds: Major wounds detected, seek medical attention now.`
    );
  } else {
    recommendations.push(
      `Wounds: No wounds detected, no treatment needed.`
    );
  }

  // Rec. based on the recovery time
  recommendations.push(
    `Recovery ${data.recovery} hrs: Limit activity until this window passes.`
  );

  return recommendations.map((line) => `• ${line}`).join("<br>");
}

// Hides the instructions panel and resets the interactions 
function closeModal() {
  modal.classList.add("hidden");
  clearHoverState();
  lastActivationTime = 0;
  setStatus("Modal closed. Hover and hold over SCAN for another pass.");
}

// If a scan hasn't been done yet then give instructions on scanning first 
// If it has been done show the values from the latest scan 
function openInstructions() {
  if (!lastData) {
    setStatus("Complete a scan first.");
    return;
  }
  instructionsText.innerHTML = buildInstructions(lastData);
  modal.classList.remove("hidden");
  clearHoverState();
  lastActivationTime = 0;
  setStatus("Hover and hold on Close to return.");
}

// The action for the end of the scan; generate the values, store them, render them and then give the user instructions
function completeScan() {
  const data = generateVitals();
  lastData = data;
  renderVitals(data);
  setStatus("Scan complete. Hover and hold over Instructions for guidance.");
}

//
function triggerScan() {
  if (isScanning) return;
  isScanning = true;
  scanBtn.classList.add("locked");
  instructionsBtn.classList.add("locked");
  app.classList.add("scanning");
  scanBeam.classList.add("active");
  setStatus("Scanning in progress...");

  window.setTimeout(() => {
    scanBeam.classList.remove("active");
    app.classList.remove("scanning");
    isScanning = false;
    scanBtn.classList.remove("locked");
    instructionsBtn.classList.remove("locked");
    completeScan();
  }, 2400);
}

function activateTarget(target) {
  const action = target?.dataset?.action;
  if (!action) return;
  if (action === "scan") triggerScan();
  if (action === "instructions") openInstructions();
  if (action === "close-modal") closeModal();
  if (action === "dashboard") window.location.href = "../";
}

function drawHand(landmarks) {
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
  overlayCtx.lineWidth = 2;
  overlayCtx.strokeStyle = "rgba(193, 132, 79, 0.55)";
  overlayCtx.fillStyle = "rgba(231, 191, 147, 0.65)";

  const connections = window.HAND_CONNECTIONS || [];
  for (const [start, end] of connections) {
    const startPoint = landmarks[start];
    const endPoint = landmarks[end];
    const startX = (1 - startPoint.x) * overlayCanvas.width;
    const startY = startPoint.y * overlayCanvas.height;
    const endX = (1 - endPoint.x) * overlayCanvas.width;
    const endY = endPoint.y * overlayCanvas.height;

    overlayCtx.beginPath();
    overlayCtx.moveTo(startX, startY);
    overlayCtx.lineTo(endX, endY);
    overlayCtx.stroke();
  }

  for (const point of landmarks) {
    const x = (1 - point.x) * overlayCanvas.width;
    const y = point.y * overlayCanvas.height;
    overlayCtx.beginPath();
    overlayCtx.arc(x, y, 3, 0, Math.PI * 2);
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
  const holdDuration = getActiveHoldDuration();
  if (hoverTarget) {
    hoverTarget.classList.add("hovered");
    holdProgress = ((now - hoverStartTime) / holdDuration) * 100;
  }

  updateCursor(cursorX, cursorY, Boolean(hoverTarget), holdProgress);

  const distance = Math.hypot(
    thumbTip.x - indexTip.x,
    thumbTip.y - indexTip.y,
    thumbTip.z - indexTip.z
  );
  const isPinched = distance < 0.055;
  const cooldown = hoverTarget?.dataset?.action === "close-modal" ? 250 : ACTIVATION_COOLDOWN_MS;
  const canActivate = now - lastActivationTime > cooldown;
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
      setStatus("Hand lost. Raise your hand to continue.");
    }
    handDetected = false;
    overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    clearHoverState();
    hideCursor();
    wasPinched = false;
    return;
  }

  if (!handDetected) {
    setStatus("Hand detected. Hover and hold over the highlighted controls.");
  }

  handDetected = true;
  drawHand(landmarks);
  processGesture(landmarks);
}

async function startScanner() {
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus("Camera API unavailable in this browser.");
    return;
  }
  if (typeof window.Hands === "undefined" || typeof window.Camera === "undefined") {
    setStatus("Gesture tracking libraries failed to load.");
    return;
  }

  setStatus("Initializing camera...");
  resizeCanvas();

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
    setStatus("Camera active. Hover and hold over SCAN to begin.");
  } catch (error) {
    console.error(error);
    setStatus("Camera permission denied or unavailable.");
  }
}

window.addEventListener("resize", resizeCanvas);

scanBtn.classList.remove("hidden");
closeModalBtn.classList.remove("hidden");

startScanner();
