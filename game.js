(() => {
  // === Game Configuration ===
  const BASE_WIDTH = 960;
  const BASE_HEIGHT = 600;
  const RIVER_WIDTH = 148;
  const MAX_DT = 0.05;

  // === Canvas & Context Setup (Full-Screen) ===
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  let viewWidth = window.innerWidth;
  let viewHeight = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resizeCanvas() {
    viewWidth = window.innerWidth;
    viewHeight = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(viewWidth * dpr);
    canvas.height = Math.floor(viewHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  // === Game State & Input ===
  const input = {
    keys: new Set(),
  };

  const gameState = {
    time: 0,
    lastFrameTime: 0,
    running: true,
    status: "menu", // "menu" | "ready" | "racing" | "paused" | "finished" | "lost"
    prePauseStatus: "ready",
    level: 1,
    timeLimit: 60,
    timeLeft: 60,
    elapsed: 0,
    score: 0,
  };

  const levelHud = document.getElementById("levelHud");
  const timerHud = document.getElementById("timerHud");
  const timerCard = document.getElementById("timerCard");
  const stopwatchHud = document.getElementById("stopwatchHud");
  const scoreHud = document.getElementById("scoreHud");
  const speedHud = document.getElementById("speedHud");
  const speedBar = document.getElementById("speedBar");
  const muteBtn = document.getElementById("muteBtn");
  const muteIcon = document.getElementById("muteIcon");
  const pauseBtn = document.getElementById("pauseBtn");
  const mainMenu = document.getElementById("mainMenu");
  const playBtn = document.getElementById("playBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const menuSoundBtn = document.getElementById("menuSoundBtn");
  const instructionsModal = document.getElementById("instructionsModal");
  const closeInstructionsBtn = document.getElementById("closeInstructionsBtn");
  const pauseMenu = document.getElementById("pauseMenu");
  const resumeBtn = document.getElementById("resumeBtn");
  const restartPauseBtn = document.getElementById("restartPauseBtn");
  const mainMenuBtn = document.getElementById("mainMenuBtn");

  function syncSoundUi() {
    if (muteBtn) {
      muteBtn.classList.toggle("muted", audio.muted);
      muteBtn.setAttribute("aria-pressed", String(audio.muted));
    }
    if (muteIcon) muteIcon.textContent = audio.muted ? "🔇" : "🔊";
    if (menuSoundBtn) menuSoundBtn.textContent = audio.muted ? "Sound: OFF" : "Sound: ON";
  }

  function toggleMute() {
    unlockAudio();
    audio.muted = !audio.muted;
    syncSoundUi();
    updateEngineSound();
  }

  function openPauseMenu() {
    if (gameState.status !== "ready" && gameState.status !== "racing") return;
    gameState.prePauseStatus = gameState.status;
    gameState.status = "paused";
    if (pauseMenu) pauseMenu.classList.remove("hidden");
    updateEngineSound();
  }

  function closePauseMenu() {
    if (gameState.status !== "paused") return;
    gameState.status = gameState.prePauseStatus;
    if (pauseMenu) pauseMenu.classList.add("hidden");
  }

  function goToMainMenu() {
    if (pauseMenu) pauseMenu.classList.add("hidden");
    hideResultModal();
    loadLevel(1);
    gameState.status = "menu";
    gameState.timeLeft = gameState.timeLimit;
    gameState.elapsed = 0;
    gameState.score = 0;
    updateTimerHud();
    updateScoreHud();
    updateSpeedHud();
    if (mainMenu) mainMenu.classList.remove("hidden");
    updateEngineSound();
  }

  // === Procedural Web Audio System (SFX + Engine + Music) ===
  const audio = {
    ctx: null,
    muted: false,
    unlocked: false,
    engineOsc: null,
    engineGain: null,
    musicTimer: null,
    beatIndex: 0,
    lastWarnSec: -1,
  };

  function ensureAudio() {
    if (audio.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    audio.ctx = new AudioCtx();

    // Continuous boat engine hum
    audio.engineOsc = audio.ctx.createOscillator();
    audio.engineOsc.type = "sawtooth";
    audio.engineOsc.frequency.value = 55;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 260;
    audio.engineGain = audio.ctx.createGain();
    audio.engineGain.gain.value = 0;

    audio.engineOsc.connect(filter);
    filter.connect(audio.engineGain);
    audio.engineGain.connect(audio.ctx.destination);
    audio.engineOsc.start();

    // Light upbeat arcade bassline loop
    const bassNotes = [110, 110, 146.83, 130.81, 110, 110, 164.81, 146.83];
    audio.musicTimer = window.setInterval(() => {
      if (audio.muted || !audio.ctx || audio.ctx.state !== "running") return;
      if (gameState.status !== "racing") return;
      const now = audio.ctx.currentTime;
      const freq = bassNotes[audio.beatIndex % bassNotes.length];
      audio.beatIndex++;
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(audio.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    }, 260);
  }

  function unlockAudio() {
    ensureAudio();
    if (audio.ctx && audio.ctx.state === "suspended") {
      audio.ctx.resume().catch(() => {});
    }
    audio.unlocked = true;
  }

  function playTone(freq, duration, type = "sine", vol = 0.08, delay = 0) {
    if (audio.muted || !audio.ctx || audio.ctx.state !== "running") return;
    const now = audio.ctx.currentTime + delay;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function playSplashCollision() {
    if (audio.muted || !audio.ctx || audio.ctx.state !== "running") return;
    const now = audio.ctx.currentTime;
    // Low thump
    playTone(110, 0.16, "triangle", 0.16);
    // Filtered noise splash burst
    const len = Math.floor(audio.ctx.sampleRate * 0.22);
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 900;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.ctx.destination);
    src.start(now);
  }

  function playCheckpointSound() {
    playTone(523.25, 0.12, "triangle", 0.11, 0);
    playTone(659.25, 0.18, "triangle", 0.11, 0.09);
  }

  function playWinSound() {
    playTone(523.25, 0.14, "triangle", 0.12, 0);
    playTone(659.25, 0.14, "triangle", 0.12, 0.11);
    playTone(783.99, 0.16, "triangle", 0.12, 0.22);
    playTone(1046.5, 0.34, "triangle", 0.14, 0.34);
  }

  function playLoseSound() {
    playTone(300, 0.22, "sawtooth", 0.09, 0);
    playTone(210, 0.36, "sawtooth", 0.09, 0.18);
  }

  function updateEngineSound() {
    if (!audio.engineOsc || !audio.engineGain || !audio.ctx) return;
    const now = audio.ctx.currentTime;
    const speed = Math.hypot(player.vx, player.vy);
    const active = !audio.muted && gameState.status === "racing";
    const targetFreq = 52 + Math.min(speed * 0.45, 95);
    const targetGain = active ? Math.min(0.055, 0.015 + speed * 0.00018) : 0;
    audio.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
    audio.engineGain.gain.setTargetAtTime(targetGain, now, 0.08);
  }

  if (muteBtn) {
    muteBtn.addEventListener("click", toggleMute);
  }
  if (menuSoundBtn) {
    menuSoundBtn.addEventListener("click", toggleMute);
  }
  if (playBtn) {
    playBtn.addEventListener("click", () => {
      unlockAudio();
      if (mainMenu) mainMenu.classList.add("hidden");
      resetRace(1);
    });
  }
  if (instructionsBtn) {
    instructionsBtn.addEventListener("click", () => {
      if (mainMenu) mainMenu.classList.add("hidden");
      if (instructionsModal) instructionsModal.classList.remove("hidden");
    });
  }
  if (closeInstructionsBtn) {
    closeInstructionsBtn.addEventListener("click", () => {
      if (instructionsModal) instructionsModal.classList.add("hidden");
      if (mainMenu) mainMenu.classList.remove("hidden");
    });
  }
  if (pauseBtn) {
    pauseBtn.addEventListener("click", () => {
      if (gameState.status === "paused") closePauseMenu();
      else openPauseMenu();
    });
  }
  if (resumeBtn) resumeBtn.addEventListener("click", closePauseMenu);
  if (restartPauseBtn) {
    restartPauseBtn.addEventListener("click", () => {
      if (pauseMenu) pauseMenu.classList.add("hidden");
      resetRace(gameState.level);
    });
  }
  if (mainMenuBtn) mainMenuBtn.addEventListener("click", goToMainMenu);

  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape" || e.code === "KeyP") {
      if (gameState.status === "paused") closePauseMenu();
      else openPauseMenu();
    }
  });

  window.addEventListener("keydown", unlockAudio, { once: true });
  window.addEventListener("pointerdown", unlockAudio, { once: true });
  const tutorialTip = document.getElementById("tutorialTip");
  const resultModal = document.getElementById("resultModal");
  const resultCard = document.getElementById("resultCard");
  const resultBadge = document.getElementById("resultBadge");
  const resultTitle = document.getElementById("resultTitle");
  const finalScore = document.getElementById("finalScore");
  const finalTime = document.getElementById("finalTime");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const replayBtn = document.getElementById("replayBtn");
  const resultMainMenuBtn = document.getElementById("resultMainMenuBtn");

  function showResultModal(isWin) {
    if (!resultModal) return;
    const isFinalVictory = isWin && gameState.level >= 2;

    resultModal.classList.remove("hidden");
    if (resultCard) resultCard.classList.toggle("lose", !isWin);
    if (resultBadge) {
      resultBadge.textContent = isFinalVictory
        ? "CHAMPION"
        : isWin
          ? "LEVEL CLEAR"
          : "GAME OVER";
    }
    if (resultTitle) {
      resultTitle.textContent = isFinalVictory
        ? "Victory! All Levels Cleared!"
        : isWin
          ? `Level ${gameState.level} Completed!`
          : "Game Over · Time Up!";
    }
    if (finalScore) finalScore.textContent = `${Math.round(gameState.score)}`;
    if (finalTime) finalTime.textContent = `${gameState.elapsed.toFixed(1)}s`;
    if (nextLevelBtn) nextLevelBtn.classList.toggle("hidden", !isWin || isFinalVictory);
    if (replayBtn) {
      replayBtn.textContent = isFinalVictory
        ? "Play Again"
        : isWin
          ? "Replay"
          : "Restart";
    }
  }

  function hideResultModal() {
    if (resultModal) resultModal.classList.add("hidden");
  }

  function updateTutorialTip() {
    if (!tutorialTip) return;
    if (gameState.status === "menu") {
      tutorialTip.classList.add("hidden");
      return;
    }
    tutorialTip.classList.remove("hidden");

    if (gameState.status === "finished") {
      tutorialTip.innerHTML = gameState.level >= 2
        ? "All levels cleared! Click <strong>Play Again</strong> to race again."
        : `Level ${gameState.level} Complete! Click <strong>Next Level</strong> or press <strong>R</strong>.`;
      return;
    }
    if (gameState.status === "lost") {
      tutorialTip.innerHTML = `Time ran out! Click <strong>Restart</strong> or press <strong>R</strong> to retry Level ${gameState.level}.`;
      return;
    }
    if (gameState.status === "paused") {
      tutorialTip.innerHTML = "Game paused · Press <strong>P</strong> or <strong>Esc</strong> to resume.";
      return;
    }
    if (gameState.status === "ready") {
      tutorialTip.innerHTML = gameState.level === 1
        ? "Use <strong>WASD</strong> or <strong>Arrow Keys</strong> to steer · Ride the <strong>cyan currents</strong> for a boost!"
        : "Level 2: Watch for <strong>flipping currents</strong> and <strong>moving obstacles</strong>!";
      return;
    }
    if (nextCheckpointIndex === 0) {
      tutorialTip.innerHTML = gameState.level === 1
        ? "Follow the <strong>animated arrows</strong> — strong cyan currents give the fastest route to <strong>CP 1</strong>!"
        : "Pick the fast current lane to reach <strong>CP 1</strong>!";
    } else if (nextCheckpointIndex === 1) {
      tutorialTip.innerHTML = "Nice! Dodge obstacles and steer through <strong>CP 2</strong>.";
    } else if (nextCheckpointIndex === 2) {
      tutorialTip.innerHTML = "Almost there! Ride the current toward <strong>CP 3</strong>.";
    } else {
      tutorialTip.innerHTML = "All checkpoints cleared! Cross the checkered <strong>FINISH</strong> line!";
    }
  }

  function updateScoreHud() {
    if (scoreHud) {
      scoreHud.textContent = `${Math.round(gameState.score)}`;
    }
  }

  function addScore(delta) {
    gameState.score = Math.max(0, gameState.score + delta);
    updateScoreHud();
  }

  function updateSpeedHud() {
    const speedPx = Math.hypot(player.vx, player.vy);
    const kmh = Math.round(speedPx * 0.45);
    if (speedHud) {
      speedHud.innerHTML = `${kmh} <small>km/h</small>`;
    }
    if (speedBar) {
      const pct = Math.min(100, (kmh / 120) * 100);
      speedBar.style.width = `${pct.toFixed(1)}%`;
    }
  }

  function updateTimerHud() {
    if (levelHud) {
      levelHud.textContent = `${gameState.level}`;
    }
    if (timerHud) {
      timerHud.textContent = `${gameState.timeLeft.toFixed(1)}s`;
    }
    if (timerCard) {
      if (gameState.timeLeft <= 10 && gameState.status !== "finished") {
        timerCard.classList.add("warning");
      } else {
        timerCard.classList.remove("warning");
      }
    }
    if (stopwatchHud) {
      stopwatchHud.textContent = `${gameState.elapsed.toFixed(1)}s`;
    }
  }

  window.addEventListener("keydown", (e) => {
    input.keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    input.keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    input.keys.clear();
  });

  // === Level Definitions (Level 1 = Tutorial, Level 2 = Competing Currents) ===
  const LEVELS = {
    1: {
      timeLimit: 60,
      riverWaypoints: [
        { x: -40, y: 495 },
        { x: 110, y: 495 },
        { x: 250, y: 485 },
        { x: 350, y: 420 },
        { x: 360, y: 295 },
        { x: 385, y: 175 },
        { x: 510, y: 120 },
        { x: 650, y: 135 },
        { x: 755, y: 225 },
        { x: 760, y: 345 },
        { x: 825, y: 420 },
        { x: 925, y: 430 },
        { x: 1000, y: 430 },
      ],
      startLine: { x: 118, y: 495, angle: 0 },
      finishLine: { x: 878, y: 428, angle: 0 },
      playerStart: { x: 82, y: 495, angle: 0 },
      checkpoints: [
        { x: 356, y: 380, angle: -Math.PI / 2, label: "1" },
        { x: 515, y: 122, angle: -0.15, label: "2" },
        { x: 758, y: 270, angle: Math.PI / 2, label: "3" },
      ],
      currentZones: [
        { x: 205, y: 492, w: 120, h: 62, angle: -0.04, strength: "weak" },
        { x: 356, y: 315, w: 135, h: 68, angle: -1.52, strength: "strong" },
        { x: 478, y: 136, w: 125, h: 60, angle: -0.22, strength: "weak" },
        { x: 650, y: 145, w: 120, h: 66, angle: 0.42, strength: "strong" },
        { x: 758, y: 300, w: 115, h: 60, angle: 1.54, strength: "weak" },
        { x: 830, y: 422, w: 105, h: 64, angle: 0.08, strength: "strong" },
      ],
      obstacles: [
        { type: "rock", x: 255, y: 455, r: 14 },
        { type: "log", x: 585, y: 112, len: 38, r: 9, angle: 0.15, bobOffset: 0.6 },
        { type: "barrier", x: 785, y: 345, len: 38, r: 9, angle: 0.25, bobOffset: 1.2 },
      ],
    },
    2: {
      timeLimit: 50,
      riverWaypoints: [
        { x: -40, y: 490 },
        { x: 105, y: 490 },
        { x: 215, y: 455 },
        { x: 250, y: 310 },
        { x: 270, y: 150 },
        { x: 390, y: 120 },
        { x: 490, y: 235 },
        { x: 510, y: 395 },
        { x: 615, y: 455 },
        { x: 715, y: 350 },
        { x: 745, y: 190 },
        { x: 855, y: 145 },
        { x: 1000, y: 145 },
      ],
      startLine: { x: 105, y: 490, angle: 0 },
      finishLine: { x: 878, y: 145, angle: 0 },
      playerStart: { x: 72, y: 490, angle: 0 },
      checkpoints: [
        { x: 262, y: 235, angle: -Math.PI / 2, label: "1" },
        { x: 505, y: 335, angle: Math.PI / 2, label: "2" },
        { x: 732, y: 245, angle: -Math.PI / 2, label: "3" },
      ],
      // Competing currents: fast favorable lines vs. cross/counter-currents (some flip predictably)
      currentZones: [
        { x: 222, y: 365, w: 110, h: 48, angle: -1.45, strength: "strong" },
        { x: 282, y: 345, w: 96, h: 44, angle: 1.65, strength: "weak", flipPeriod: 6 },
        { x: 365, y: 120, w: 110, h: 52, angle: 0.15, strength: "strong" },
        { x: 472, y: 275, w: 108, h: 46, angle: 1.5, strength: "strong" },
        { x: 530, y: 275, w: 96, h: 44, angle: -1.62, strength: "weak", flipPeriod: 5.5 },
        { x: 610, y: 450, w: 108, h: 50, angle: -0.2, strength: "strong" },
        { x: 715, y: 260, w: 115, h: 48, angle: -1.42, strength: "strong" },
        { x: 772, y: 255, w: 98, h: 44, angle: 1.72, strength: "weak", flipPeriod: 6.5 },
        { x: 825, y: 150, w: 92, h: 50, angle: -0.05, strength: "strong" },
      ],
      // Includes moving floating logs & barriers with predictable patrol motion
      obstacles: [
        { type: "rock", x: 185, y: 470, r: 14 },
        { type: "log", x: 260, y: 290, len: 38, r: 9, angle: 0.35, bobOffset: 0.2, move: { axis: "x", amp: 24, speed: 1.6, phase: 0 } },
        { type: "barrier", x: 415, y: 150, len: 42, r: 9, angle: -0.55, bobOffset: 0.9, move: { axis: "y", amp: 22, speed: 1.8, phase: 1.1 } },
        { type: "rock", x: 505, y: 385, r: 15 },
        { type: "log", x: 645, y: 415, len: 40, r: 9, angle: -0.4, bobOffset: 1.7, move: { axis: "x", amp: 26, speed: 1.5, phase: 2.0 } },
        { type: "barrier", x: 738, y: 310, len: 38, r: 9, angle: 0.2, bobOffset: 2.3, move: { axis: "x", amp: 22, speed: 2.0, phase: 0.6 } },
        { type: "rock", x: 790, y: 168, r: 14 },
      ],
    },
  };

  // Active level data (swapped by loadLevel)
  let riverWaypoints = LEVELS[1].riverWaypoints;

  const trees = [
    { x: 75, y: 110, r: 24, shade: "#255832" },
    { x: 130, y: 80, r: 18, shade: "#2e6b3d" },
    { x: 165, y: 155, r: 26, shade: "#1f4d2c" },
    { x: 90, y: 240, r: 22, shade: "#296037" },
    { x: 185, y: 290, r: 20, shade: "#245531" },
    { x: 62, y: 360, r: 19, shade: "#2f6d3e" },
    { x: 250, y: 88, r: 21, shade: "#235430" },
    { x: 550, y: 290, r: 26, shade: "#214f2d" },
    { x: 585, y: 345, r: 20, shade: "#2d693c" },
    { x: 530, y: 410, r: 24, shade: "#255732" },
    { x: 605, y: 485, r: 22, shade: "#1f4b2b" },
    { x: 470, y: 525, r: 25, shade: "#2a6239" },
    { x: 875, y: 95, r: 26, shade: "#22512f" },
    { x: 915, y: 160, r: 20, shade: "#2f6b3e" },
    { x: 865, y: 245, r: 18, shade: "#255933" },
    { x: 700, y: 535, r: 23, shade: "#23532f" },
    { x: 840, y: 555, r: 20, shade: "#2c663a" },
    { x: 220, y: 575, r: 18, shade: "#265a34" },
  ];

  const shoreRocks = [
    { x: 265, y: 392, rx: 12, ry: 8, rot: -0.4 },
    { x: 452, y: 248, rx: 14, ry: 9, rot: 0.3 },
    { x: 655, y: 228, rx: 11, ry: 8, rot: 0.6 },
    { x: 678, y: 382, rx: 13, ry: 9, rot: -0.2 },
    { x: 458, y: 52, rx: 12, ry: 7, rot: 0.15 },
    { x: 830, y: 332, rx: 10, ry: 7, rot: -0.5 },
  ];

  // Active level arrays populated by loadLevel()
  let startLine = { ...LEVELS[1].startLine };
  let finishLine = { ...LEVELS[1].finishLine };
  let checkpoints = [];
  let nextCheckpointIndex = 0;
  let obstacles = [];
  let riverSamples = [];
  let currentZones = [];
  let currentParticles = [];

  function rebuildRiverSamples() {
    riverSamples = [];
    for (let i = 1; i < riverWaypoints.length - 1; i++) {
      const p0 = i === 1 ? riverWaypoints[0] : {
        x: (riverWaypoints[i - 1].x + riverWaypoints[i].x) / 2,
        y: (riverWaypoints[i - 1].y + riverWaypoints[i].y) / 2,
      };
      const p1 = riverWaypoints[i];
      const p2 = i === riverWaypoints.length - 2 ? riverWaypoints[riverWaypoints.length - 1] : {
        x: (riverWaypoints[i].x + riverWaypoints[i + 1].x) / 2,
        y: (riverWaypoints[i].y + riverWaypoints[i + 1].y) / 2,
      };
      const steps = 10;
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        riverSamples.push({
          x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
          y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
        });
      }
    }
    riverSamples.push({ ...riverWaypoints[riverWaypoints.length - 1] });
  }

  function rebuildCurrentParticles() {
    currentParticles = [];
    for (let zi = 0; zi < currentZones.length; zi++) {
      const z = currentZones[zi];
      const count = z.strength === "strong" ? 18 : 10;
      for (let i = 0; i < count; i++) {
        currentParticles.push({
          zoneIndex: zi,
          lx: (Math.random() - 0.5) * z.w,
          ly: (Math.random() - 0.5) * (z.h - 14),
          speed: (z.strength === "strong" ? 115 : 62) * (0.8 + Math.random() * 0.4),
          len: z.strength === "strong" ? 12 + Math.random() * 10 : 7 + Math.random() * 6,
          alpha: 0.35 + Math.random() * 0.45,
        });
      }
    }
  }

  function loadLevel(levelNum) {
    const data = LEVELS[levelNum] || LEVELS[2];
    gameState.level = levelNum;
    gameState.timeLimit = data.timeLimit;
    riverWaypoints = data.riverWaypoints;
    startLine = { ...data.startLine };
    finishLine = { ...data.finishLine };
    checkpoints = data.checkpoints.map((cp) => ({ ...cp, passed: false }));
    nextCheckpointIndex = 0;
    obstacles = data.obstacles.map((o) => ({ ...o, baseX: o.x, baseY: o.y }));
    currentZones = data.currentZones.map((z) => ({ ...z, baseAngle: z.angle }));
    rebuildRiverSamples();
    rebuildCurrentParticles();
    player.x = data.playerStart.x;
    player.y = data.playerStart.y;
    player.angle = data.playerStart.angle;
    player.vx = 0;
    player.vy = 0;
    updateCheckpointHud();
  }

  // Visual collision effects (rings + splash particles + screen shake)
  const collisionEffects = [];
  let screenShake = 0;
  let hitFlashTimer = 0;

  function spawnCollisionEffect(x, y) {
    collisionEffects.push({
      type: "ring",
      x,
      y,
      r: 8,
      maxR: 38,
      life: 0.4,
      maxLife: 0.4,
    });
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
      const spd = 70 + Math.random() * 90;
      collisionEffects.push({
        type: "drop",
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2.5 + Math.random() * 2.5,
        life: 0.35 + Math.random() * 0.15,
        maxLife: 0.5,
      });
    }
    screenShake = Math.max(screenShake, 6);
    hitFlashTimer = 0.22;
  }

  function updateCollisionEffects(dt) {
    if (screenShake > 0) screenShake = Math.max(0, screenShake - 28 * dt);
    if (hitFlashTimer > 0) hitFlashTimer = Math.max(0, hitFlashTimer - dt);

    for (let i = collisionEffects.length - 1; i >= 0; i--) {
      const fx = collisionEffects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        collisionEffects.splice(i, 1);
        continue;
      }
      if (fx.type === "ring") {
        fx.r += (fx.maxR - fx.r) * Math.min(1, dt * 10);
      } else {
        fx.x += fx.vx * dt;
        fx.y += fx.vy * dt;
        fx.vx *= 0.92;
        fx.vy *= 0.92;
      }
    }
  }

  function drawObstacles(timeSec) {
    for (const o of obstacles) {
      const bob = o.type === "rock" ? 0 : Math.sin(timeSec * 2.6 + o.bobOffset) * 1.4;
      ctx.save();
      ctx.translate(o.x, o.y + bob);

      if (o.type === "rock") {
        // Subtle water ripple around rock
        ctx.strokeStyle = "rgba(210, 248, 255, 0.35)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, o.r + 3 + Math.sin(timeSec * 3 + o.x) * 1.5, 0, Math.PI * 2);
        ctx.stroke();

        // Shadow
        ctx.fillStyle = "rgba(0, 22, 34, 0.36)";
        ctx.beginPath();
        ctx.arc(2, 3, o.r, 0, Math.PI * 2);
        ctx.fill();

        // Main boulder
        ctx.fillStyle = "#64748b";
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, o.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Highlight facet
        ctx.fillStyle = "#94a3b8";
        ctx.beginPath();
        ctx.arc(-o.r * 0.28, -o.r * 0.25, o.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.type === "log") {
        ctx.rotate(o.angle);
        const hw = o.len / 2;

        // Shadow
        ctx.fillStyle = "rgba(0, 22, 34, 0.34)";
        ctx.beginPath();
        ctx.roundRect(-hw + 2, -o.r + 3, o.len, o.r * 2, o.r);
        ctx.fill();

        // Wooden log body
        ctx.fillStyle = "#8b5a2b";
        ctx.strokeStyle = "#4a2e14";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-hw, -o.r, o.len, o.r * 2, o.r);
        ctx.fill();
        ctx.stroke();

        // Wood grain highlight
        ctx.strokeStyle = "rgba(210, 165, 115, 0.45)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-hw + 7, -2);
        ctx.lineTo(hw - 7, -2);
        ctx.stroke();
      } else if (o.type === "barrier") {
        ctx.rotate(o.angle);
        const hw = o.len / 2;

        // Shadow
        ctx.fillStyle = "rgba(0, 22, 34, 0.34)";
        ctx.beginPath();
        ctx.roundRect(-hw + 2, -o.r + 3, o.len, o.r * 2, o.r);
        ctx.fill();

        // White base
        ctx.fillStyle = "#f8fafc";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-hw, -o.r, o.len, o.r * 2, o.r);
        ctx.fill();

        // Orange hazard stripes clipped inside
        ctx.save();
        ctx.clip();
        ctx.fillStyle = "#f97316";
        for (let sx = -hw; sx < hw; sx += 14) {
          ctx.fillRect(sx, -o.r, 7, o.r * 2);
        }
        ctx.restore();

        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function drawCollisionEffects() {
    for (const fx of collisionEffects) {
      const alpha = Math.max(0, fx.life / fx.maxLife);
      if (fx.type === "ring") {
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.9})`;
        ctx.lineWidth = 3.5 * alpha + 1;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(224, 247, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function resolveObstacleCollisions() {
    for (const o of obstacles) {
      let cx = o.x;
      let cy = o.y;

      if (o.type === "log" || o.type === "barrier") {
        const hw = o.len / 2 - o.r * 0.6;
        const cos = Math.cos(o.angle);
        const sin = Math.sin(o.angle);
        const ax = o.x - cos * hw;
        const ay = o.y - sin * hw;
        const bx = o.x + cos * hw;
        const by = o.y + sin * hw;
        const dx = bx - ax;
        const dy = by - ay;
        const lenSq = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((player.x - ax) * dx + (player.y - ay) * dy) / lenSq));
        cx = ax + t * dx;
        cy = ay + t * dy;
      }

      const dx = player.x - cx;
      const dy = player.y - cy;
      const dist = Math.hypot(dx, dy);
      const minDist = player.radius + o.r;

      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : 1;
        const ny = dist > 0.001 ? dy / dist : 0;
        const overlap = minDist - dist;

        // Separate player from obstacle
        player.x += nx * overlap;
        player.y += ny * overlap;

        // Reduce player's speed and give a slight knockback
        const impactSpeed = Math.hypot(player.vx, player.vy);
        player.vx = player.vx * 0.35 + nx * Math.max(35, impactSpeed * 0.25);
        player.vy = player.vy * 0.35 + ny * Math.max(35, impactSpeed * 0.25);

        if (hitFlashTimer <= 0.05) {
          spawnCollisionEffect(cx + nx * o.r, cy + ny * o.r);
          playSplashCollision();
          addScore(-75);
        }
      }
    }
  }

  function updateDynamicHazards(timeSec) {
    // Move floating obstacles along predictable sine patrol paths
    for (const o of obstacles) {
      if (!o.move) continue;
      const offset = Math.sin(timeSec * o.move.speed + o.move.phase) * o.move.amp;
      if (o.move.axis === "x") {
        o.x = o.baseX + offset;
      } else {
        o.y = o.baseY + offset;
      }
    }

    // Flip designated Level 2 currents on a predictable cycle
    for (const z of currentZones) {
      if (!z.flipPeriod) continue;
      const cycle = Math.floor(timeSec / z.flipPeriod) % 2;
      z.angle = cycle === 0 ? z.baseAngle : z.baseAngle + Math.PI;
    }
  }

  function getClosestRiverPoint(px, py) {
    let bestDistSq = Infinity;
    let bestX = px;
    let bestY = py;
    for (let i = 0; i < riverSamples.length - 1; i++) {
      const a = riverSamples[i];
      const b = riverSamples[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / lenSq));
      const cx = a.x + t * dx;
      const cy = a.y + t * dy;
      const dSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestX = cx;
        bestY = cy;
      }
    }
    return { x: bestX, y: bestY, dist: Math.sqrt(bestDistSq) };
  }

  const checkpointHud = document.getElementById("checkpointHud");
  const checkpointCard = document.getElementById("checkpointCard");

  function updateCheckpointHud() {
    if (checkpointHud) {
      checkpointHud.textContent = `${nextCheckpointIndex} / ${checkpoints.length}`;
    }
    if (checkpointCard) {
      if (nextCheckpointIndex === checkpoints.length) {
        checkpointCard.classList.add("complete");
      } else {
        checkpointCard.classList.remove("complete");
      }
    }
  }

  function updateCurrentParticles(dt) {
    for (const p of currentParticles) {
      const z = currentZones[p.zoneIndex];
      p.lx += p.speed * dt;
      if (p.lx > z.w / 2) {
        p.lx = -z.w / 2;
        p.ly = (Math.random() - 0.5) * (z.h - 14);
      }
    }
  }

  function drawCurrentZones(timeSec) {
    for (let zi = 0; zi < currentZones.length; zi++) {
      const z = currentZones[zi];
      const isStrong = z.strength === "strong";
      const hw = z.w / 2;
      const hh = z.h / 2;
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * (isStrong ? 4.2 : 2.2) + zi);

      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.rotate(z.angle);

      // Clip effects inside rounded capsule zone
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, z.w, z.h, hh);
      ctx.save();
      ctx.clip();

      // Zone tint fill (strong = vibrant cyan, weak = softer sky blue)
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      if (isStrong) {
        grad.addColorStop(0, "rgba(6, 182, 212, 0.08)");
        grad.addColorStop(0.5, `rgba(34, 211, 238, ${0.26 + pulse * 0.08})`);
        grad.addColorStop(1, "rgba(103, 232, 249, 0.12)");
      } else {
        grad.addColorStop(0, "rgba(56, 189, 248, 0.04)");
        grad.addColorStop(0.5, `rgba(125, 211, 252, ${0.14 + pulse * 0.05})`);
        grad.addColorStop(1, "rgba(186, 230, 253, 0.05)");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh, z.w, z.h);

      // Subtle scrolling parallel current lanes
      ctx.strokeStyle = isStrong
        ? "rgba(165, 243, 252, 0.25)"
        : "rgba(186, 230, 253, 0.14)";
      ctx.lineWidth = isStrong ? 2 : 1.2;
      ctx.setLineDash(isStrong ? [16, 14] : [10, 18]);
      ctx.lineDashOffset = -(timeSec * (isStrong ? 90 : 42));
      const laneOffsets = isStrong ? [-hh * 0.55, 0, hh * 0.55] : [-hh * 0.42, hh * 0.42];
      for (const oy of laneOffsets) {
        ctx.beginPath();
        ctx.moveTo(-hw, oy);
        ctx.lineTo(hw, oy);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Animated directional chevron arrows
      const arrowCount = isStrong ? 4 : 3;
      const spacing = z.w / arrowCount;
      const scroll = ((timeSec * (isStrong ? 72 : 34)) % spacing);
      for (let i = -1; i <= arrowCount; i++) {
        const ax = -hw + i * spacing + scroll;
        const normX = Math.abs(ax / hw);
        const fade = Math.max(0, 1 - Math.pow(normX, 2.2));
        if (fade <= 0.05) continue;

        ctx.strokeStyle = isStrong
          ? `rgba(224, 242, 254, ${fade * 0.88})`
          : `rgba(186, 230, 253, ${fade * 0.55})`;
        ctx.lineWidth = isStrong ? 3.2 : 2.1;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Primary chevron
        const s = isStrong ? 11 : 8;
        ctx.beginPath();
        ctx.moveTo(ax - s * 0.6, -s);
        ctx.lineTo(ax + s * 0.45, 0);
        ctx.lineTo(ax - s * 0.6, s);
        ctx.stroke();

        // Extra trailing chevron for strong currents
        if (isStrong) {
          ctx.strokeStyle = `rgba(103, 232, 249, ${fade * 0.65})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(ax - s * 1.4, -s * 0.8);
          ctx.lineTo(ax - s * 0.45, 0);
          ctx.lineTo(ax - s * 1.4, s * 0.8);
          ctx.stroke();
        }
      }

      // Flowing water particles inside this zone
      ctx.lineCap = "round";
      for (const p of currentParticles) {
        if (p.zoneIndex !== zi) continue;
        const normX = Math.abs(p.lx / hw);
        const fade = Math.max(0, 1 - Math.pow(normX, 2.5));
        ctx.strokeStyle = isStrong
          ? `rgba(236, 254, 255, ${p.alpha * fade})`
          : `rgba(224, 242, 254, ${p.alpha * 0.75 * fade})`;
        ctx.lineWidth = isStrong ? 2.2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(p.lx - p.len, p.ly);
        ctx.lineTo(p.lx, p.ly);
        ctx.stroke();
      }

      ctx.restore(); // end clip

      // Zone outline (dashed for weak, glowing solid for strong)
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, z.w, z.h, hh);
      if (isStrong) {
        ctx.strokeStyle = `rgba(103, 232, 249, ${0.48 + pulse * 0.22})`;
        ctx.lineWidth = 2.2;
      } else {
        ctx.strokeStyle = "rgba(186, 230, 253, 0.28)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([8, 8]);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();
    }
  }

  const player = {
    x: 82,
    y: 495,
    vx: 0,
    vy: 0,
    angle: 0,
    width: 20,
    length: 40,
    radius: 14,
  };

  function traceRiverPath() {
    ctx.beginPath();
    ctx.moveTo(riverWaypoints[0].x, riverWaypoints[0].y);
    for (let i = 1; i < riverWaypoints.length - 1; i++) {
      const midX = (riverWaypoints[i].x + riverWaypoints[i + 1].x) / 2;
      const midY = (riverWaypoints[i].y + riverWaypoints[i + 1].y) / 2;
      ctx.quadraticCurveTo(riverWaypoints[i].x, riverWaypoints[i].y, midX, midY);
    }
    const last = riverWaypoints[riverWaypoints.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  function drawBackgroundGrass() {
    const grad = ctx.createLinearGradient(0, 0, 0, BASE_HEIGHT);
    grad.addColorStop(0, "#3a7d4c");
    grad.addColorStop(0.5, "#316d42");
    grad.addColorStop(1, "#2a5f39");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
  }

  function drawRiver(timeSec) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Outer bank shadow
    traceRiverPath();
    ctx.strokeStyle = "#224d2e";
    ctx.lineWidth = RIVER_WIDTH + 44;
    ctx.stroke();

    // Sandy shoreline
    traceRiverPath();
    ctx.strokeStyle = "#c9b68a";
    ctx.lineWidth = RIVER_WIDTH + 22;
    ctx.stroke();

    // Shallow water rim
    traceRiverPath();
    ctx.strokeStyle = "#3ba9c4";
    ctx.lineWidth = RIVER_WIDTH + 6;
    ctx.stroke();

    // Animated bank foam
    ctx.setLineDash([22, 30]);
    ctx.lineDashOffset = -(timeSec * 24);
    traceRiverPath();
    ctx.strokeStyle = "rgba(224, 247, 255, 0.34)";
    ctx.lineWidth = RIVER_WIDTH - 2;
    ctx.stroke();
    ctx.setLineDash([]);

    // Main river body
    traceRiverPath();
    ctx.strokeStyle = "#167ca1";
    ctx.lineWidth = RIVER_WIDTH - 10;
    ctx.stroke();

    // Mid-depth water
    traceRiverPath();
    ctx.strokeStyle = "#127094";
    ctx.lineWidth = RIVER_WIDTH - 34;
    ctx.stroke();

    // Deep center channel
    traceRiverPath();
    ctx.strokeStyle = "#0f6387";
    ctx.lineWidth = RIVER_WIDTH - 62;
    ctx.stroke();

    // Animated flow streaks
    ctx.setLineDash([34, 48]);
    ctx.lineDashOffset = -(timeSec * 68);
    traceRiverPath();
    ctx.strokeStyle = "rgba(186, 240, 255, 0.32)";
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.setLineDash([20, 58]);
    ctx.lineDashOffset = -(timeSec * 46) - 24;
    traceRiverPath();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Surface glints
    ctx.setLineDash([4, 96]);
    ctx.lineDashOffset = -(timeSec * 82) - 12;
    traceRiverPath();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawBuoy(x, y, color) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.beginPath();
    ctx.arc(x + 2, y + 3, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function drawLineBadge(x, y, text, bgColor) {
    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    const textW = ctx.measureText(text).width;
    const boxW = textW + 20;
    const boxH = 22;

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - boxW / 2, y - boxH / 2, boxW, boxH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
  }

  function drawStartLine() {
    const half = (RIVER_WIDTH - 12) / 2;
    ctx.save();
    ctx.translate(startLine.x, startLine.y);
    ctx.rotate(startLine.angle);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 6;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(0, -half);
    ctx.lineTo(0, half);
    ctx.stroke();
    ctx.setLineDash([]);

    drawBuoy(0, -half, "#22c55e");
    drawBuoy(0, half, "#22c55e");
    drawLineBadge(0, -half - 26, "START", "#16a34a");
    ctx.restore();
  }

  function drawCheckpoints() {
    const half = (RIVER_WIDTH - 16) / 2;
    const pulse = 0.5 + 0.5 * Math.sin(gameState.time * 5.2);

    for (let i = 0; i < checkpoints.length; i++) {
      const cp = checkpoints[i];
      const isNext = i === nextCheckpointIndex;

      ctx.save();
      ctx.translate(cp.x, cp.y);
      ctx.rotate(cp.angle);

      let lineColor = "rgba(148, 163, 184, 0.45)";
      let buoyColor = "#64748b";
      let badgeBg = "#475569";

      if (cp.passed) {
        lineColor = "rgba(74, 222, 128, 0.9)";
        buoyColor = "#22c55e";
        badgeBg = "#16a34a";
      } else if (isNext) {
        lineColor = `rgba(251, 191, 36, ${0.7 + pulse * 0.3})`;
        buoyColor = "#f59e0b";
        badgeBg = "#d97706";
      }

      ctx.strokeStyle = lineColor;
      ctx.lineWidth = isNext ? 5.5 : 3.5;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(0, -half);
      ctx.lineTo(0, half);
      ctx.stroke();
      ctx.setLineDash([]);

      drawBuoy(0, -half, buoyColor);
      drawBuoy(0, half, buoyColor);

      // Small checkpoint label
      ctx.rotate(-cp.angle);
      drawLineBadge(0, -half - 20, `CP ${cp.label}`, badgeBg);
      ctx.restore();
    }
  }

  function drawFinishLine() {
    const half = (RIVER_WIDTH - 12) / 2;
    const squares = 10;
    const size = (half * 2) / squares;

    ctx.save();
    ctx.translate(finishLine.x, finishLine.y);
    ctx.rotate(finishLine.angle);

    for (let i = 0; i < squares; i++) {
      const y = -half + i * size;
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : "#111827";
      ctx.fillRect(-8, y, 8, size);
      ctx.fillStyle = i % 2 === 0 ? "#111827" : "#ffffff";
      ctx.fillRect(0, y, 8, size);
    }

    drawBuoy(0, -half, "#ef4444");
    drawBuoy(0, half, "#ef4444");
    drawLineBadge(0, -half - 26, "FINISH", "#dc2626");
    ctx.restore();
  }

  function drawProps() {
    for (const r of shoreRocks) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.rot);
      ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
      ctx.beginPath();
      ctx.ellipse(2, 3, r.rx, r.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#8a9499";
      ctx.beginPath();
      ctx.ellipse(0, 0, r.rx, r.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#a7b1b6";
      ctx.beginPath();
      ctx.ellipse(-2, -2, r.rx * 0.55, r.ry * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const t of trees) {
      ctx.fillStyle = "rgba(10, 28, 16, 0.28)";
      ctx.beginPath();
      ctx.arc(t.x + 5, t.y + 6, t.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = t.shade;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(134, 214, 148, 0.25)";
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.28, t.y - t.r * 0.28, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayerBoat(boat, timeSec) {
    const bob = Math.sin(timeSec * 3.8) * 1.1;
    ctx.save();
    ctx.translate(boat.x, boat.y + bob);
    ctx.rotate(boat.angle);

    const ripple = (timeSec * 1.2) % 1;
    ctx.strokeStyle = `rgba(210, 248, 255, ${(1 - ripple) * 0.35})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-4, 0, 18 + ripple * 12, 11 + ripple * 7, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(0, 25, 38, 0.35)";
    ctx.beginPath();
    ctx.moveTo(22, 3);
    ctx.quadraticCurveTo(10, 14, -18, 12);
    ctx.lineTo(-20, 3);
    ctx.lineTo(-18, -6);
    ctx.quadraticCurveTo(10, -8, 22, 3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(21, 0);
    ctx.quadraticCurveTo(8, 11, -17, 9.5);
    ctx.lineTo(-19, 0);
    ctx.lineTo(-17, -9.5);
    ctx.quadraticCurveTo(8, -11, 21, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.quadraticCurveTo(7, 6.2, -13, 5.5);
    ctx.lineTo(-13, -5.5);
    ctx.quadraticCurveTo(7, -6.2, 16, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillRect(-12, -1.2, 23, 2.4);

    ctx.fillStyle = "#0f293a";
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.quadraticCurveTo(2, 5.2, -6, 4.8);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-6, -4.8);
    ctx.quadraticCurveTo(2, -5.2, 5, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(186, 230, 253, 0.7)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(3, -3.2);
    ctx.quadraticCurveTo(4.6, 0, 3, 3.2);
    ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(-22, -3.5, 5, 7, 1.5);
    ctx.fill();

    ctx.restore();
  }

  function resetRace(nextLevel) {
    loadLevel(typeof nextLevel === "number" ? nextLevel : gameState.level);
    gameState.status = "ready";
    gameState.timeLeft = gameState.timeLimit;
    gameState.elapsed = 0;
    gameState.score = 0;
    audio.lastWarnSec = -1;
    hideResultModal();
    updateTimerHud();
    updateScoreHud();
    updateSpeedHud();
  }

  loadLevel(1);

  if (nextLevelBtn) {
    nextLevelBtn.addEventListener("click", () => {
      resetRace(gameState.level + 1);
    });
  }
  if (replayBtn) {
    replayBtn.addEventListener("click", () => {
      if (gameState.status === "finished" && gameState.level >= 2) {
        resetRace(1); // Play Again starts from Level 1
      } else {
        resetRace(gameState.level); // Restart / Replay current level
      }
    });
  }
  if (resultMainMenuBtn) {
    resultMainMenuBtn.addEventListener("click", goToMainMenu);
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyR") {
      resetRace();
    }
  });

  function updatePlayer(dt) {
    const forward = (input.keys.has("ArrowUp") || input.keys.has("KeyW") ? 1 : 0) -
      (input.keys.has("ArrowDown") || input.keys.has("KeyS") ? 0.55 : 0);
    const turn = (input.keys.has("ArrowRight") || input.keys.has("KeyD") ? 1 : 0) -
      (input.keys.has("ArrowLeft") || input.keys.has("KeyA") ? 1 : 0);

    if ((forward !== 0 || turn !== 0) && gameState.status === "ready") {
      gameState.status = "racing";
    }

    if (gameState.status === "racing") {
      gameState.elapsed += dt;
      gameState.timeLeft = Math.max(0, gameState.timeLeft - dt);
      const speed = Math.hypot(player.vx, player.vy);
      if (speed > 120) {
        addScore(10 * dt);
      }
      if (gameState.timeLeft <= 10 && gameState.timeLeft > 0) {
        const sec = Math.ceil(gameState.timeLeft);
        if (sec !== audio.lastWarnSec) {
          audio.lastWarnSec = sec;
          playTone(880, 0.08, "square", 0.045);
        }
      }
      if (gameState.timeLeft <= 0) {
        gameState.status = "lost";
        playLoseSound();
        showResultModal(false);
      }
      updateTimerHud();
    }

    if (gameState.status !== "finished" && gameState.status !== "lost") {
      player.angle += turn * 3.1 * dt;
      player.vx += Math.cos(player.angle) * forward * 280 * dt;
      player.vy += Math.sin(player.angle) * forward * 280 * dt;
    }

    // Apply push from any current zone containing the player
    for (const z of currentZones) {
      const dx = player.x - z.x;
      const dy = player.y - z.y;
      const cos = Math.cos(-z.angle);
      const sin = Math.sin(-z.angle);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      if (Math.abs(lx) <= z.w / 2 && Math.abs(ly) <= z.h / 2) {
        const push = z.strength === "strong" ? 190 : 95;
        player.vx += Math.cos(z.angle) * push * dt;
        player.vy += Math.sin(z.angle) * push * dt;
      }
    }

    // Water drag
    const damping = Math.pow(0.24, dt);
    player.vx *= damping;
    player.vy *= damping;

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep boat navigable inside the river banks
    const maxOffset = (RIVER_WIDTH - 24) / 2;
    const closest = getClosestRiverPoint(player.x, player.y);
    if (closest.dist > maxOffset) {
      const nx = (player.x - closest.x) / (closest.dist || 1);
      const ny = (player.y - closest.y) / (closest.dist || 1);
      player.x = closest.x + nx * maxOffset;
      player.y = closest.y + ny * maxOffset;
      // Gentle bounce off bank
      const dot = player.vx * nx + player.vy * ny;
      if (dot > 0) {
        player.vx -= 1.3 * dot * nx;
        player.vy -= 1.3 * dot * ny;
      }
    }

    // Obstacle collisions (logs, rocks, floating barriers)
    resolveObstacleCollisions();

    // Clamp to visible track bounds
    player.x = Math.max(24, Math.min(BASE_WIDTH - 24, player.x));
    player.y = Math.max(24, Math.min(BASE_HEIGHT - 24, player.y));

    // Ordered checkpoints (must pass CP 1 -> CP 2 -> CP 3 in sequence)
    if (nextCheckpointIndex < checkpoints.length) {
      const targetCp = checkpoints[nextCheckpointIndex];
      const d = Math.hypot(player.x - targetCp.x, player.y - targetCp.y);
      if (d < RIVER_WIDTH * 0.52) {
        targetCp.passed = true;
        nextCheckpointIndex++;
        playCheckpointSound();
        addScore(250);
        updateCheckpointHud();
      }
    }

    // Finish line (all checkpoints must be passed in order)
    if (gameState.status !== "finished" && gameState.status !== "lost") {
      const allPassed = nextCheckpointIndex === checkpoints.length;
      if (allPassed && Math.hypot(player.x - finishLine.x, player.y - finishLine.y) < 58) {
        gameState.status = "finished";
        playWinSound();
        addScore(500 + Math.round(gameState.timeLeft * 20));
        updateTimerHud();
        showResultModal(true);
      }
    }
  }

  function drawFinishBanner() {
    // Handled by the Level Completed / Time Up HTML overlay modal
  }

  // === Game Loop ===
  function update(dt) {
    gameState.time += dt;
    if (gameState.status === "menu" || gameState.status === "paused") {
      updateCurrentParticles(dt * 0.6);
      updateEngineSound();
      return;
    }
    updateDynamicHazards(gameState.time);
    updateCurrentParticles(dt);
    updatePlayer(dt);
    updateSpeedHud();
    updateEngineSound();
    updateTutorialTip();
    updateCollisionEffects(dt);
  }

  function render() {
    // Fill full-screen background in case aspect ratio differs
    ctx.fillStyle = "#2a5f39";
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    // Keep the entire 960x600 track visible on one screen
    const scale = Math.min(viewWidth / BASE_WIDTH, viewHeight / BASE_HEIGHT);
    const shakeX = screenShake > 0 ? (Math.random() - 0.5) * screenShake : 0;
    const shakeY = screenShake > 0 ? (Math.random() - 0.5) * screenShake : 0;
    const offsetX = (viewWidth - BASE_WIDTH * scale) / 2 + shakeX;
    const offsetY = (viewHeight - BASE_HEIGHT * scale) / 2 + shakeY;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    drawBackgroundGrass();
    drawRiver(gameState.time);
    drawCurrentZones(gameState.time);
    drawProps();
    drawStartLine();
    drawCheckpoints();
    drawFinishLine();
    drawObstacles(gameState.time);
    drawPlayerBoat(player, gameState.time);
    drawCollisionEffects();
    drawFinishBanner();

    ctx.restore();
  }

  function gameLoop(nowMs) {
    if (!gameState.lastFrameTime) {
      gameState.lastFrameTime = nowMs;
    }
    const rawDt = (nowMs - gameState.lastFrameTime) * 0.001;
    const dt = Math.min(Math.max(rawDt, 0), MAX_DT);
    gameState.lastFrameTime = nowMs;

    if (gameState.running) {
      update(dt);
    }
    render();
    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
})();
