(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const timerEl = document.getElementById("timer");
  const timerWrap = document.querySelector(".timer");
  const countEl = document.getElementById("cogCount");
  const statusEl = document.getElementById("statusText");
  const statusLight = document.getElementById("statusIndicator");
  const toast = document.getElementById("toast");
  const W = canvas.width;
  const H = canvas.height;
  const gravity = 0.48;
  const levelCount = 10;
  const levels = Array.from({ length: levelCount }, (_, index) => {
    const width = 1600 + index * 72;
    const platformCount = 9 + Math.floor(index / 2);
    const spacing = (width - 300) / platformCount;
    const floatingPlatforms = [];
    for (let i = 0; i < platformCount; i++) {
      const step = (i + index) % 3;
      floatingPlatforms.push({
        x: 112 + i * spacing,
        y: i === 0 ? 392 : 392 - step * 24,
        w: 132 + ((i + index) % 2) * 18,
        h: 17
      });
    }
    const cogPlatforms = [floatingPlatforms[1], floatingPlatforms[Math.floor(platformCount / 2)], floatingPlatforms[platformCount - 2]];
    const hazardCount = 2 + Math.floor(index / 2);
    const hazards = Array.from({ length: hazardCount }, (_, i) => {
      const x = 340 + (i + 1) * (width - 680) / (hazardCount + 1);
      return {
        x,
        y: 459,
        min: x - 55,
        max: x + 55,
        vx: (i % 2 ? -1 : 1) * (1.05 + index * 0.1)
      };
    });
    return {
      width,
      time: Math.max(62, 100 - index * 4),
      platforms: [{ x: 0, y: 478, w: width, h: 62 }, ...floatingPlatforms],
      cogs: cogPlatforms.map((platform) => ({ x: platform.x + platform.w / 2, y: platform.y - 37 })),
      hazards
    };
  });
  const keys = { left: false, right: false, jump: false };
  let levelIndex = 0;
  let player, levelWidth, platforms, cogs, hazards, cameraX, elapsed, lastTime, state, particles, toastTimeout, gateHintShown;

  function loadLevel(startPlaying) {
    const level = levels[levelIndex];
    levelWidth = level.width;
    platforms = level.platforms;
    player = { x: 55, y: 420, w: 27, h: 40, vx: 0, vy: 0, onGround: false, facing: 1, invulnerable: 0 };
    cogs = level.cogs.map((cog) => ({ ...cog, collected: false, phase: Math.random() * Math.PI * 2 }));
    hazards = level.hazards.map((hazard, i) => ({ ...hazard, x: hazard.x, phase: i * 2 }));
    cameraX = 0;
    elapsed = level.time;
    lastTime = 0;
    gateHintShown = false;
    state = startPlaying ? "playing" : "ready";
    particles = [];
    keys.left = keys.right = keys.jump = false;
    updateHud();
    statusEl.textContent = startPlaying ? `CHAMBER ${String(levelIndex + 1).padStart(2, "0")} IS IN MOTION` : "THE EXPERIMENT IS READY";
    statusLight.classList.remove("danger");
    timerWrap.classList.remove("urgent");
    toast.classList.remove("visible");
    draw();
  }

  function restartLevel() {
    loadLevel(false);
    start();
  }

  function restartCampaign() {
    levelIndex = 0;
    loadLevel(true);
  }

  function launchCampaign() {
    document.getElementById("frontPage").hidden = true;
    document.getElementById("gameLayout").hidden = false;
    document.getElementById("restartButton").hidden = false;
    loadLevel(true);
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove("visible"), 1600);
  }

  function updateHud() {
    const found = cogs.filter((cog) => cog.collected).length;
    countEl.textContent = `${String(found).padStart(2, "0")} / 03`;
    const levelText = `CHAMBER ${String(levelIndex + 1).padStart(2, "0")} / ${levelCount}`;
    document.getElementById("levelLabel").textContent = levelText;
    document.getElementById("chapterNumber").textContent = `NO. ${String(levelIndex + 1).padStart(2, "0")} / ${levelCount}`;
    cogs.forEach((cog, index) => {
      document.getElementById(`slot${index}`).classList.toggle("found", cog.collected);
    });
    const seconds = Math.max(0, Math.ceil(elapsed));
    timerEl.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    timerWrap.classList.toggle("urgent", elapsed < 16);
  }

  function start() {
    if (state === "ready") {
      state = "playing";
      statusEl.textContent = "THE MECHANISM IS IN MOTION";
    }
  }

  function endGame(won) {
    if (!won) {
      state = "lost";
      statusEl.textContent = "THE EXPERIMENT HAS GONE COLD";
      showToast("NIGHTFALL. PRESS R TO TRY AGAIN.");
      return;
    }
    burst(player.x + player.w / 2, player.y + player.h / 2, "#e1c276", 34);
    if (levelIndex === levelCount - 1) {
      state = "won";
      statusEl.textContent = "THE TOWER KEEPS ITS HOUR";
      showToast("THE ALEMBIC SINGS. YOU RESTORED THE HOUR.");
      return;
    }
    state = "level-won";
    statusEl.textContent = `CHAMBER ${String(levelIndex + 1).padStart(2, "0")} RESTORED`;
    showToast(`CHAMBER ${String(levelIndex + 1).padStart(2, "0")} COMPLETE — NEXT CHAMBER`);
    setTimeout(() => {
      if (state !== "level-won") return;
      levelIndex++;
      loadLevel(true);
    }, 1400);
  }

  function collideWithPlatforms() {
    player.onGround = false;
    for (const platform of platforms) {
      const overlapX = player.x + player.w > platform.x && player.x < platform.x + platform.w;
      if (!overlapX) continue;
      if (player.vy >= 0 && player.y + player.h <= platform.y + player.vy + 1 &&
          player.y + player.h + player.vy >= platform.y) {
        player.y = platform.y - player.h;
        player.vy = 0;
        player.onGround = true;
      } else if (player.vy < 0 && player.y >= platform.y + platform.h + player.vy &&
          player.y < platform.y + platform.h) {
        player.y = platform.y + platform.h;
        player.vy = 0;
      }
    }
  }

  function burst(x, y, color, amount) {
    for (let i = 0; i < amount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * 3.2;
      particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.45 + Math.random() * 0.55, color, size: 1 + Math.random() * 3 });
    }
  }

  function update(dt) {
    if (state !== "playing") return;
    elapsed -= dt;
    if (elapsed <= 0) {
      elapsed = 0;
      updateHud();
      endGame(false);
      return;
    }

    const speed = 3.35;
    player.vx = (keys.right ? speed : 0) - (keys.left ? speed : 0);
    if (player.vx) player.facing = Math.sign(player.vx);
    if (keys.jump && player.onGround) {
      player.vy = -10.8;
      player.onGround = false;
    }
    player.vy = Math.min(player.vy + gravity, 11);
    player.x = Math.max(0, Math.min(levelWidth - player.w, player.x + player.vx));
    player.y += player.vy;
    collideWithPlatforms();
    if (player.y > H + 80) {
      player.x = Math.max(40, player.x - 100);
      player.y = 420;
      player.vy = 0;
    }
    if (player.invulnerable > 0) player.invulnerable -= dt;

    for (const hazard of hazards) {
      hazard.x += hazard.vx;
      if (hazard.x < hazard.min || hazard.x > hazard.max) hazard.vx *= -1;
      const dx = player.x + player.w / 2 - hazard.x;
      const dy = player.y + player.h / 2 - (hazard.y + Math.sin(elapsed * 4 + hazard.phase) * 2);
      if (player.invulnerable <= 0 && Math.hypot(dx, dy) < 31) {
        player.invulnerable = 1.15;
        player.vy = -7;
        player.vx = dx < 0 ? -4 : 4;
        elapsed = Math.max(0, elapsed - 5);
        statusLight.classList.add("danger");
        setTimeout(() => { if (state === "playing") statusLight.classList.remove("danger"); }, 700);
        burst(hazard.x - cameraX, hazard.y, "#ee926d", 12);
        showToast("EMBER STRIKE — FIVE SECONDS LOST");
      }
    }

    for (const cog of cogs) {
      if (!cog.collected && Math.hypot(player.x + player.w / 2 - cog.x, player.y + player.h / 2 - cog.y) < 31) {
        cog.collected = true;
        burst(cog.x - cameraX, cog.y, "#e4c371", 18);
        updateHud();
        showToast("BRASS COG RECOVERED");
      }
    }

    const foundAll = cogs.every((cog) => cog.collected);
    if (player.x <= levelWidth - 110) gateHintShown = false;
    if (player.x > levelWidth - 110 && player.y + player.h > 420) {
      if (foundAll) endGame(true);
      else if (!gateHintShown) {
        gateHintShown = true;
        showToast("THE ALEMBIC NEEDS ALL THREE COGS");
      }
    }

    cameraX = Math.max(0, Math.min(levelWidth - W, player.x - W * 0.38));
    particles = particles.filter((particle) => particle.life > 0);
    for (const particle of particles) {
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += 0.025;
      particle.life -= dt;
    }
    updateHud();
  }

  function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, "#1a2924");
    gradient.addColorStop(.63, "#27352d");
    gradient.addColorStop(1, "#171e1a");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(-cameraX * .16, 0);
    for (let i = 0; i < 7; i++) {
      const x = 70 + i * 250;
      ctx.fillStyle = i % 2 ? "#1a2823" : "#1d2b25";
      ctx.fillRect(x, 68, 84, 390);
      ctx.fillStyle = "#324137";
      ctx.fillRect(x + 5, 68, 3, 390);
      ctx.fillStyle = "#17221d";
      ctx.fillRect(x + 12, 88, 59, 346);
      ctx.strokeStyle = "#455446";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 12, 88);
      ctx.lineTo(x + 41, 65);
      ctx.lineTo(x + 71, 88);
      ctx.stroke();
      ctx.fillStyle = "#9c8250";
      ctx.fillRect(x + 41, 102, 2, 19);
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = .22;
    for (let i = 0; i < 28; i++) {
      const x = ((i * 193 - cameraX * .33) % (W + 60) + W + 60) % (W + 60);
      const y = 52 + ((i * 71) % 335);
      ctx.fillStyle = i % 3 ? "#d9c782" : "#b5d3a2";
      ctx.beginPath();
      ctx.arc(x, y, i % 4 === 0 ? 2 : 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const vignette = ctx.createRadialGradient(W / 2, H * .48, 120, W / 2, H * .48, 610);
    vignette.addColorStop(.5, "transparent");
    vignette.addColorStop(1, "#080d0bd9");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
  }

  function drawPlatform(platform) {
    const x = platform.x - cameraX;
    if (x + platform.w < -10 || x > W + 10) return;
    ctx.fillStyle = "#27342b";
    ctx.fillRect(x, platform.y, platform.w, platform.h);
    ctx.fillStyle = "#71815e";
    ctx.fillRect(x, platform.y, platform.w, 3);
    ctx.fillStyle = "#17201b";
    ctx.fillRect(x, platform.y + platform.h - 4, platform.w, 4);
    ctx.strokeStyle = "#3e4d3e";
    ctx.lineWidth = 1;
    for (let i = 12; i < platform.w; i += 29) {
      ctx.beginPath();
      ctx.moveTo(x + i, platform.y + 7);
      ctx.lineTo(x + i - 4, platform.y + platform.h - 7);
      ctx.stroke();
    }
    if (platform.y > 450) {
      ctx.fillStyle = "#906f45";
      for (let i = 18; i < platform.w; i += 52) {
        ctx.fillRect(x + i, platform.y + 16, 8, 3);
        ctx.fillStyle = "#4c5940";
        ctx.fillRect(x + i + 12, platform.y + 32, 14, 2);
        ctx.fillStyle = "#906f45";
      }
    }
  }

  function drawCog(cog, time) {
    if (cog.collected) return;
    const x = cog.x - cameraX;
    const y = cog.y + Math.sin(time * .003 + cog.phase) * 5;
    if (x < -40 || x > W + 40) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * .0013);
    ctx.shadowColor = "#e0b963";
    ctx.shadowBlur = 17;
    ctx.fillStyle = "#dcbd72";
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const r = i % 2 === 0 ? 15 : 11;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#354035";
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHazard(hazard, time) {
    const x = hazard.x - cameraX;
    if (x < -40 || x > W + 40) return;
    const y = hazard.y + Math.sin(time * .004 + hazard.phase) * 3;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = "#ef815b";
    ctx.shadowBlur = 18;
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 19);
    glow.addColorStop(0, "#ffe4a0");
    glow.addColorStop(.28, "#ed9263");
    glow.addColorStop(1, "#a94233");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffca81";
    ctx.beginPath();
    ctx.arc(-3, -4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer(time) {
    const x = player.x - cameraX;
    const y = player.y;
    if (player.invulnerable > 0 && Math.floor(time / 80) % 2 === 0) return;
    ctx.save();
    ctx.translate(x + player.w / 2, y + player.h / 2);
    ctx.scale(player.facing, 1);
    const bob = player.onGround && player.vx ? Math.sin(time * .018) * 1.5 : 0;
    ctx.translate(0, bob);
    ctx.fillStyle = "#111714";
    ctx.beginPath();
    ctx.ellipse(0, 19, 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#536957";
    roundedRect(-10, -5, 20, 22, 5);
    ctx.fill();
    ctx.fillStyle = "#b8a879";
    roundedRect(-7, -13, 15, 13, 5);
    ctx.fill();
    ctx.fillStyle = "#27352d";
    ctx.beginPath();
    ctx.arc(0, -11, 8, Math.PI, Math.PI * 2);
    ctx.lineTo(9, -8);
    ctx.lineTo(-8, -8);
    ctx.fill();
    ctx.fillStyle = "#e0bd72";
    ctx.fillRect(3, -11, 2, 2);
    ctx.strokeStyle = "#d4bd84";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-5, 15); ctx.lineTo(-6, 20);
    ctx.moveTo(5, 15); ctx.lineTo(6, 20);
    ctx.stroke();
    ctx.strokeStyle = "#a9bd8f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, 0); ctx.lineTo(-13, 7);
    ctx.stroke();
    ctx.restore();
  }

  function drawAlembic(time) {
    const x = levelWidth - 85 - cameraX;
    if (x < -90 || x > W + 90) return;
    const pulse = .5 + Math.sin(time * .004) * .12;
    ctx.save();
    ctx.translate(x, 426);
    ctx.shadowColor = "#98c993";
    ctx.shadowBlur = 15 + pulse * 10;
    ctx.fillStyle = "#718866";
    ctx.beginPath();
    ctx.moveTo(-21, -28); ctx.lineTo(-14, -28); ctx.lineTo(-12, -9);
    ctx.quadraticCurveTo(-31, 14, -16, 32); ctx.quadraticCurveTo(0, 41, 16, 32);
    ctx.quadraticCurveTo(31, 14, 12, -9); ctx.lineTo(14, -28); ctx.lineTo(21, -28);
    ctx.lineTo(21, -32); ctx.lineTo(-21, -32); ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = `rgba(174, 215, 136, ${pulse})`;
    ctx.beginPath();
    ctx.ellipse(0, 22, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c9b276";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -36); ctx.lineTo(0, -53); ctx.lineTo(15, -53);
    ctx.stroke();
    ctx.fillStyle = "#d2be86";
    ctx.fillRect(-6, -37, 12, 4);
    ctx.restore();
  }

  function drawOverlay() {
    if (state === "playing") return;
    ctx.fillStyle = "rgba(10, 15, 12, .43)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#d8c178";
    ctx.font = "500 12px 'DM Mono', monospace";
    ctx.letterSpacing = "3px";
    const heading = state === "won" ? "THE HOUR IS RESTORED"
      : state === "lost" ? "NIGHTFALL"
        : state === "level-won" ? "CHAMBER RESTORED"
          : "THE TOWER IS STILL";
    ctx.fillText(heading, W / 2, H / 2 - 30);
    ctx.fillStyle = "#e6e2d4";
    ctx.font = "500 31px 'Playfair Display', Georgia, serif";
    ctx.letterSpacing = "0px";
    const sub = state === "won" ? "A fine piece of work, alchemist."
      : state === "lost" ? "Every experiment deserves another try."
        : state === "level-won" ? `Chamber ${String(levelIndex + 1).padStart(2, "0")} of ${levelCount} complete.`
          : "Set the mechanism in motion.";
    ctx.fillText(sub, W / 2, H / 2 + 11);
    ctx.fillStyle = "#adb6a4";
    ctx.font = "10px 'DM Mono', monospace";
    ctx.letterSpacing = "1px";
    ctx.fillText(state === "ready" ? "PRESS SPACE OR MOVE TO BEGIN" : state === "level-won" ? "PREPARING THE NEXT CHAMBER" : "PRESS R TO TRY AGAIN", W / 2, H / 2 + 47);
    ctx.letterSpacing = "0px";
  }

  function draw(time = 0) {
    drawBackground();
    for (const platform of platforms) drawPlatform(platform);
    drawAlembic(time);
    for (const cog of cogs) drawCog(cog, time);
    for (const hazard of hazards) drawHazard(hazard, time);
    drawPlayer(time);
    for (const particle of particles) {
      ctx.globalAlpha = Math.max(0, particle.life);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
    drawOverlay();
  }

  function frame(time) {
    if (!lastTime) lastTime = time;
    const dt = Math.min((time - lastTime) / 1000, .035);
    lastTime = time;
    update(dt);
    draw(time);
    requestAnimationFrame(frame);
  }

  function setKey(key, pressed) {
    if (key === "left" || key === "right" || key === "jump") {
      keys[key] = pressed;
      if (pressed) start();
    }
  }

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", " "].includes(key)) event.preventDefault();
    if (key === "a" || key === "arrowleft") setKey("left", true);
    if (key === "d" || key === "arrowright") setKey("right", true);
    if (key === " " || key === "w" || key === "arrowup") setKey("jump", true);
    if (key === "r" && document.getElementById("gameLayout").hidden === false) restartLevel();
  });
  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key === "a" || key === "arrowleft") setKey("left", false);
    if (key === "d" || key === "arrowright") setKey("right", false);
    if (key === " " || key === "w" || key === "arrowup") setKey("jump", false);
  });
  window.addEventListener("blur", () => { keys.left = keys.right = keys.jump = false; });
  document.getElementById("playButton").addEventListener("click", launchCampaign);
  document.getElementById("restartButton").addEventListener("click", restartCampaign);

  document.querySelectorAll(".touch-controls button").forEach((button) => {
    const control = button.dataset.key;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      setKey(control, true);
    });
    const release = () => setKey(control, false);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  });

  loadLevel(false);
  requestAnimationFrame(frame);
})();
