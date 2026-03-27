(function(){
    // ----- GAME CONFIG -----
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    
    const GAME_W = 1000;
    const GAME_H = 600;
    canvas.width = GAME_W;
    canvas.height = GAME_H;
    
    // Load local zombie image
    const zombieImg = new Image();
    zombieImg.src = "./assets/images/zombie.gif"; 
    let zombieImageLoaded = false;
    zombieImg.onload = () => {
        zombieImageLoaded = true;
        console.log("Zombie image loaded successfully");
    };
    zombieImg.onerror = () => {
        console.warn("Zombie image not found. Using fallback drawing.");
        zombieImageLoaded = false;
    };
    
    // Game state
    let score = 0;
    let health = 5;
    let gameOver = false;
    let currentZombie = null;
    let zombieSpawnTimer = 0;
    let zombieLifeTimer = 0;
    const ZOMBIE_LIFESPAN = 5.0;
    
    // Hand tracking states
    let isAiming = true;      // Default aiming active (open palm)
    let isShooting = false;   // Pinch gesture
    let currentAimX = GAME_W/2;
    let currentAimY = GAME_H/2;
    
    // Shooting cooldown
    let shootCooldown = 0;
    const SHOOT_DELAY_FRAMES = 12;
    
    // Zombie size (image is large, we'll scale it)
    const ZOMBIE_WIDTH = 90;
    const ZOMBIE_HEIGHT = 138;  // Maintain aspect ratio approx (516/790 ≈ 0.65, scaled)
    const ZOMBIE_COLLIDE_RADIUS = 48;
    const ZOMBIE_SPEED = 1.1;
    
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
    
    let lastUpdateTime = performance.now();
    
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
        }
    }
    
    // Spawn single zombie at random edge
    function spawnSingleZombie() {
        if(gameOver) return;
        if(currentZombie !== null) return;
        
        let side = Math.floor(Math.random() * 4);
        let x, y;
        const padding = 40;
        if(side === 0) {
            x = -ZOMBIE_WIDTH - padding;
            y = Math.random() * (GAME_H - ZOMBIE_HEIGHT) + ZOMBIE_HEIGHT/2;
        } else if(side === 1) {
            x = GAME_W + ZOMBIE_WIDTH + padding;
            y = Math.random() * (GAME_H - ZOMBIE_HEIGHT) + ZOMBIE_HEIGHT/2;
        } else if(side === 2) {
            x = Math.random() * (GAME_W - ZOMBIE_WIDTH) + ZOMBIE_WIDTH/2;
            y = -ZOMBIE_HEIGHT - padding;
        } else {
            x = Math.random() * (GAME_W - ZOMBIE_WIDTH) + ZOMBIE_WIDTH/2;
            y = GAME_H + ZOMBIE_HEIGHT + padding;
        }
        
        currentZombie = {
            x: x, y: y,
            width: ZOMBIE_WIDTH,
            height: ZOMBIE_HEIGHT,
            radius: ZOMBIE_COLLIDE_RADIUS
        };
        zombieLifeTimer = ZOMBIE_LIFESPAN;
    }
    
    // Update zombie movement towards aim
    function updateZombie(deltaTime) {
        if(gameOver) return;
        if(currentZombie === null) return;
        
        const z = currentZombie;
        const centerX = z.x;
        const centerY = z.y;
        const dx = currentAimX - centerX;
        const dy = currentAimY - centerY;
        const len = Math.hypot(dx, dy);
        if(len > 0.01) {
            const moveDistance = ZOMBIE_SPEED * deltaTime * 60;
            const move = Math.min(moveDistance, len - 10);
            if(move > 0) {
                z.x += (dx / len) * move;
                z.y += (dy / len) * move;
            }
        }
        
        // Remove if too far offscreen
        if(z.x < -400 || z.x > GAME_W+400 || z.y < -400 || z.y > GAME_H+400) {
            currentZombie = null;
        }
    }
    
    // Shooting with pinch gesture
    function performShoot() {
        if(gameOver) return;
        if(currentZombie === null) return;
        
        const z = currentZombie;
        // Collision detection with zombie image bounds
        const zombieLeft = z.x - z.width/2;
        const zombieRight = z.x + z.width/2;
        const zombieTop = z.y - z.height/2;
        const zombieBottom = z.y + z.height/2;
        
        // Check if aim is within zombie bounding box
        if(currentAimX >= zombieLeft && currentAimX <= zombieRight &&
            currentAimY >= zombieTop && currentAimY <= zombieBottom) {
            // Zombie eliminated!
            currentZombie = null;
            score++;
            updateUI();
            zombieSpawnTimer = 12;
        }
    }
    
    // Update zombie lifespan timer
    function updateZombieTimer(deltaTime) {
        if(gameOver) return;
        if(currentZombie !== null) {
            zombieLifeTimer -= deltaTime;
            timerSpan.innerText = zombieLifeTimer.toFixed(1);
            
            if(zombieLifeTimer <= 0) {
                health = Math.max(0, health - 1);
                currentZombie = null;
                updateUI();
                
                if(health <= 0) {
                    gameOver = true;
                    timerSpan.innerText = "0.0";
                } else {
                    zombieSpawnTimer = 15;
                }
            }
        } else {
            timerSpan.innerText = "0.0";
        }
    }
    
    function updateSpawning() {
        if(gameOver) return;
        if(currentZombie === null && zombieSpawnTimer <= 0) {
            spawnSingleZombie();
        }
        if(zombieSpawnTimer > 0) {
            zombieSpawnTimer--;
        }
    }
    
    function updateGame() {
        if(gameOver) return;
        
        const now = performance.now();
        let deltaTime = Math.min(0.033, (now - lastUpdateTime) / 1000);
        if(deltaTime <= 0) deltaTime = 0.016;
        lastUpdateTime = now;
        
        if(shootCooldown > 0) shootCooldown--;
        
        // Shooting triggered by pinch gesture
        if(isShooting && shootCooldown === 0 && !gameOver) {
            performShoot();
            shootCooldown = SHOOT_DELAY_FRAMES;
        }
        
        updateZombie(deltaTime);
        updateZombieTimer(deltaTime);
        updateSpawning();
    }
    
    // ---------- DRAW WITH ZOMBIE IMAGE ----------
    function draw() {
        ctx.clearRect(0, 0, GAME_W, GAME_H);
        
        // Dark horror background
        const grad = ctx.createLinearGradient(0, 0, GAME_W, GAME_H);
        grad.addColorStop(0, "#1a2a1a");
        grad.addColorStop(1, "#0f1a0f");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, GAME_W, GAME_H);
        
        // Fog effect
        ctx.fillStyle = "#2a3a2a33";
        for(let i=0; i<100; i++) {
            ctx.beginPath();
            ctx.arc((i*173)%GAME_W, (i*257)%GAME_H, 15, 0, Math.PI*2);
            ctx.fill();
        }
        
        // Draw zombie using local image if loaded
        if(currentZombie !== null) {
            const z = currentZombie;
            const imgX = z.x - z.width/2;
            const imgY = z.y - z.height/2;
            
            if(zombieImageLoaded && zombieImg.complete && zombieImg.naturalWidth > 0) {
                // Draw the local zombie image
                ctx.save();
                ctx.shadowBlur = 8;
                ctx.shadowColor = "black";
                ctx.drawImage(zombieImg, imgX, imgY, z.width, z.height);
                ctx.restore();
                
                // Timer warning effect
                if(zombieLifeTimer < 1.5 && !gameOver) {
                    ctx.beginPath();
                    ctx.rect(imgX-5, imgY-5, z.width+10, z.height+10);
                    ctx.strokeStyle = "#ff0000";
                    ctx.lineWidth = 3;
                    ctx.stroke();
                    ctx.font = "bold 28 monospace";
                    ctx.fillStyle = "#ff6666";
                    ctx.shadowBlur = 4;
                    ctx.fillText("⚠️", z.x-15, z.y-z.height/2-10);
                }
            } else {
                // Fallback drawing if image not found
                ctx.fillStyle = "#4a7a4a";
                ctx.shadowBlur = 6;
                ctx.beginPath();
                ctx.ellipse(z.x, z.y, z.radius, z.radius*1.2, 0, 0, Math.PI*2);
                ctx.fill();
                ctx.fillStyle = "#2a4a2a";
                ctx.beginPath();
                ctx.ellipse(z.x-15, z.y-12, 10, 12, 0, 0, Math.PI*2);
                ctx.fill();
                ctx.beginPath();
                ctx.ellipse(z.x+15, z.y-12, 10, 12, 0, 0, Math.PI*2);
                ctx.fill();
                ctx.fillStyle = "#ff5555";
                ctx.beginPath();
                ctx.arc(z.x-12, z.y-8, 6, 0, Math.PI*2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(z.x+12, z.y-8, 6, 0, Math.PI*2);
                ctx.fill();
                ctx.fillStyle = "black";
                ctx.beginPath();
                ctx.arc(z.x-12, z.y-10, 2, 0, Math.PI*2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(z.x+12, z.y-10, 2, 0, Math.PI*2);
                ctx.fill();
            }
        }
        
        // Draw aiming reticle (clean crosshair)
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(currentAimX, currentAimY, 22, 0, Math.PI*2);
        ctx.strokeStyle = isAiming ? "#6aff9e" : "#ffaa66";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(currentAimX, currentAimY, 10, 0, Math.PI*2);
        ctx.fillStyle = isAiming ? "#88ffaa88" : "#ffaa6688";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(currentAimX, currentAimY, 3, 0, Math.PI*2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        
        // Crosshair lines
        ctx.beginPath();
        ctx.moveTo(currentAimX-35, currentAimY);
        ctx.lineTo(currentAimX-18, currentAimY);
        ctx.moveTo(currentAimX+18, currentAimY);
        ctx.lineTo(currentAimX+35, currentAimY);
        ctx.moveTo(currentAimX, currentAimY-35);
        ctx.lineTo(currentAimX, currentAimY-18);
        ctx.moveTo(currentAimX, currentAimY+18);
        ctx.lineTo(currentAimX, currentAimY+35);
        ctx.stroke();
        
        // Muzzle flash on shoot
        if(shootCooldown > SHOOT_DELAY_FRAMES-3 && isShooting && !gameOver) {
            ctx.beginPath();
            ctx.arc(currentAimX, currentAimY, 30, 0, Math.PI*2);
            ctx.fillStyle = "#ffaa55cc";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(currentAimX, currentAimY, 16, 0, Math.PI*2);
            ctx.fillStyle = "#ffff88ee";
            ctx.fill();
        }
        
        // Game over overlay
        if(gameOver) {
            ctx.fillStyle = "#000000cc";
            ctx.fillRect(0, 0, GAME_W, GAME_H);
            ctx.font = "bold 48 monospace";
            ctx.fillStyle = "#ff6666";
            ctx.fillText("💀 GAME OVER 💀", GAME_W/2-200, GAME_H/2-40);
            ctx.font = "24px monospace";
            ctx.fillStyle = "#ffcc88";
            ctx.fillText("Press RESTART", GAME_W/2-90, GAME_H/2+40);
        }
        
        // Instruction fade
        if(instructionDiv && instructionDiv.style.opacity !== '0') {
            setTimeout(() => {
                if(instructionDiv) instructionDiv.style.opacity = '0';
            }, 6000);
        }
    }
    
    // ----- HAND TRACKING WITH PINCH GESTURE FOR SHOOTING -----
    let videoElement = null;
    
    // NEW GESTURE SYSTEM:
    // AIM: Open palm (4+ fingers extended) - stable aim position
    // SHOOT: Pinch gesture - thumb tip and index finger tip distance < threshold
    // This eliminates the fist movement causing aim drift
    function detectGestures(landmarks) {
        // Helper: check if finger is extended
        function isFingerExtended(tipIdx, mcpIdx, landmarks, thresholdY = 0.022) {
            const tip = landmarks[tipIdx];
            const mcp = landmarks[mcpIdx];
            return (tip.y < mcp.y - thresholdY);
        }
        
        function isThumbExtended(thumbTip, thumbIP, landmarks, thresholdX = 0.04) {
            const tip = landmarks[thumbTip];
            const ip = landmarks[thumbIP];
            return (Math.abs(tip.x - ip.x) > thresholdX);
        }
        
        // Count extended fingers for open palm detection
        let extended = 0;
        const fingerPairs = [[8,6],[12,10],[16,14],[20,18]];
        for(let [tip, mcp] of fingerPairs) {
            if(isFingerExtended(tip, mcp, landmarks, 0.023)) extended++;
        }
        const thumbExtended = isThumbExtended(4, 3, landmarks, 0.045);
        if(thumbExtended) extended++;
        
        // AIM: open palm (4 or 5 fingers extended)
        isAiming = (extended >= 4);
        
        // SHOOT: PINCH GESTURE - distance between thumb tip (4) and index finger tip (8)
        const thumbTip = landmarks[4];
        const indexTip = landmarks[8];
        const pinchDistance = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y);
        // Pinch threshold - when fingertips are close together (touching or nearly touching)
        const PINCH_THRESHOLD = 0.045;  // normalized coordinates threshold
        const wasShooting = isShooting;
        isShooting = (pinchDistance < PINCH_THRESHOLD);
        
        // Visual feedback for pinch
        if(isShooting && !wasShooting) {
            // quick haptic-like visual
            fireLed.classList.add('active');
            setTimeout(() => {
                if(fireLed) fireLed.classList.remove('active');
            }, 150);
        }
        
        updateUI();
        
        // Get aiming position from wrist-to-index direction? Use index finger MCP (5) or tip?
        // To avoid jump when pinching, we use index finger MCP (base) as reference for stable aiming
        // OR use palm center (landmark 0). For smoother aim, use index finger MCP (5) + middle finger MCP (9) average
        const indexMCP = landmarks[5];
        const middleMCP = landmarks[9];
        let palmX = (indexMCP.x + middleMCP.x) / 2;
        let palmY = (indexMCP.y + middleMCP.y) / 2;
        
        // FIX: Mirror X coordinate to fix left/right reversal
        let mirroredX = 1.0 - palmX;
        let rawX = mirroredX * GAME_W;
        let rawY = palmY * GAME_H;
        
        // Smoothing - apply slight lerp for stability
        currentAimX = currentAimX * 0.7 + Math.min(GAME_W - 20, Math.max(20, rawX)) * 0.3;
        currentAimY = currentAimY * 0.7 + Math.min(GAME_H - 20, Math.max(20, rawY)) * 0.3;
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
            // No hand: default aiming active but crosshair stays last position
            isAiming = true;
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
    
    function restartGame() {
        score = 0;
        health = 5;
        gameOver = false;
        currentZombie = null;
        zombieSpawnTimer = 10;
        zombieLifeTimer = 0;
        shootCooldown = 0;
        isAiming = true;
        isShooting = false;
        currentAimX = GAME_W/2;
        currentAimY = GAME_H/2;
        updateUI();
        lastUpdateTime = performance.now();
        setTimeout(() => {
            if(!gameOver && currentZombie === null) {
                spawnSingleZombie();
            }
        }, 100);
    }
    
    function gameLoop() {
        if(!gameOver) {
            updateGame();
        }
        draw();
        requestAnimationFrame(gameLoop);
    }
    
    restartBtn.addEventListener('click', () => {
        restartGame();
    });
    
    initCamera();
    restartGame();
    gameLoop();
    
    setTimeout(() => {
        if(instructionDiv) instructionDiv.style.opacity = '0';
    }, 6500);
    
    // ========== ALTERNATIVE HAND GESTURES LIST ==========
    console.log(`
    ============================================================
    ALTERNATIVE HAND POSITIONS FOR AIMING & SHOOTING:
    ============================================================
    
    1. ✋ OPEN PALM (current) → AIM
        🤏 PINCH (thumb+index) → SHOOT (current)
    
    2. 👆 POINTER FINGER EXTENDED → AIM
        ✊ FIST → SHOOT (but causes aim drift as you noticed)
    
    3. ✌️ PEACE SIGN (2 fingers) → AIM
        👍 THUMBS UP → SHOOT
    
    4. 🤙 CALL ME HAND (thumb+pinky) → AIM
        👌 OK SIGN (thumb+index circle) → SHOOT
    
    5. 🖐️ FIVE FINGERS SPREAD → AIM
        ☝️ SINGLE POINTER → SHOOT (dedicated shoot mode)
    
    6. HAND FLAT, PALM TOWARD CAMERA → AIM
        HAND ROTATED 90° (edge of hand) → SHOOT
    
    7. TWO FINGERS TAPPING GESTURE → SHOOT (requires timing detection)
    
    8. DISTANCE-BASED: Hand close to camera = AIM, far = SHOOT
    
    9. WRIST ANGLE: Palm facing camera = AIM, palm facing down = SHOOT
    
    10. FINGER COUNT: >=3 fingers up = AIM, <=1 finger = SHOOT (fist-like)
    
    Recommended: The current PINCH gesture is most stable because:
    - Pinch uses thumb and index, other fingers remain extended for aiming
    - No sudden hand movement when transitioning
    - Pinch is intentional and doesn't drift the aim reference point
    ============================================================
    `);
})();