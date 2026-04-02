// ─── Hue sensor config ─────────────────────────────────
const HUE_MOTION_RID  = 'b45259b5-d7ec-40ae-9d9c-8da7a1658041';

// ─── Sensor definitions ────────────────────────────────
// Add/move sensors here. x/y match the SVG coordinates above.
const SENSORS = {
  S1: { id: 'S1', label: 'Sensor S1', room: '2.506', x: 430, y: 505,
        hueRid: HUE_MOTION_RID, // real motion from Hue
        notes: 'Corridor between rooms 2.507 and 2.508' },
  S2: { id: 'S2', label: 'Sensor S2', room: '2.501', x: 437, y: 130,
        hueRid: null, // no Hue sensor wired here yet
        notes: 'North-east office room 2.501' },
  S3: { id: 'S3', label: 'Sensor S3', room: '2.402', x: 720, y: 395,
        hueRid: null,
        notes: 'Wing B — large room 2.402' },
  S4: { id: 'S4', label: 'Sensor S4', room: 'Corridor', x: 300, y: 342,
        hueRid: null,
        notes: 'Central stairwell corridor' },
};

// ─── Room metadata ─────────────────────────────────────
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
};

// ─── State ─────────────────────────────────────────────
const state = {
  motion: false,        // from Hue
  woz: {},              // { sensorId: bool } — wizard of oz heat per sensor
  polling: false,
  timer: null,
  activeSensor: null,
};

// ─── Pan & Zoom ────────────────────────────────────────
const canvas = document.getElementById('mapCanvas');
const wrap   = document.getElementById('mapWrap');
let tx = 40, ty = 20, scale = 1;
let dragging = false, startX, startY, startTx, startTy;

function applyTransform() {
  canvas.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`;
}

wrap.addEventListener('mousedown', e => {
  if (e.target.closest('.sensor-group') || e.target.closest('.room')) return;
  dragging = true; startX = e.clientX; startY = e.clientY; startTx = tx; startTy = ty;
});
window.addEventListener('mousemove', e => {
  if (!dragging) return;
  tx = startTx + (e.clientX - startX);
  ty = startTy + (e.clientY - startY);
  applyTransform();
});
window.addEventListener('mouseup', () => dragging = false);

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

// Touch pan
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

function zoom(f) {
  const cx = wrap.clientWidth / 2, cy = wrap.clientHeight / 2;
  tx = cx - (cx - tx) * f;
  ty = cy - (cy - ty) * f;
  scale = Math.min(3, Math.max(0.3, scale * f));
  applyTransform();
}

function resetView() {
  tx = 40; ty = 20; scale = 1;
  applyTransform();
}

// ─── Room clicks ────────────────────────────────────────
document.querySelectorAll('.room').forEach(el => {
  el.addEventListener('click', () => {
    const rid = el.dataset.room;
    openRoomModal(rid);
    document.querySelectorAll('.room').forEach(r => r.classList.remove('selected'));
    el.classList.add('selected');
  });
});

function openRoomModal(rid) {
  const room = ROOMS[rid] || { name: rid, type: '—', capacity: null };
  document.getElementById('modalRoomId').textContent = rid;
  document.getElementById('modalRoomName').textContent = room.name + ' · ' + room.type;

  // Find sensors in this room
  const sensors = Object.values(SENSORS).filter(s => s.room === rid);
  const sensorsHtml = sensors.length
    ? sensors.map(s => sensorRowHtml(s)).join('')
    : '<div style="font-size:12px;color:var(--muted);padding:10px 0">No sensor assigned to this room.</div>';

  document.getElementById('modalSensors').innerHTML = sensorsHtml;

  const meta = [];
  if (room.capacity) meta.push(`<b>${room.capacity}</b> person capacity`);
  meta.push(`Room ID: <b>${rid}</b>`);
  document.getElementById('modalMeta').innerHTML = meta.join(' &nbsp;·&nbsp; ');

  document.getElementById('wozRow').style.display = sensors.length ? 'flex' : 'none';

  if (sensors.length) {
    state.activeSensor = sensors[0].id;
    refreshWozToggle();
  }

  document.getElementById('modal').classList.add('open');
}

function sensorRowHtml(s) {
  const motion = s.hueRid ? state.motion : false;
  const heat   = state.woz[s.id] || false;
  return `
    <div class="sensor-row">
      <span class="sensor-row-label">📡 ${s.label}</span>
      <span class="sensor-row-val ${motion ? 'motion-yes' : 'motion-no'}">
        ${motion ? '● Motion' : '○ No motion'}
      </span>
    </div>
    <div class="sensor-row">
      <span class="sensor-row-label">🌡 Heat presence</span>
      <span class="sensor-row-val ${heat ? 'heat-yes' : 'heat-no'}">
        ${heat ? '● Warm' : '○ Cool'}
      </span>
    </div>`;
}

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

function closeModal() {
  document.getElementById('modal').classList.remove('open');
  document.querySelectorAll('.room').forEach(r => r.classList.remove('selected'));
  state.activeSensor = null;
}

// ─── Wizard of Oz toggle ────────────────────────────────
function toggleWoz() {
  if (!state.activeSensor) return;
  state.woz[state.activeSensor] = !state.woz[state.activeSensor];
  refreshWozToggle();
  updateSensorDots();
  // Refresh modal content
  const s = SENSORS[state.activeSensor];
  document.getElementById('modalSensors').innerHTML = sensorRowHtml(s);
}

function refreshWozToggle() {
  const toggle = document.getElementById('wozToggle');
  const on = state.woz[state.activeSensor] || false;
  toggle.className = 'toggle' + (on ? ' on' : '');
}

// ─── Sensor dot rendering ──────────────────────────────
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

// ─── Hue polling ───────────────────────────────────────
// function ip()  { return document.getElementById('cfgIp').value.trim(); }
// function key() { return document.getElementById('cfgKey').value.trim(); }

function togglePoll() {
  state.polling ? stopPoll() : startPoll();
  console.log("toggled polling")
}

function startPoll() {
//   if (!key()) { alert('Enter your hue-application-key first'); return; }
  state.polling = true;
  document.getElementById('pollBtn').textContent = '⏹ Stop';
  document.getElementById('pollBtn').classList.add('stop');
  setStatus('connecting', 'Connecting…');
  console.log("started polling")
  doPoll();
  state.timer = setInterval(doPoll, 2500);
}

function stopPoll() {
  state.polling = false;
  clearInterval(state.timer);
  document.getElementById('pollBtn').textContent = '▶ Start';
  document.getElementById('pollBtn').classList.remove('stop');
  setStatus('idle', 'Idle');
  console.log("stopped polling")
}

async function doPoll() {
  try {
    // const url = `/api/hue?ip=${encodeURIComponent(ip())}&resource=motion&rid=${HUE_MOTION_RID}`;
    // const res = await fetch(url, { headers: { 'hue-application-key': key() } });
    const url = `/api/hue?resource=motion&rid=${HUE_MOTION_RID}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.motion = data.data[0]?.motion?.motion ?? false;
    setStatus('connected', state.motion ? 'Motion detected!' : 'Live');
    console.log("Motion detected!")
    updateSensorDots();
  } catch (e) {
    setStatus('error', 'Error');
  }
}

function setStatus(s, label) {
  const dot = document.getElementById('sDot');
  dot.className = 'sdot' + (s === 'connected' ? ' on' : s === 'error' ? ' err' : '');
//   document.getElementById('sLabel').textContent = label;
}

// ─── Init ──────────────────────────────────────────────
updateSensorDots();
applyTransform();