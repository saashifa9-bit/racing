(() => {
  // === Kaleido Pantograph — Phase 1: Project Setup ===
  const canvas = document.getElementById("kaleidoCanvas");
  const ctx = canvas.getContext("2d");

  let width = 0;
  let height = 0;
  let cx = 0;
  let cy = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const state = {
    time: 0,
    lastFrameTime: 0,
    symmetrySlices: 8,
  };

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.floor(rect.width));
    height = Math.max(1, Math.floor(rect.height));
    cx = width / 2;
    cy = height / 2;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  function drawGuide(timeSec) {
    const radius = Math.min(width, height) * 0.4;

    ctx.save();
    ctx.translate(cx, cy);

    // Subtle concentric rings
    ctx.strokeStyle = "rgba(167, 139, 250, 0.14)";
    ctx.lineWidth = 1;
    for (let r = radius * 0.25; r <= radius; r += radius * 0.25) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Symmetry slice axes
    const step = (Math.PI * 2) / state.symmetrySlices;
    ctx.strokeStyle = "rgba(103, 232, 249, 0.18)";
    ctx.setLineDash([6, 8]);
    for (let i = 0; i < state.symmetrySlices; i++) {
      const a = i * step + timeSec * 0.03;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Center pivot dot
    ctx.fillStyle = "#c4b5fd";
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function update(dt) {
    state.time += dt;
  }

  function render() {
    ctx.fillStyle = "#070912";
    ctx.fillRect(0, 0, width, height);
    drawGuide(state.time);
  }

  function gameLoop(nowMs) {
    if (!state.lastFrameTime) state.lastFrameTime = nowMs;
    const dt = Math.min(Math.max((nowMs - state.lastFrameTime) * 0.001, 0), 0.05);
    state.lastFrameTime = nowMs;

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
})();
