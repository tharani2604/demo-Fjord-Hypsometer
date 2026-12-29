(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  if (!canvas) {
    console.error('Canvas element #gameCanvas not found.');
    return;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('Could not acquire 2D rendering context.');
    return;
  }

  let width = 0;
  let height = 0;
  let dpr = 1;
  let time = 0;
  let lastTimestamp = 0;

  // --- Phase 03: Game & HUD State ---
  const state = {
    running: false,
    paused: false,
    muted: false,
    level: 1,
    elevation: 0,
    elevationTarget: 500,
    temperature: -18.4,
    phase: 'INIT',
    tubeReadiness: 0,
    alignment: 0,
    elapsed: 0,
    status: 'READY',
  };

  // HUD DOM elements
  const hud = {
    level: document.getElementById('hudLevel'),
    elevationText: document.getElementById('hudElevationText'),
    elevationBar: document.getElementById('hudElevationBar'),
    temp: document.getElementById('hudTemp'),
    phase: document.getElementById('hudPhase'),
    tubeText: document.getElementById('hudTubeText'),
    tubeBar: document.getElementById('hudTubeBar'),
    alignText: document.getElementById('hudAlignText'),
    alignBar: document.getElementById('hudAlignBar'),
    timer: document.getElementById('hudTimer'),
    status: document.getElementById('hudStatus'),
    btnStart: document.getElementById('btnStart'),
    btnPause: document.getElementById('btnPause'),
    btnRestart: document.getElementById('btnRestart'),
    btnMute: document.getElementById('btnMute'),
  };

  // Optional subtle Web Audio feedback (respects Mute)
  let audioCtx = null;
  function playTone(freq, duration = 0.08, gainVal = 0.05) {
    if (state.muted) return;
    try {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCls) return;
      if (!audioCtx) audioCtx = new AudioContextCls();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(total / 60)).padStart(2, '0');
    const secs = String(total % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function updateHUD() {
    if (!hud.level) return;

    const elevPct = Math.min(100, (state.elevation / state.elevationTarget) * 100);
    hud.level.textContent = String(state.level);
    hud.elevationText.textContent = `${Math.round(state.elevation)} / ${state.elevationTarget} m`;
    hud.elevationBar.style.width = `${elevPct.toFixed(1)}%`;

    hud.temp.textContent = `${state.temperature.toFixed(1)}°C`;
    hud.phase.textContent = state.phase;

    const tubePct = Math.min(100, Math.max(0, state.tubeReadiness));
    hud.tubeText.textContent = `${Math.round(tubePct)}%`;
    hud.tubeBar.style.width = `${tubePct.toFixed(1)}%`;

    const alignPct = Math.min(100, Math.max(0, state.alignment));
    hud.alignText.textContent = `${Math.round(alignPct)}%`;
    hud.alignBar.style.width = `${alignPct.toFixed(1)}%`;

    hud.timer.textContent = formatTime(state.elapsed);
    hud.status.textContent = state.status;
    hud.status.classList.toggle('is-paused', state.paused);
    hud.status.classList.toggle('is-complete', state.status === 'READY TO LAUNCH');

    hud.btnStart.disabled = state.running && !state.paused;
    hud.btnStart.textContent = state.paused ? 'Resume' : 'Start';
    hud.btnPause.disabled = !state.running || state.paused;
    hud.btnMute.setAttribute('aria-pressed', String(state.muted));
    hud.btnMute.textContent = state.muted ? 'Unmute' : 'Mute';
  }

  function startGame() {
    if (!state.running) {
      state.running = true;
      state.paused = false;
      state.phase = 'ACTIVE';
      state.status = 'RUNNING';
      playTone(520, 0.1, 0.06);
    } else if (state.paused) {
      state.paused = false;
      state.status = 'RUNNING';
      playTone(480, 0.08, 0.05);
    }
    updateHUD();
  }

  function pauseGame() {
    if (!state.running || state.paused) return;
    state.paused = true;
    state.status = 'PAUSED';
    playTone(300, 0.09, 0.05);
    updateHUD();
  }

  function restartGame() {
    state.running = false;
    state.paused = false;
    state.level = 1;
    state.elevation = 0;
    state.temperature = -18.4;
    state.phase = 'INIT';
    state.tubeReadiness = 0;
    state.alignment = 0;
    state.elapsed = 0;
    state.status = 'READY';
    player.x = 0.22;
    player.y = 0.62;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.walkPhase = 0;
    player.moving = false;
    player.interactFlash = 0;
    lastInteractMsg = '';
    lastInteractTimer = 0;
    playTone(400, 0.09, 0.05);
    updateHUD();
  }

  function toggleMute() {
    state.muted = !state.muted;
    if (!state.muted) playTone(620, 0.07, 0.04);
    updateHUD();
  }

  function bindControls() {
    hud.btnStart?.addEventListener('click', startGame);
    hud.btnPause?.addEventListener('click', pauseGame);
    hud.btnRestart?.addEventListener('click', restartGame);
    hud.btnMute?.addEventListener('click', toggleMute);
  }

  function updateSimulation(dt) {
    if (!state.running || state.paused) return;

    state.elapsed += dt;
    state.elevation = Math.min(state.elevationTarget, state.elevation + dt * 22);
    state.tubeReadiness = Math.min(100, state.tubeReadiness + dt * 12);
    state.alignment = Math.min(100, state.alignment + dt * 9.5);
    state.temperature = -18.4 - (state.elevation / state.elevationTarget) * 4.2 + Math.sin(time * 1.4) * 0.25;

    if (state.tubeReadiness >= 100 && state.alignment >= 100) {
      state.phase = 'CALIBRATED';
      state.status = 'READY TO LAUNCH';
    } else if (state.elevation >= state.elevationTarget * 0.5) {
      state.phase = 'ASCENT';
    } else {
      state.phase = 'ACTIVE';
    }

    updateHUD();
  }

  // --- Phase 04: Player Physics, Input, Collisions & Interaction ---
  const keys = Object.create(null);
  const player = {
    x: 0.22, // normalized x
    y: 0.62, // normalized y
    vx: 0,
    vy: 0,
    radius: 14,
    facing: 1, // 1 = right, -1 = left
    walkPhase: 0,
    moving: false,
    interactFlash: 0,
  };

  let lastInteractMsg = '';
  let lastInteractTimer = 0;

  function getSolidObstacles() {
    // World-space solid circles for collision blocking
    const shelfY = height * 0.84;
    const baseX = width * 0.13;
    const baseY = shelfY - 12;
    return [
      { x: baseX, y: baseY - 6, r: 28, name: 'Research Tent' },
      { x: baseX - 40, y: baseY - 6, r: 12, name: 'Supply Crate' },
      { x: baseX + 46, y: baseY, r: 10, name: 'Comm Mast' },
    ];
  }

  function getNearbyInteractable() {
    const px = player.x * width;
    const py = player.y * height;
    const maxDist = 72;

    // Check markers
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      const mx = m.x * width;
      const my = m.y * height;
      const dist = Math.hypot(px - mx, py - my);
      if (dist <= maxDist) {
        return { kind: 'marker', index: i, x: mx, y: my, label: `Marker ${m.label}` };
      }
    }

    // Check research station antenna mast
    const mastX = width * 0.13 + 46;
    const mastY = height * 0.84 - 12;
    if (Math.hypot(px - mastX, py - mastY) <= maxDist + 16) {
      return { kind: 'station', x: mastX, y: mastY, label: 'Comm Beacon' };
    }

    return null;
  }

  function triggerInteract() {
    if (state.paused) return;
    const target = getNearbyInteractable();
    if (!target) {
      lastInteractMsg = 'No target nearby';
      lastInteractTimer = 1.1;
      return;
    }

    player.interactFlash = 0.45;
    if (target.kind === 'marker') {
      state.alignment = Math.min(100, state.alignment + 18);
      state.tubeReadiness = Math.min(100, state.tubeReadiness + 12);
      state.elevation = Math.min(state.elevationTarget, state.elevation + 35);
      lastInteractMsg = `Synced ${target.label}`;
      playTone(720, 0.12, 0.06);
    } else {
      state.tubeReadiness = Math.min(100, state.tubeReadiness + 15);
      lastInteractMsg = `Pinged ${target.label}`;
      playTone(600, 0.1, 0.06);
    }
    lastInteractTimer = 1.8;
    updateHUD();
  }

  function updatePlayer(dt) {
    if (player.interactFlash > 0) player.interactFlash = Math.max(0, player.interactFlash - dt);
    if (lastInteractTimer > 0) lastInteractTimer = Math.max(0, lastInteractTimer - dt);

    let ix = 0;
    let iy = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
    if (keys['KeyW'] || keys['ArrowUp']) iy -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) iy += 1;

    if (ix !== 0 && iy !== 0) {
      const inv = 1 / Math.SQRT2;
      ix *= inv;
      iy *= inv;
    }

    const speed = 190; // px/s
    const accel = 12;
    const targetVx = ix * speed;
    const targetVy = iy * speed;
    player.vx += (targetVx - player.vx) * Math.min(1, accel * dt);
    player.vy += (targetVy - player.vy) * Math.min(1, accel * dt);

    const speedMag = Math.hypot(player.vx, player.vy);
    player.moving = speedMag > 8;
    if (Math.abs(player.vx) > 6) player.facing = player.vx > 0 ? 1 : -1;
    if (player.moving) {
      player.walkPhase += dt * (speedMag * 0.065);
    } else {
      player.walkPhase = 0;
    }

    // Proposed world position
    let nx = player.x * width + player.vx * dt;
    let ny = player.y * height + player.vy * dt;

    // Clamp to navigable fjord area (blocked by framing cliffs & horizon)
    const minX = width * 0.16 + player.radius;
    const maxX = width * 0.84 - player.radius;
    const minY = height * 0.49;
    const maxY = height * 0.89;
    nx = Math.max(minX, Math.min(maxX, nx));
    ny = Math.max(minY, Math.min(maxY, ny));

    // Resolve collisions against solid objects
    const solids = getSolidObstacles();
    for (const s of solids) {
      const dx = nx - s.x;
      const dy = ny - s.y;
      const dist = Math.hypot(dx, dy);
      const minDist = player.radius + s.r;
      if (dist < minDist && dist > 0.0001) {
        const push = (minDist - dist) / dist;
        nx += dx * push;
        ny += dy * push;
      }
    }

    player.x = nx / Math.max(width, 1);
    player.y = ny / Math.max(height, 1);
  }

  function bindInput() {
    window.addEventListener('keydown', (e) => {
      keys[e.code] = true;
      if (e.code === 'KeyE') {
        triggerInteract();
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
    });
    window.addEventListener('blur', () => {
      for (const k of Object.keys(keys)) keys[k] = false;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) triggerInteract();
    });
  }

  // Snowflakes pool
  const SNOW_COUNT = 120;
  const snowflakes = [];

  // Fog bands
  const fogBands = [
    { yFrac: 0.44, heightFrac: 0.14, speed: 12, alpha: 0.16, offset: 0 },
    { yFrac: 0.56, heightFrac: 0.18, speed: -8, alpha: 0.12, offset: 240 },
    { yFrac: 0.72, heightFrac: 0.16, speed: 6, alpha: 0.09, offset: 510 },
  ];

  // Glacier floes defined in normalized coordinates so everything stays responsive
  const glacierFloes = [
    { x: 0.22, y: 0.62, rx: 0.085, ry: 0.032, bobOffset: 0.0, rot: -0.04, thickness: 16 },
    { x: 0.46, y: 0.58, rx: 0.075, ry: 0.028, bobOffset: 1.7, rot: 0.05, thickness: 14 },
    { x: 0.74, y: 0.63, rx: 0.095, ry: 0.034, bobOffset: 3.1, rot: -0.03, thickness: 18 },
    { x: 0.34, y: 0.76, rx: 0.115, ry: 0.040, bobOffset: 0.9, rot: 0.02, thickness: 22 },
    { x: 0.64, y: 0.79, rx: 0.105, ry: 0.038, bobOffset: 2.5, rot: -0.02, thickness: 20 },
  ];

  // Waypoint markers (high-visibility cyan beacons)
  const markers = [
    { x: 0.46, y: 0.555, label: 'M1' },
    { x: 0.74, y: 0.605, label: 'M2' },
    { x: 0.64, y: 0.76, label: 'M3' },
  ];

  // Hazards (high-visibility red/amber jagged ice fissures / floating danger buoys)
  const hazards = [
    { x: 0.36, y: 0.65, radius: 18, type: 'mine' },
    { x: 0.58, y: 0.69, radius: 22, type: 'crack' },
    { x: 0.84, y: 0.74, radius: 18, type: 'mine' },
  ];

  function initSnow() {
    snowflakes.length = 0;
    for (let i = 0; i < SNOW_COUNT; i++) {
      const layer = Math.random(); // 0 = far, 1 = near
      snowflakes.push({
        x: Math.random() * Math.max(width, 1),
        y: Math.random() * Math.max(height, 1),
        r: 0.8 + layer * 2.4,
        speedY: 18 + layer * 52,
        speedX: 8 + layer * 20,
        swayAmp: 8 + layer * 18,
        swayFreq: 0.6 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + layer * 0.55,
      });
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    initSnow();
  }

  // --- Layer 1: Sky & Aurora / Cyan Atmospheric Lighting ---
  function drawSky() {
    const horizonY = height * 0.46;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, '#040b18');
    skyGrad.addColorStop(0.45, '#0a1f36');
    skyGrad.addColorStop(0.78, '#0f3854');
    skyGrad.addColorStop(1, '#1d6f8a');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY + 2);

    // Subtle stars in the upper sky
    ctx.save();
    for (let i = 0; i < 48; i++) {
      const sx = ((i * 197.3) % 1) * width;
      const sy = ((i * 83.7) % 1) * horizonY * 0.65;
      const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.6 + i * 2.1));
      ctx.fillStyle = `rgba(210, 245, 255, ${twinkle.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3 === 0 ? 1.5 : 0.9), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Soft aurora ribbons
    ctx.save();
    const auroraGrad = ctx.createLinearGradient(0, height * 0.06, width, height * 0.34);
    auroraGrad.addColorStop(0, 'rgba(34, 211, 238, 0.0)');
    auroraGrad.addColorStop(0.3, 'rgba(34, 211, 238, 0.16)');
    auroraGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.22)');
    auroraGrad.addColorStop(0.8, 'rgba(45, 212, 191, 0.12)');
    auroraGrad.addColorStop(1, 'rgba(34, 211, 238, 0.0)');

    ctx.fillStyle = auroraGrad;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.22);
    for (let x = 0; x <= width; x += Math.max(24, width / 28)) {
      const wave =
        Math.sin(x * 0.0045 + time * 0.35) * 18 +
        Math.cos(x * 0.009 - time * 0.22) * 10;
      ctx.lineTo(x, height * 0.18 + wave);
    }
    ctx.lineTo(width, height * 0.36);
    ctx.lineTo(0, height * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Cyan horizon glow
    const glow = ctx.createRadialGradient(
      width * 0.5,
      horizonY,
      width * 0.02,
      width * 0.5,
      horizonY,
      width * 0.48
    );
    glow.addColorStop(0, 'rgba(103, 232, 249, 0.34)');
    glow.addColorStop(0.5, 'rgba(34, 211, 238, 0.12)');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, horizonY + height * 0.1);
  }

  // --- Layer 2: Distant Fjord Mountains ---
  function drawDistantPeaks() {
    const baseY = height * 0.48;

    // Far pale ridge
    ctx.fillStyle = '#183a54';
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    ctx.lineTo(width * 0.10, height * 0.31);
    ctx.lineTo(width * 0.22, height * 0.39);
    ctx.lineTo(width * 0.34, height * 0.28);
    ctx.lineTo(width * 0.46, height * 0.38);
    ctx.lineTo(width * 0.58, height * 0.32);
    ctx.lineTo(width * 0.72, height * 0.40);
    ctx.lineTo(width * 0.85, height * 0.27);
    ctx.lineTo(width, height * 0.37);
    ctx.lineTo(width, baseY);
    ctx.closePath();
    ctx.fill();

    // Snow highlight faces
    const snowGrad = ctx.createLinearGradient(0, height * 0.26, 0, baseY);
    snowGrad.addColorStop(0, 'rgba(165, 243, 252, 0.42)');
    snowGrad.addColorStop(1, 'rgba(30, 64, 92, 0.0)');
    ctx.fillStyle = snowGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.34, height * 0.28);
    ctx.lineTo(width * 0.41, height * 0.35);
    ctx.lineTo(width * 0.33, height * 0.39);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(width * 0.85, height * 0.27);
    ctx.lineTo(width * 0.92, height * 0.34);
    ctx.lineTo(width * 0.81, height * 0.39);
    ctx.closePath();
    ctx.fill();
  }

  // --- Layer 3: Fjord Water ---
  function drawWater() {
    const horizonY = height * 0.46;
    const waterGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    waterGrad.addColorStop(0, '#0e4f68');
    waterGrad.addColorStop(0.25, '#0a334a');
    waterGrad.addColorStop(0.65, '#061d2f');
    waterGrad.addColorStop(1, '#04121f');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    // Subtle cyan shimmer ripples along the water
    ctx.save();
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const ry = horizonY + 12 + t * t * (height - horizonY - 24);
      const rw = (36 + t * 140) * (0.7 + 0.3 * Math.sin(time * 0.9 + i));
      const rx = width * (0.15 + ((i * 37) % 70) / 100) + Math.sin(time * 0.6 + i * 1.4) * 14;
      ctx.fillStyle = `rgba(103, 232, 249, ${(0.04 + (1 - t) * 0.09).toFixed(3)})`;
      ctx.fillRect(rx - rw / 2, ry, rw, 1.5 + t * 1.5);
    }
    ctx.restore();
  }

  // --- Layer 4: Framing Cliffs (Left & Right) ---
  function drawCliffs() {
    // Left cliff
    const leftGrad = ctx.createLinearGradient(0, height * 0.14, width * 0.24, height * 0.85);
    leftGrad.addColorStop(0, '#1e3a52');
    leftGrad.addColorStop(0.45, '#0f2336');
    leftGrad.addColorStop(1, '#071320');
    ctx.fillStyle = leftGrad;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.14);
    ctx.lineTo(width * 0.11, height * 0.20);
    ctx.lineTo(width * 0.17, height * 0.34);
    ctx.lineTo(width * 0.14, height * 0.48);
    ctx.lineTo(width * 0.20, height * 0.66);
    ctx.lineTo(width * 0.12, height * 0.88);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Left cliff snow/cyan rim
    ctx.fillStyle = 'rgba(165, 243, 252, 0.32)';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.14);
    ctx.lineTo(width * 0.11, height * 0.20);
    ctx.lineTo(width * 0.17, height * 0.34);
    ctx.lineTo(width * 0.13, height * 0.35);
    ctx.lineTo(width * 0.08, height * 0.23);
    ctx.lineTo(0, height * 0.18);
    ctx.closePath();
    ctx.fill();

    // Right cliff
    const rightGrad = ctx.createLinearGradient(width, height * 0.12, width * 0.76, height * 0.86);
    rightGrad.addColorStop(0, '#1d3c56');
    rightGrad.addColorStop(0.45, '#0e2234');
    rightGrad.addColorStop(1, '#071320');
    ctx.fillStyle = rightGrad;
    ctx.beginPath();
    ctx.moveTo(width, height * 0.12);
    ctx.lineTo(width * 0.88, height * 0.19);
    ctx.lineTo(width * 0.81, height * 0.33);
    ctx.lineTo(width * 0.85, height * 0.49);
    ctx.lineTo(width * 0.79, height * 0.68);
    ctx.lineTo(width * 0.88, height * 0.90);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Right cliff snow/cyan rim
    ctx.fillStyle = 'rgba(165, 243, 252, 0.30)';
    ctx.beginPath();
    ctx.moveTo(width, height * 0.12);
    ctx.lineTo(width * 0.88, height * 0.19);
    ctx.lineTo(width * 0.81, height * 0.33);
    ctx.lineTo(width * 0.85, height * 0.34);
    ctx.lineTo(width * 0.90, height * 0.22);
    ctx.lineTo(width, height * 0.16);
    ctx.closePath();
    ctx.fill();
  }

  // --- Layer 5: Floating Glacier Floes ---
  function drawFloePolygon(cx, cy, rx, ry, rot, thickness) {
    const pts = [
      { x: -1.0, y: -0.15 },
      { x: -0.62, y: -0.82 },
      { x: 0.15, y: -1.0 },
      { x: 0.82, y: -0.58 },
      { x: 1.0, y: 0.08 },
      { x: 0.68, y: 0.78 },
      { x: -0.05, y: 1.0 },
      { x: -0.78, y: 0.62 },
    ];

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    // Submerged ice glow in water
    ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const x = p.x * rx * 1.12;
      const y = p.y * ry * 1.2 + thickness * 0.85;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();

    // Vertical ice cliff edge (thickness)
    const sideGrad = ctx.createLinearGradient(0, 0, 0, ry + thickness);
    sideGrad.addColorStop(0, '#38bdf8');
    sideGrad.addColorStop(0.5, '#0e7490');
    sideGrad.addColorStop(1, '#083344');
    ctx.fillStyle = sideGrad;
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const x = p.x * rx;
      const y = p.y * ry + thickness;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();

    // Top icy surface
    const topGrad = ctx.createLinearGradient(-rx, -ry, rx, ry);
    topGrad.addColorStop(0, '#e0f2fe');
    topGrad.addColorStop(0.55, '#bae6fd');
    topGrad.addColorStop(1, '#7dd3fc');
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const x = p.x * rx;
      const y = p.y * ry;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();

    // Crisp rim highlight
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  function drawGlacierFloes() {
    for (const floe of glacierFloes) {
      const bob = Math.sin(time * 1.15 + floe.bobOffset) * 3.5;
      drawFloePolygon(
        width * floe.x,
        height * floe.y + bob,
        width * floe.rx,
        height * floe.ry,
        floe.rot,
        floe.thickness
      );
    }
  }

  // --- Layer 6: Foreground Ice Shelf & Research Equipment ---
  function drawResearchStation() {
    const shelfY = height * 0.84;

    // Stable foreground ice shelf on the left-bottom
    const shelfGrad = ctx.createLinearGradient(0, shelfY - 30, 0, height);
    shelfGrad.addColorStop(0, '#e0f2fe');
    shelfGrad.addColorStop(0.28, '#93c5fd');
    shelfGrad.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = shelfGrad;
    ctx.beginPath();
    ctx.moveTo(0, shelfY - 10);
    ctx.lineTo(width * 0.14, shelfY - 22);
    ctx.lineTo(width * 0.28, shelfY - 8);
    ctx.lineTo(width * 0.34, shelfY + 18);
    ctx.lineTo(width * 0.26, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Equipment anchor position
    const baseX = width * 0.13;
    const baseY = shelfY - 12;

    // Cyan ambient light pool on snow around the beacon
    const pool = ctx.createRadialGradient(baseX + 46, baseY, 4, baseX + 46, baseY, 90);
    pool.addColorStop(0, 'rgba(34, 211, 238, 0.38)');
    pool.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(baseX + 46, baseY + 6, 90, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Research dome tent
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(baseX, baseY + 4, 34, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const tentGrad = ctx.createLinearGradient(baseX - 30, baseY - 34, baseX + 30, baseY);
    tentGrad.addColorStop(0, '#f8fafc');
    tentGrad.addColorStop(0.55, '#cbd5e1');
    tentGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = tentGrad;
    ctx.beginPath();
    ctx.arc(baseX, baseY, 28, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();

    // Tent accent stripe & glowing viewport
    ctx.fillStyle = '#f97316';
    ctx.fillRect(baseX - 24, baseY - 8, 48, 4);
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(baseX + 8, baseY - 14, 5, 0, Math.PI * 2);
    ctx.fill();

    // Supply crate next to tent
    ctx.fillStyle = '#334155';
    ctx.fillRect(baseX - 48, baseY - 12, 18, 12);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.strokeRect(baseX - 48, baseY - 12, 18, 12);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(baseX - 48, baseY - 8, 18, 2);

    // Comm antenna mast & blinking cyan beacon
    const mastX = baseX + 46;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(mastX, baseY + 2);
    ctx.lineTo(mastX, baseY - 58);
    ctx.stroke();

    // Crossbar
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mastX - 10, baseY - 40);
    ctx.lineTo(mastX + 10, baseY - 40);
    ctx.stroke();

    // Blinking top light
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
    const beaconGlow = ctx.createRadialGradient(
      mastX,
      baseY - 60,
      1,
      mastX,
      baseY - 60,
      14 + pulse * 12
    );
    beaconGlow.addColorStop(0, `rgba(103, 232, 249, ${(0.85 * pulse + 0.15).toFixed(3)})`);
    beaconGlow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = beaconGlow;
    ctx.beginPath();
    ctx.arc(mastX, baseY - 60, 14 + pulse * 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ecfeff';
    ctx.beginPath();
    ctx.arc(mastX, baseY - 60, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Layer 7: High-Visibility Markers & Hazards ---
  function drawMarkers() {
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      const bob = Math.sin(time * 2.4 + i * 1.5) * 4;
      const mx = width * m.x;
      const my = height * m.y + bob;

      // Glow ring
      const glow = ctx.createRadialGradient(mx, my, 2, mx, my, 24);
      glow.addColorStop(0, 'rgba(34, 211, 238, 0.55)');
      glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(mx, my, 24, 0, Math.PI * 2);
      ctx.fill();

      // Diamond marker
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx, my - 10);
      ctx.lineTo(mx + 8, my);
      ctx.lineTo(mx, my + 10);
      ctx.lineTo(mx - 8, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Label
      ctx.fillStyle = '#ecfeff';
      ctx.font = '700 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(m.label, mx, my - 14);
    }
  }

  function drawHazards() {
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      const hx = width * h.x;
      const hy = height * h.y + Math.sin(time * 1.8 + i) * 2.5;
      const pulse = 0.5 + 0.5 * Math.sin(time * 5 + i * 2);

      // Danger glow
      const glow = ctx.createRadialGradient(hx, hy, 2, hx, hy, h.radius + 14);
      glow.addColorStop(0, `rgba(244, 63, 94, ${(0.3 + pulse * 0.25).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy, h.radius + 14, 0, Math.PI * 2);
      ctx.fill();

      if (h.type === 'mine') {
        // Jagged ice hazard buoy
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hx, hy, h.radius * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Spikes
        for (let s = 0; s < 6; s++) {
          const ang = (s / 6) * Math.PI * 2 + time * 0.35;
          ctx.beginPath();
          ctx.moveTo(hx + Math.cos(ang) * h.radius * 0.55, hy + Math.sin(ang) * h.radius * 0.55);
          ctx.lineTo(hx + Math.cos(ang) * h.radius * 0.95, hy + Math.sin(ang) * h.radius * 0.95);
          ctx.stroke();
        }

        // Warning core
        ctx.fillStyle = pulse > 0.5 ? '#fb7185' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(hx, hy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Dark jagged crevasse / crack warning zone
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(hx - 20, hy + 4);
        ctx.lineTo(hx - 7, hy - 6);
        ctx.lineTo(hx + 3, hy + 7);
        ctx.lineTo(hx + 14, hy - 5);
        ctx.lineTo(hx + 22, hy + 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
        ctx.beginPath();
        ctx.ellipse(hx, hy, 24, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // --- Layer 8: High-Contrast Animated Player Character ---
  function drawPlayer() {
    const px = player.x * width;
    const py = player.y * height;
    const bob = player.moving
      ? Math.abs(Math.sin(player.walkPhase)) * -4.5
      : Math.sin(time * 2.4) * 1.4;
    const stride = player.moving ? Math.sin(player.walkPhase) * 4.5 : 0;

    // Ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.beginPath();
    ctx.ellipse(px, py + 4, 13, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Interact flash ring
    if (player.interactFlash > 0) {
      const f = player.interactFlash / 0.45;
      ctx.strokeStyle = `rgba(103, 232, 249, ${(f * 0.9).toFixed(3)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py - 14, 18 + (1 - f) * 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle rim light around player for readability
    const aura = ctx.createRadialGradient(px, py - 14 + bob, 4, px, py - 14 + bob, 32);
    aura.addColorStop(0, 'rgba(251, 146, 60, 0.38)');
    aura.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(px, py - 14 + bob, 32, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(px, py + bob);

    // Legs / boots with stride
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-6 + stride * 0.6, -6, 4.5, 9);
    ctx.fillRect(1.5 - stride * 0.6, -6, 4.5, 9);

    // Parka body (high-contrast arctic orange)
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#ffedd5';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-9, -24, 18, 19, 5);
    ctx.fill();
    ctx.stroke();

    // Helmet / hood
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(0, -29, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Visor oriented to facing direction
    ctx.fillStyle = '#38bdf8';
    const visorX = player.facing > 0 ? -1.5 : -7;
    ctx.beginPath();
    ctx.roundRect(visorX, -32, 8.5, 5, 2);
    ctx.fill();

    ctx.restore();

    // Nearby interact prompt
    const nearby = getNearbyInteractable();
    if (nearby && !state.paused) {
      const label = `[E / Click] ${nearby.label}`;
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(label).width;
      const bw = tw + 16;
      const bh = 22;
      const bx = px - bw / 2;
      const by = py - 58;

      ctx.fillStyle = 'rgba(6, 20, 36, 0.85)';
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ecfeff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px, by + bh / 2);
    } else if (lastInteractTimer > 0 && lastInteractMsg) {
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = `rgba(165, 243, 252, ${Math.min(1, lastInteractTimer).toFixed(3)})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(lastInteractMsg, px, py - 46);
    }
  }

  // --- Layer 9: Drifting Fog & Snowfall ---
  function drawFog(dt) {
    for (const band of fogBands) {
      band.offset = (band.offset + band.speed * dt) % width;
      const y = height * band.yFrac;
      const h = height * band.heightFrac;

      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, 'rgba(165, 243, 252, 0)');
      grad.addColorStop(0.5, `rgba(165, 243, 252, ${band.alpha})`);
      grad.addColorStop(1, 'rgba(165, 243, 252, 0)');

      ctx.fillStyle = grad;
      ctx.fillRect(0, y, width, h);
    }
  }

  function updateAndDrawSnow(dt) {
    ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
    for (const f of snowflakes) {
      f.y += f.speedY * dt;
      f.x += f.speedX * dt + Math.sin(time * f.swayFreq + f.phase) * f.swayAmp * dt;

      if (f.y > height + 8) {
        f.y = -8;
        f.x = Math.random() * width;
      }
      if (f.x > width + 8) {
        f.x = -8;
      } else if (f.x < -8) {
        f.x = width + 8;
      }

      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // --- Main Loop ---
  function frame(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    if (!state.paused) {
      time += dt;
      updateSimulation(dt);
      updatePlayer(dt);
    }

    drawSky();
    drawDistantPeaks();
    drawWater();
    drawCliffs();
    drawGlacierFloes();
    drawResearchStation();
    drawHazards();
    drawMarkers();
    drawPlayer();
    drawFog(state.paused ? 0 : dt);
    updateAndDrawSnow(state.paused ? 0 : dt);

    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  bindControls();
  bindInput();
  updateHUD();
  console.info('Phase 04: Player controls and interaction initialized.');
  requestAnimationFrame(frame);
})();
