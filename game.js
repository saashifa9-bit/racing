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
    status: "ready", // "ready" | "racing" | "finished"
  };

  window.addEventListener("keydown", (e) => {
    input.keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    input.keys.delete(e.code);
  });

  // === World Layout (in base 960x600 coordinates, scaled to fill viewport) ===
  const riverWaypoints = [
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
  ];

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

  const startLine = { x: 118, y: 495, angle: 0 };
  const finishLine = { x: 878, y: 428, angle: 0 };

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

  // === Game Loop ===
  function update(dt) {
    gameState.time += dt;
  }

  function render() {
    // Fill full-screen background in case aspect ratio differs
    ctx.fillStyle = "#2a5f39";
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    // Scale base 960x600 world to fit and center within full-screen viewport
    const scale = Math.max(viewWidth / BASE_WIDTH, viewHeight / BASE_HEIGHT);
    const offsetX = (viewWidth - BASE_WIDTH * scale) / 2;
    const offsetY = (viewHeight - BASE_HEIGHT * scale) / 2;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    drawBackgroundGrass();
    drawRiver(gameState.time);
    drawProps();
    drawStartLine();
    drawFinishLine();
    drawPlayerBoat(player, gameState.time);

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
