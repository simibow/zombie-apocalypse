(function(){
    // ----- GAME CONFIG -----
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    
    const GAME_W = 1000;
    const GAME_H = 600;
    canvas.width = GAME_W;
    canvas.height = GAME_H;
    
    // Game state
    let score = 0;
    let health = 5;
    let gameOver = false;
    let currentZombie = null;        // Only ONE zombie at a time
    let zombieSpawnTimer = 0;
    let zombieLifeTimer = 0;           // Countdown before losing life
    const ZOMBIE_LIFESPAN = 5.0;       // 5 seconds to kill or lose life
    
    // Hand tracking states
    let isAiming = false;
    let isShooting = false;
    let currentAimX = GAME_W/2;
    let currentAimY = GAME_H/2;
    
    // Shooting cooldown
    let shootCooldown = 0;
    const SHOOT_DELAY_FRAMES = 10;     // ~0.16 sec at 60fps
    
    // Zombie parameters - BIGGER SIZE
    const ZOMBIE_RADIUS = 52;           // Much larger zombie
    const ZOMBIE_SPEED = 1.2;           // Slightly slower to make aiming fair
    
    // UI Elements
    const scoreSpan = document.getElementById('scoreValue');
    const healthSpan = document.getElementById('healthValue');
    const timerSpan = document.getElementById('timerValue');
    const aimStateSpan = document.getElementById('aimState');
    const shootStateSpan = document.getElementById('shootState');
    const aimLed = document.getElementById('aimLed');
    const fireLed = document.getElementById('fireLed');
    const restartBtn = document.getElementById('restartButton');
    const instructionDiv = document.getElementById('instructionBox');
    
    let lastTimestamp = 0;
    let lastFrameTime = performance.now();
    
    // ---- Helper functions ----
    function updateUI() {
        scoreSpan.innerText = score;
        healthSpan.innerText = health;
        aimStateSpan.innerText = isAiming ? "✅" : "❌";
        shootStateSpan.innerText = isShooting ? "🔥" : "❌";
        if(isAiming) aimLed.classList.add('active');
        else aimLed.classList.remove('active');
        if(isShooting) {
            fireLed.classList.add('active');
            setTimeout(() => fireLed.classList.remove('active'), 150);
        } else {
            fireLed.classList.remove('active');
        }
    }
    
    // Spawn a single zombie at random edge position
    function spawnSingleZombie() {
        if(gameOver) return;
        if(currentZombie !== null) return; // already have a zombie
        
        let side = Math.floor(Math.random() * 4);
        let x, y;
        const padding = 30;
        if(side === 0) { // left
            x = -ZOMBIE_RADIUS - padding;
            y = Math.random() * (GAME_H - 2*ZOMBIE_RADIUS) + ZOMBIE_RADIUS;
        } else if(side === 1) { // right
            x = GAME_W + ZOMBIE_RADIUS + padding;
            y = Math.random() * (GAME_H - 2*ZOMBIE_RADIUS) + ZOMBIE_RADIUS;
        } else if(side === 2) { // top
            x = Math.random() * (GAME_W - 2*ZOMBIE_RADIUS) + ZOMBIE_RADIUS;
            y = -ZOMBIE_RADIUS - padding;
        } else { // bottom
            x = Math.random() * (GAME_W - 2*ZOMBIE_RADIUS) + ZOMBIE_RADIUS;
            y = GAME_H + ZOMBIE_RADIUS + padding;
        }
        
        currentZombie = {
            x: x, y: y,
            radius: ZOMBIE_RADIUS,
            hp: 1
        };
        zombieLifeTimer = ZOMBIE_LIFESPAN; // reset timer to 5 seconds
    }
    
    // Update zombie movement - chases the aiming reticle
    function updateZombie(deltaTime) {
        if(gameOver) return;
        if(currentZombie === null) return;
        
        const z = currentZombie;
        const dx = currentAimX - z.x;
        const dy = currentAimY - z.y;
        const len = Math.hypot(dx, dy);
        if(len > 0.01) {
            const moveDistance = ZOMBIE_SPEED * deltaTime * 60; // normalize to ~60fps
            const move = Math.min(moveDistance, len - 5);
            if(move > 0) {
                z.x += (dx / len) * move;
                z.y += (dy / len) * move;
            }
        }
        
        // IMPORTANT: Zombie touching aim does NOT cause life loss anymore
        // Instead, life is lost ONLY when timer expires
        
        // Remove zombie if it goes too far off screen (to prevent edge cases)
        if(z.x < -400 || z.x > GAME_W+400 || z.y < -400 || z.y > GAME_H+400) {
            currentZombie = null;
        }
    }
    
    // Shooting: kills zombie if aim overlaps zombie
    function performShoot() {
        if(gameOver) return;
        if(currentZombie === null) return;
        
        const z = currentZombie;
        const dist = Math.hypot(z.x - currentAimX, z.y - currentAimY);
        // Kill if aim is within zombie radius + 20px (forgiving hitbox)
        if(dist < ZOMBIE_RADIUS + 20) {
            // Zombie eliminated!
            currentZombie = null;
            score++;
            updateUI();
            // Immediately spawn next zombie with a small delay
            zombieSpawnTimer = 15; // frames delay before next spawn
        }
    }
    
    // Update zombie lifespan timer
    function updateZombieTimer(deltaTime) {
        if(gameOver) return;
        if(currentZombie !== null) {
            zombieLifeTimer -= deltaTime;
            // Update UI timer display
            timerSpan.innerText = zombieLifeTimer.toFixed(1);
            
            if(zombieLifeTimer <= 0) {
                // Failed to kill zombie in time - lose a life
                health = Math.max(0, health - 1);
                currentZombie = null; // zombie disappears
                updateUI();
                
                if(health <= 0) {
                    gameOver = true;
                    timerSpan.innerText = "0.0";
                } else {
                    // Spawn next zombie after short delay
                    zombieSpawnTimer = 20;
                }
            }
        } else {
            timerSpan.innerText = "0.0";
        }
    }
    
    // Spawn management (only one zombie at a time)
    function updateSpawning() {
        if(gameOver) return;
        if(currentZombie === null && zombieSpawnTimer <= 0) {
            spawnSingleZombie();
        }
        if(zombieSpawnTimer > 0) {
            zombieSpawnTimer--;
        }
    }
    
    // Game logic per frame with delta time
    let lastUpdateTime = performance.now();
    function updateGame() {
        if(gameOver) return;
        
        const now = performance.now();
        let deltaTime = Math.min(0.033, (now - lastUpdateTime) / 1000); // cap at 33ms
        if(deltaTime <= 0) deltaTime = 0.016;
        lastUpdateTime = now;
        
        // Cooldown management
        if(shootCooldown > 0) shootCooldown--;
        
        // Shooting detection
        if(isShooting && shootCooldown === 0 && !gameOver) {
            performShoot();
            shootCooldown = SHOOT_DELAY_FRAMES;
        }
        
        // Update zombie movement
        updateZombie(deltaTime);
        
        // Update zombie lifespan timer
        updateZombieTimer(deltaTime);
        
        // Spawn logic (only one zombie at a time)
        updateSpawning();
    }
    
    // ---------- DRAW EVERYTHING ----------
    function draw() {
        ctx.clearRect(0, 0, GAME_W, GAME_H);
        
        // Dark gritty background
        ctx.fillStyle = "#1a2a1f";
        ctx.fillRect(0, 0, GAME_W, GAME_H);
        
        // Blood splatter texture effect
        ctx.fillStyle = "#3a2a2a";
        for(let i=0; i<200; i++) {
            if(i%7 === 0) {
                ctx.beginPath();
                ctx.arc((i*131)%GAME_W, (i*253)%GAME_H, 2, 0, Math.PI*2);
                ctx.fill();
            }
        }
        
        // Grid lines
        ctx.strokeStyle = "#4a6b4a";
        ctx.lineWidth = 0.5;
        for(let i=0; i<GAME_W; i+=60){
            ctx.beginPath();
            ctx.moveTo(i,0);
            ctx.lineTo(i,GAME_H);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0,i%GAME_H);
            ctx.lineTo(GAME_W,i%GAME_H);
            ctx.stroke();
        }
        
        // Draw the single zombie (if exists)
        if(currentZombie !== null) {
            const z = currentZombie;
            
            // Shadow
            ctx.shadowBlur = 8;
            ctx.shadowColor = "black";
            
            // Main zombie body - larger and menacing
            ctx.beginPath();
            ctx.arc(z.x, z.y, z.radius-5, 0, Math.PI*2);
            ctx.fillStyle = "#3a754a";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(z.x, z.y, z.radius-8, 0, Math.PI*2);
            ctx.fillStyle = "#5a9e6a";
            ctx.fill();
            
            // Rotten details
            ctx.fillStyle = "#2d5a3a";
            ctx.beginPath();
            ctx.ellipse(z.x-15, z.y-8, 8, 12, 0, 0, Math.PI*2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(z.x+15, z.y-8, 8, 12, 0, 0, Math.PI*2);
            ctx.fill();
            
            // Eyes - glowing red
            ctx.fillStyle = "#ff3333";
            ctx.shadowBlur = 12;
            ctx.shadowColor = "red";
            ctx.beginPath();
            ctx.arc(z.x-18, z.y-12, 8, 0, Math.PI*2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(z.x+18, z.y-12, 8, 0, Math.PI*2);
            ctx.fill();
            ctx.fillStyle = "#000000";
            ctx.beginPath();
            ctx.arc(z.x-18, z.y-14, 3, 0, Math.PI*2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(z.x+18, z.y-14, 3, 0, Math.PI*2);
            ctx.fill();
            
            // Mouth
            ctx.fillStyle = "#8b3a3a";
            ctx.beginPath();
            ctx.ellipse(z.x, z.y+10, 22, 14, 0, 0, Math.PI*2);
            ctx.fill();
            ctx.fillStyle = "#5a2a2a";
            ctx.beginPath();
            ctx.ellipse(z.x, z.y+8, 18, 10, 0, 0, Math.PI*2);
            ctx.fill();
            
            // Teeth
            ctx.fillStyle = "#eedd99";
            for(let i=-12; i<=12; i+=8) {
                ctx.beginPath();
                ctx.rect(z.x+i-3, z.y+6, 6, 12);
                ctx.fill();
            }
            
            // Stitches
            ctx.beginPath();
            ctx.moveTo(z.x-30, z.y+5);
            ctx.lineTo(z.x+30, z.y+5);
            ctx.strokeStyle = "#442211";
            ctx.lineWidth = 3;
            ctx.stroke();
            
            ctx.shadowBlur = 0;
        }
        
        // Draw aiming reticle (hand cursor)
        ctx.shadowBlur = 0;
        // Outer ring
        ctx.beginPath();
        ctx.arc(currentAimX, currentAimY, 24, 0, Math.PI*2);
        ctx.strokeStyle = isAiming ? "#6aff9e" : "#ff8844";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(currentAimX, currentAimY, 12, 0, Math.PI*2);
        ctx.fillStyle = isAiming ? "#88ffaa66" : "#ffaa6666";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(currentAimX, currentAimY, 4, 0, Math.PI*2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        
        // Crosshair lines
        ctx.beginPath();
        ctx.moveTo(currentAimX-38, currentAimY);
        ctx.lineTo(currentAimX-20, currentAimY);
        ctx.moveTo(currentAimX+20, currentAimY);
        ctx.lineTo(currentAimX+38, currentAimY);
        ctx.moveTo(currentAimX, currentAimY-38);
        ctx.lineTo(currentAimX, currentAimY-20);
        ctx.moveTo(currentAimX, currentAimY+20);
        ctx.lineTo(currentAimX, currentAimY+38);
        ctx.stroke();
        
        // Muzzle flash effect when shooting
        if(shootCooldown > SHOOT_DELAY_FRAMES-3 && isShooting && !gameOver && currentZombie !== null) {
            ctx.beginPath();
            ctx.arc(currentAimX, currentAimY, 32, 0, Math.PI*2);
            ctx.fillStyle = "#ffaa44aa";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(currentAimX, currentAimY, 18, 0, Math.PI*2);
            ctx.fillStyle = "#ffff88aa";
            ctx.fill();
        }
        
        // Timer warning effect when zombie is about to expire
        if(currentZombie !== null && zombieLifeTimer < 1.5 && !gameOver) {
            ctx.beginPath();
            ctx.arc(currentZombie.x, currentZombie.y, ZOMBIE_RADIUS + 12, 0, Math.PI*2);
            ctx.fillStyle = "#ff000044";
            ctx.fill();
            ctx.font = "bold 24 monospace";
            ctx.fillStyle = "#ff6666";
            ctx.shadowBlur = 4;
            ctx.fillText("⚠️", currentZombie.x-15, currentZombie.y-45);
        }
        
        // Game over overlay
        if(gameOver) {
            ctx.fillStyle = "#000000aa";
            ctx.fillRect(0, 0, GAME_W, GAME_H);
            ctx.font = "bold 48 monospace";
            ctx.fillStyle = "#ff5555";
            ctx.shadowBlur = 0;
            ctx.fillText("☠️ GAME OVER ☠️", GAME_W/2-200, GAME_H/2-40);
            ctx.font = "26px monospace";
            ctx.fillStyle = "#ffcc88";
            ctx.fillText("Press RESTART", GAME_W/2-100, GAME_H/2+40);
        }
        
        // Instruction fade
        if(instructionDiv && instructionDiv.style.opacity !== '0') {
            setTimeout(() => {
                if(instructionDiv) instructionDiv.style.opacity = '0';
            }, 5000);
        }
    }
    
    // ----- MEDIAPIPE HAND TRACKING WITH FIXED ORIENTATION -----
    let videoElement = null;
    
    // Gesture detection: open palm (aim) and fist (shoot)
    function detectGestures(landmarks) {
        // landmarks: 21 points. Extended fingers detection
        function isFingerExtended(tipIdx, mcpIdx, landmarks, thresholdY = 0.022) {
            const tip = landmarks[tipIdx];
            const mcp = landmarks[mcpIdx];
            // In MediaPipe, y increases downward. Extended means tip is above mcp (smaller y)
            return (tip.y < mcp.y - thresholdY);
        }
        
        function isThumbExtended(thumbTip, thumbIP, landmarks, thresholdX = 0.035) {
            const tip = landmarks[thumbTip];
            const ip = landmarks[thumbIP];
            // For thumb, extension is based on x distance (abduction)
            return (Math.abs(tip.x - ip.x) > thresholdX);
        }
        
        let extended = 0;
        const fingerPairs = [[8,6],[12,10],[16,14],[20,18]];
        for(let [tip, mcp] of fingerPairs) {
            if(isFingerExtended(tip, mcp, landmarks, 0.024)) extended++;
        }
        const thumbExtended = isThumbExtended(4, 3, landmarks, 0.045);
        if(thumbExtended) extended++;
        
        // AIM: open palm (4 or 5 fingers extended)
        let aimingNow = (extended >= 4);
        // SHOOT: fist (0 or 1 fingers extended)
        let shootingNow = (extended <= 1);
        
        if(shootingNow) aimingNow = false;
        
        isAiming = aimingNow;
        isShooting = shootingNow;
        updateUI();
        
        // Get index finger tip for aiming position
        const indexTip = landmarks[8];
        // FIX: Mirror the X coordinate to fix left/right reversal
        // MediaPipe returns normalized coordinates (0-1) where 0 = left, 1 = right
        // Mirroring: newX = 1 - oldX
        let mirroredX = 1.0 - indexTip.x;
        let rawX = mirroredX * GAME_W;
        let rawY = indexTip.y * GAME_H;
        
        // Clamp to game boundaries
        currentAimX = Math.min(GAME_W - 20, Math.max(20, rawX));
        currentAimY = Math.min(GAME_H - 20, Math.max(20, rawY));
    }
    
    // MediaPipe Hands setup
    const hands = new Hands({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
    });
    hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
    });
    hands.onResults((results) => {
        if(results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            const landmarks = results.multiHandLandmarks[0];
            detectGestures(landmarks);
        } else {
            // No hand detected: disable gestures
            isAiming = false;
            isShooting = false;
            updateUI();
        }
    });
    
    function initCamera() {
        const video = document.createElement('video');
        video.setAttribute('autoplay', '');
        video.setAttribute('playsinline', '');
        video.style.position = 'fixed';
        video.style.bottom = '10px';
        video.style.right = '10px';
        video.style.width = '180px';
        video.style.height = '120px';
        video.style.borderRadius = '16px';
        video.style.border = '2px solid #44ff88';
        video.style.zIndex = '100';
        video.style.opacity = '0.75';
        document.body.appendChild(video);
        videoElement = video;
        
        const cameraObj = new Camera(video, {
            onFrame: async () => {
                await hands.send({image: video});
            },
            width: 640,
            height: 480
        });
        cameraObj.start().catch(e => console.warn(e));
    }
    
    // Restart game
    function restartGame() {
        score = 0;
        health = 5;
        gameOver = false;
        currentZombie = null;
        zombieSpawnTimer = 10;  // Quick spawn after restart
        zombieLifeTimer = 0;
        shootCooldown = 0;
        isAiming = false;
        isShooting = false;
        currentAimX = GAME_W/2;
        currentAimY = GAME_H/2;
        updateUI();
        lastUpdateTime = performance.now();
        // Spawn first zombie after a moment
        setTimeout(() => {
            if(!gameOver && currentZombie === null) {
                spawnSingleZombie();
            }
        }, 100);
    }
    
    // Animation loop
    function gameLoop() {
        if(!gameOver) {
            updateGame();
        }
        draw();
        requestAnimationFrame(gameLoop);
    }
    
    // Event binding
    restartBtn.addEventListener('click', () => {
        restartGame();
    });
    
    // Start everything
    initCamera();
    restartGame();
    gameLoop();
    
    // Instruction auto-fade
    setTimeout(() => {
        if(instructionDiv) instructionDiv.style.opacity = '0';
    }, 5500);
})();