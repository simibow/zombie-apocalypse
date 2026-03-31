const video = document.getElementById("webcam");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const scanBtn = document.getElementById("scanBtn");
const resultsDiv = document.getElementById("results");
const instructionsBtn = document.getElementById("instructionsBtn");
const modal = document.getElementById("modal");
const instructionsText = document.getElementById("instructionsText");

let lastData = null;

// ================= CAMERA =================
async function setupCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({ video: true });
  video.srcObject = stream;
}

setupCamera();

// ================= GESTURE TRACKING =================
const hands = new Hands({
  locateFile: (file) =>
    `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
  maxNumHands: 1,
  minDetectionConfidence: 0.7,
  minTrackingConfidence: 0.7
});

hands.onResults(results => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (results.multiHandLandmarks) {
    for (const landmarks of results.multiHandLandmarks) {
      const x = landmarks[8].x * window.innerWidth;
      const y = landmarks[8].y * window.innerHeight;

      // Draw pointer
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, 2 * Math.PI);
      ctx.fillStyle = "cyan";
      ctx.fill();

      // Simple "click" gesture: index finger close to thumb
      const thumb = landmarks[4];
      const index = landmarks[8];
      const distance = Math.hypot(
        thumb.x - index.x,
        thumb.y - index.y
      );

      if (distance < 0.05) {
        triggerScan();
      }
    }
  }
});

const camera = new Camera(video, {
  onFrame: async () => {
    await hands.send({ image: video });
  },
  width: 640,
  height: 480
});

camera.start();

// ================= SCAN =================
scanBtn.onclick = triggerScan;

function triggerScan() {
  if (document.getElementById("scanLine")) return;

  const line = document.createElement("div");
  line.id = "scanLine";
  document.body.appendChild(line);

  setTimeout(() => {
    line.remove();
    generateResults();
  }, 2000);
}

// ================= DATA =================
function generateResults() {
  const heartbeat = Math.floor(60 + Math.random() * 60);
  const temp = (36 + Math.random() * 3).toFixed(1);
  const exhaustion = Math.floor(Math.random() * 10) + 1;
  const health = Math.floor(Math.random() * 100) + 1;

  const wounds = ["No wounds detected", "Minor wounds detected", "Major wounds detected"];
  const wound = wounds[Math.floor(Math.random() * wounds.length)];

  const recovery = Math.floor(exhaustion * (Math.random() * 10));

  lastData = { heartbeat, temp, exhaustion, health, wound };

  resultsDiv.classList.remove("hidden");
  instructionsBtn.classList.remove("hidden");

  resultsDiv.innerHTML = `
    Heartbeat: ${heartbeat} BPM<br>
    Temperature: ${temp} °C<br>
    Exhaustion: ${exhaustion}/10<br>
    Recovery Time: ${recovery} hrs<br>
    Overall Health: ${health}%<br>
    Wound Check: ${wound}
  `;
}

// ================= INSTRUCTIONS =================
instructionsBtn.onclick = () => {
  const d = lastData;
  let advice = "";

  if (d.heartbeat > 100)
    advice += "• Do breathing exercises<br>";

  if (d.exhaustion >= 7)
    advice += "• You need 2 days bed rest<br>";
  else if (d.exhaustion >= 5)
    advice += "• You should rest<br>";
  else
    advice += "• No urgent rest needed<br>";

  if (d.health < 25)
    advice += "• Seek critical medical care<br>";
  else if (d.health < 50)
    advice += "• Rest or take medication<br>";

  if (d.temp > 38)
    advice += "• Seek medication<br>";
  else if (d.temp > 37)
    advice += "• Use cooling methods<br>";

  if (d.wound.includes("Minor"))
    advice += "• Clean and monitor wounds<br>";
  else if (d.wound.includes("Major"))
    advice += "• Seek medical attention<br>";

  instructionsText.innerHTML = advice;
  modal.classList.remove("hidden");
};

function closeModal() {
  modal.classList.add("hidden");
}