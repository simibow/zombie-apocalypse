(function(){
    // ----- GAME CONFIG -----
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const overlayCanvas = document.getElementById('overlayCanvas');
    const overlayCtx = overlayCanvas.getContext('2d');
    const gestureCursor = document.getElementById('gestureCursor');
    const scannerApp = document.querySelector('.scanner-app');
    
    let gameWidth = window.innerWidth;
    let gameHeight = window.innerHeight;
    canvas.width = gameWidth;
    canvas.height = gameHeight;
    
    // Load local zombie image
    const zombieImg = new Image();
    zombieImg.src = "../assets/images/zombie.gif"; 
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
    let health = 3;
    let gameOver = false;
    let hasGameStarted = false;
    let currentZombie = null;
    let zombieSpawnTimer = 0;
    let zombieLifeTimer = 0;
    const ZOMBIE_LIFESPAN = 5.0;
    
    // Hand tracking states
    let isAiming = true;      // Default aiming active (open palm)
    let isShooting = false;   // Pinch gesture
    let currentAimX = gameWidth / 2;
    let currentAimY = gameHeight / 2;
    
    // Shooting cooldown
    let shootCooldown = 0;
    const SHOOT_DELAY_FRAMES = 12;
    const HOLD_DURATION_MS = 800;
    const ACTIVATION_COOLDOWN_MS = 900;
    
    // Zombie size (image is large, we'll scale it)
    const ZOMBIE_WIDTH = 150;
    const ZOMBIE_HEIGHT = 230;
    const ZOMBIE_COLLIDE_RADIUS = 64;
    const ZOMBIE_SPEED = 3;
    
    // UI Elements
    const scoreSpan = document.getElementById('scoreValue');
    const healthSpan = document.getElementById('healthValue');
    const timerSpan = document.getElementById('timerValue');
    const shootStateSpan = document.getElementById('shootState');
    const fireLed = document.getElementById('fireLed');
    const restartBtn = document.getElementById('restartButton');
    const instructionDiv = document.getElementById('instructionBox');
    const AIM_MARGIN = 20;
    
    let lastUpdateTime = performance.now();
    let hoverTarget = null;
    let hoverStartTime = 0;
    let lastActivationTime = 0;
    let handDetected = false;
    
    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }
    
    function resizeGameCanvas() {
        gameWidth = window.innerWidth;
        gameHeight = window.innerHeight;
        canvas.width = gameWidth;
        canvas.height = gameHeight;
        overlayCanvas.width = gameWidth;
        overlayCanvas.height = gameHeight;
        currentAimX = clamp(currentAimX, AIM_MARGIN, gameWidth - AIM_MARGIN);
        currentAimY = clamp(currentAimY, AIM_MARGIN, gameHeight - AIM_MARGIN);
    }
    
    function clearHoverState() {
        if(hoverTarget) {
            hoverTarget.classList.remove('hovered');
        }
        hoverTarget = null;
        hoverStartTime = 0;
        gestureCursor.classList.remove('targeting');
        gestureCursor.style.setProperty('--hold-progress', '0');
    }
    
    function updateCursor(x, y, isTargeting, holdProgress) {
        gestureCursor.classList.remove('hidden');
        gestureCursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        gestureCursor.style.setProperty('--hold-progress', String(clamp(holdProgress, 0, 100)));
        gestureCursor.classList.toggle('targeting', isTargeting);
    }
    
    function hideCursor() {
        gestureCursor.classList.add('hidden');
        gestureCursor.classList.remove('targeting');
        gestureCursor.style.setProperty('--hold-progress', '0');
    }
    
    function getEligibleTargets() {
        const targets = Array.from(document.querySelectorAll('.gesture-target'));
        return targets.filter((target) => {
            const style = window.getComputedStyle(target);
            return style.display !== 'none' && style.visibility !== 'hidden';
        });
    }
    
    function getHoveredTarget(x, y) {
        const targets = getEligibleTargets();
        for(const target of targets) {
            const rect = target.getBoundingClientRect();
            if(x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
                return target;
            }
        }
        return null;
    }
    
    function activateTarget(target) {
        const action = target?.dataset?.action;
        if(!action) return;
        if(action === 'start' && !hasGameStarted) {
            startGame();
        }
        if(action === 'restart' && gameOver) {
            restartGame();
        }
        if(action === 'dashboard') {
            window.location.href = '../';
        }
    }
    
    function processButtonGestures(indexTip, now, allowedActions = null, hideWithoutTarget = false) {
        const cursorX = (1 - indexTip.x) * window.innerWidth;
        const cursorY = indexTip.y * window.innerHeight;
        let target = getHoveredTarget(cursorX, cursorY);
        if(target && Array.isArray(allowedActions) && !allowedActions.includes(target.dataset.action)) {
            target = null;
        }
        
        if(target !== hoverTarget) {
            if(hoverTarget) hoverTarget.classList.remove('hovered');
            hoverTarget = target;
            hoverStartTime = now;
        }
        
        let holdProgress = 0;
        if(hoverTarget) {
            hoverTarget.classList.add('hovered');
            holdProgress = ((now - hoverStartTime) / HOLD_DURATION_MS) * 100;
        }

        if(!hoverTarget && hideWithoutTarget) {
            hideCursor();
            return false;
        }
        
        updateCursor(cursorX, cursorY, Boolean(hoverTarget), holdProgress);
        
        const canActivate = now - lastActivationTime > ACTIVATION_COOLDOWN_MS;
        const holdCompleted = hoverTarget && holdProgress >= 100;
        if(holdCompleted && canActivate) {
            activateTarget(hoverTarget);
            lastActivationTime = now;
            hoverStartTime = now;
            return true;
        }
        return false;
    }
    
    function drawHand(landmarks) {
        overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
        overlayCtx.lineWidth = 2;
        overlayCtx.strokeStyle = 'rgba(193, 132, 79, 0.55)';
        overlayCtx.fillStyle = 'rgba(231, 191, 147, 0.65)';
        
        const connections = window.HAND_CONNECTIONS || [];
        for(const [start, end] of connections) {
            const a = landmarks[start];
            const b = landmarks[end];
            overlayCtx.beginPath();
            overlayCtx.moveTo((1 - a.x) * overlayCanvas.width, a.y * overlayCanvas.height);
            overlayCtx.lineTo((1 - b.x) * overlayCanvas.width, b.y * overlayCanvas.height);
            overlayCtx.stroke();
        }
        
        for(const point of landmarks) {
            overlayCtx.beginPath();
            overlayCtx.arc((1 - point.x) * overlayCanvas.width, point.y * overlayCanvas.height, 3, 0, Math.PI * 2);
            overlayCtx.fill();
        }
    }
    
    function updateUI() {
        scannerApp.classList.toggle('game-started', hasGameStarted);
        scannerApp.classList.toggle('game-over', gameOver);
        scoreSpan.innerText = score;
        healthSpan.innerText = health;
        shootStateSpan.innerText = isShooting ? "🔥" : "❌";
        restartBtn.classList.toggle('visible', gameOver);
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
        const padding = 5;
        if(side === 0) {
            x = -ZOMBIE_WIDTH - padding;
            y = Math.random() * (gameHeight - ZOMBIE_HEIGHT) + ZOMBIE_HEIGHT/2;
        } else if(side === 1) {
            x = gameWidth + ZOMBIE_WIDTH + padding;
            y = Math.random() * (gameHeight - ZOMBIE_HEIGHT) + ZOMBIE_HEIGHT/2;
        } else if(side === 2) {
            x = Math.random() * (gameWidth - ZOMBIE_WIDTH) + ZOMBIE_WIDTH/2;
            y = -ZOMBIE_HEIGHT - padding;
        } else {
            x = Math.random() * (gameWidth - ZOMBIE_WIDTH) + ZOMBIE_WIDTH/2;
            y = gameHeight + ZOMBIE_HEIGHT + padding;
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
        if(z.x < -400 || z.x > gameWidth + 400 || z.y < -400 || z.y > gameHeight + 400) {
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
            zombieSpawnTimer = 5;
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
                    updateUI();
                } else {
                    zombieSpawnTimer = 8;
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
        if(gameOver || !hasGameStarted) return;
        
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
        ctx.clearRect(0, 0, gameWidth, gameHeight);
        
        // Dark horror background
        const grad = ctx.createLinearGradient(0, 0, gameWidth, gameHeight);
        grad.addColorStop(0, "rgba(58, 42, 31, 0.58)");
        grad.addColorStop(0.55, "rgba(31, 24, 19, 0.68)");
        grad.addColorStop(1, "rgba(18, 15, 13, 0.84)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, gameWidth, gameHeight);
        
        // Fog effect
        ctx.fillStyle = "rgba(208, 153, 95, 0.08)";
        const fogParticles = Math.max(100, Math.floor((gameWidth * gameHeight) / 22000));
        for(let i=0; i<fogParticles; i++) {
            ctx.beginPath();
            ctx.arc((i * 173) % gameWidth, (i * 257) % gameHeight, 15, 0, Math.PI*2);
            ctx.fill();
        }
        
        // Draw zombie using local image if loaded
        if(currentZombie !== null) {
            const z = currentZombie;
            const imgX = z.x - z.width / 2;
            const imgY = z.y - z.height / 2;
            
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
        ctx.strokeStyle = isAiming ? "#e7bf93" : "#bb7a46";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(currentAimX, currentAimY, 10, 0, Math.PI*2);
        ctx.fillStyle = isAiming ? "rgba(231, 191, 147, 0.45)" : "rgba(187, 122, 70, 0.45)";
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
            ctx.fillStyle = "rgba(224, 145, 84, 0.8)";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(currentAimX, currentAimY, 16, 0, Math.PI*2);
            ctx.fillStyle = "rgba(251, 224, 169, 0.9)";
            ctx.fill();
        }
        
        // Game over overlay
        if(gameOver) {
            ctx.fillStyle = "#000000cc";
            ctx.fillRect(0, 0, gameWidth, gameHeight);
            ctx.textAlign = "center";
            ctx.font = "bold 48px sans-serif";
            ctx.fillStyle = "#e4936b";
            ctx.fillText("GAME OVER", gameWidth / 2, gameHeight / 2 - 40);
            ctx.font = "24px sans-serif";
            ctx.fillStyle = "#e0bb90";
            ctx.fillText("Press RESTART", gameWidth / 2, gameHeight / 2 + 40);
            ctx.textAlign = "start";
        }
        
        // Instruction fade
        if(instructionDiv && instructionDiv.style.opacity !== '0') {
            setTimeout(() => {
                if(instructionDiv) instructionDiv.style.opacity = '0';
            }, 10000);
        }
    }
    
    // ----- HAND TRACKING WITH PINCH GESTURE FOR SHOOTING -----
    let videoElement = null;
    
    // NEW GESTURE SYSTEM:
    // AIM: Open palm (4+ fingers extended) - stable aim position
    // SHOOT: Pinch gesture - thumb tip and index finger tip distance < threshold
    // This eliminates the fist movement causing aim drift
    function detectGestures(landmarks) {
        const now = performance.now();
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
        
        if(!hasGameStarted) {
            isShooting = false;
            updateUI();
            processButtonGestures(indexTip, now);
            return;
        }
        
        if(gameOver) {
            isShooting = false;
            updateUI();
            processButtonGestures(indexTip, now);
            return;
        }

        const backActivated = processButtonGestures(indexTip, now, ['dashboard'], true);
        if(backActivated) {
            return;
        }

        if(hoverTarget && hoverTarget.dataset?.action === 'dashboard') {
            isShooting = false;
            updateUI();
            return;
        }
        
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
        let rawX = mirroredX * gameWidth;
        let rawY = palmY * gameHeight;
        
        // Smoothing - apply slight lerp for stability
        currentAimX = currentAimX * 0.7 + clamp(rawX, AIM_MARGIN, gameWidth - AIM_MARGIN) * 0.3;
        currentAimY = currentAimY * 0.7 + clamp(rawY, AIM_MARGIN, gameHeight - AIM_MARGIN) * 0.3;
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
            if(!handDetected) {
                handDetected = true;
            }
            drawHand(landmarks);
            detectGestures(landmarks);
        } else {
            // No hand: default aiming active but crosshair stays last position
            if(handDetected) {
                handDetected = false;
            }
            isAiming = true;
            isShooting = false;
            overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
            clearHoverState();
            hideCursor();
            updateUI();
        }
    });
    
    function initCamera() {
        const video = document.getElementById('webcam');
        if(!video) {
            console.warn("Webcam element not found.");
            return;
        }
        videoElement = video;
        
        const cameraObj = new Camera(videoElement, {
            onFrame: async () => {
                await hands.send({image: videoElement});
            },
            width: 1280,
            height: 720
        });
        cameraObj.start().catch(e => console.warn(e));
    }
    
    function startGame() {
        clearHoverState();
        hideCursor();
        score = 0;
        health = 3;
        hasGameStarted = true;
        gameOver = false;
        currentZombie = null;
        zombieSpawnTimer = 4;
        zombieLifeTimer = 0;
        shootCooldown = 0;
        isAiming = true;
        isShooting = false;
        currentAimX = gameWidth / 2;
        currentAimY = gameHeight / 2;
        updateUI();
        lastUpdateTime = performance.now();
        setTimeout(() => {
            if(hasGameStarted && !gameOver && currentZombie === null) {
                spawnSingleZombie();
            }
        }, 100);
    }
    
    function restartGame() {
        startGame();
    }
    
    function gameLoop() {
        if(!gameOver) {
            updateGame();
        }
        draw();
        requestAnimationFrame(gameLoop);
    }
    
    window.addEventListener('resize', resizeGameCanvas);
    
    resizeGameCanvas();
    initCamera();
    updateUI();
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
