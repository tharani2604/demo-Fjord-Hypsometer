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

  // --- Game States ---
  const GAME_STATES = {
    TITLE: 'TITLE',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    GAME_OVER: 'GAME_OVER',
    VICTORY: 'VICTORY',
  };

  const MAX_LEVEL = 3;

  const state = {
    mode: GAME_STATES.TITLE,
    muted: false,
    level: 1,
    elevation: 0,
    elevationTarget: 500,
    temperature: -18.4,
    phase: 'INIT',
    tubeReadiness: 0,
    alignment: 0,
    elapsed: 0,
    timeLimit: 90,
    score: 0,
    status: 'READY',
    failReason: '',
  };

  // --- Reusable Entities ---
  class Platform {
    constructor({ x, y, rx, ry, bobOffset = 0, rot = 0, thickness = 16 }) {
      this.x = x;
      this.y = y;
      this.rx = rx;
      this.ry = ry;
      this.bobOffset = bobOffset;
      this.rot = rot;
      this.thickness = thickness;
    }

    getWorldY(t) {
      return height * this.y + Math.sin(t * 1.15 + this.bobOffset) * 3.5;
    }

    draw(context, t) {
      const cx = width * this.x;
      const cy = this.getWorldY(t);
      const rx = width * this.rx;
      const ry = height * this.ry;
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

      context.save();
      context.translate(cx, cy);
      context.rotate(this.rot);

      // Submerged glow
      context.fillStyle = 'rgba(34, 211, 238, 0.14)';
      context.beginPath();
      pts.forEach((p, idx) => {
        const px = p.x * rx * 1.12;
        const py = p.y * ry * 1.2 + this.thickness * 0.85;
        if (idx === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      });
      context.closePath();
      context.fill();

      // Side cliff edge
      const sideGrad = context.createLinearGradient(0, 0, 0, ry + this.thickness);
      sideGrad.addColorStop(0, '#38bdf8');
      sideGrad.addColorStop(0.5, '#0e7490');
      sideGrad.addColorStop(1, '#083344');
      context.fillStyle = sideGrad;
      context.beginPath();
      pts.forEach((p, idx) => {
        const px = p.x * rx;
        const py = p.y * ry + this.thickness;
        if (idx === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      });
      context.closePath();
      context.fill();

      // Top ice face
      const topGrad = context.createLinearGradient(-rx, -ry, rx, ry);
      topGrad.addColorStop(0, '#e0f2fe');
      topGrad.addColorStop(0.55, '#bae6fd');
      topGrad.addColorStop(1, '#7dd3fc');
      context.fillStyle = topGrad;
      context.beginPath();
      pts.forEach((p, idx) => {
        const px = p.x * rx;
        const py = p.y * ry;
        if (idx === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      });
      context.closePath();
      context.fill();

      context.strokeStyle = 'rgba(240, 249, 255, 0.85)';
      context.lineWidth = 1.5;
      context.stroke();

      context.restore();
    }
  }

  class Rig {
    constructor({ x, y }) {
      this.x = x;
      this.y = y;
    }

    getBasePos() {
      return { x: width * this.x, y: height * this.y - 12 };
    }

    getColliders() {
      const { x: baseX, y: baseY } = this.getBasePos();
      return [
        { x: baseX, y: baseY - 6, r: 28, name: 'Research Rig' },
        { x: baseX - 40, y: baseY - 6, r: 12, name: 'Supply Crate' },
        { x: baseX + 46, y: baseY, r: 10, name: 'Comm Mast' },
      ];
    }

    getBeaconPos() {
      const { x: baseX, y: baseY } = this.getBasePos();
      return { x: baseX + 46, y: baseY };
    }

    draw(context, t) {
      const shelfY = height * this.y;
      const { x: baseX, y: baseY } = this.getBasePos();

      // Foreground ice shelf
      const shelfGrad = context.createLinearGradient(0, shelfY - 30, 0, height);
      shelfGrad.addColorStop(0, '#e0f2fe');
      shelfGrad.addColorStop(0.28, '#93c5fd');
      shelfGrad.addColorStop(1, '#0c4a6e');
      context.fillStyle = shelfGrad;
      context.beginPath();
      context.moveTo(0, shelfY - 10);
      context.lineTo(width * 0.14, shelfY - 22);
      context.lineTo(width * 0.28, shelfY - 8);
      context.lineTo(width * 0.34, shelfY + 18);
      context.lineTo(width * 0.26, height);
      context.lineTo(0, height);
      context.closePath();
      context.fill();

      // Ambient cyan light pool
      const pool = context.createRadialGradient(baseX + 46, baseY, 4, baseX + 46, baseY, 90);
      pool.addColorStop(0, 'rgba(34, 211, 238, 0.38)');
      pool.addColorStop(1, 'rgba(34, 211, 238, 0)');
      context.fillStyle = pool;
      context.beginPath();
      context.ellipse(baseX + 46, baseY + 6, 90, 26, 0, 0, Math.PI * 2);
      context.fill();

      // Dome tent shadow & body
      context.fillStyle = '#0f172a';
      context.beginPath();
      context.ellipse(baseX, baseY + 4, 34, 7, 0, 0, Math.PI * 2);
      context.fill();

      const tentGrad = context.createLinearGradient(baseX - 30, baseY - 34, baseX + 30, baseY);
      tentGrad.addColorStop(0, '#f8fafc');
      tentGrad.addColorStop(0.55, '#cbd5e1');
      tentGrad.addColorStop(1, '#64748b');
      context.fillStyle = tentGrad;
      context.beginPath();
      context.arc(baseX, baseY, 28, Math.PI, 0, false);
      context.closePath();
      context.fill();

      context.fillStyle = '#f97316';
      context.fillRect(baseX - 24, baseY - 8, 48, 4);
      context.fillStyle = '#22d3ee';
      context.beginPath();
      context.arc(baseX + 8, baseY - 14, 5, 0, Math.PI * 2);
      context.fill();

      // Supply crate
      context.fillStyle = '#334155';
      context.fillRect(baseX - 48, baseY - 12, 18, 12);
      context.strokeStyle = '#94a3b8';
      context.lineWidth = 1;
      context.strokeRect(baseX - 48, baseY - 12, 18, 12);
      context.fillStyle = '#f97316';
      context.fillRect(baseX - 48, baseY - 8, 18, 2);

      // Comm antenna mast & blinking beacon
      const mastX = baseX + 46;
      context.strokeStyle = '#cbd5e1';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(mastX, baseY + 2);
      context.lineTo(mastX, baseY - 58);
      context.stroke();

      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(mastX - 10, baseY - 40);
      context.lineTo(mastX + 10, baseY - 40);
      context.stroke();

      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
      const beaconGlow = context.createRadialGradient(mastX, baseY - 60, 1, mastX, baseY - 60, 14 + pulse * 12);
      beaconGlow.addColorStop(0, `rgba(103, 232, 249, ${(0.85 * pulse + 0.15).toFixed(3)})`);
      beaconGlow.addColorStop(1, 'rgba(34, 211, 238, 0)');
      context.fillStyle = beaconGlow;
      context.beginPath();
      context.arc(mastX, baseY - 60, 14 + pulse * 12, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = '#ecfeff';
      context.beginPath();
      context.arc(mastX, baseY - 60, 3.2, 0, Math.PI * 2);
      context.fill();
    }
  }

  class ShaftMarker {
    constructor({ x, y, label }) {
      this.x = x;
      this.y = y;
      this.label = label;
      this.synced = false;
    }

    isNear(px, py, maxDist = 72) {
      return Math.hypot(px - width * this.x, py - height * this.y) <= maxDist;
    }

    sync() {
      if (this.synced) return false;
      this.synced = true;
      return true;
    }

    draw(context, t, index) {
      const bob = Math.sin(t * 2.4 + index * 1.5) * 4;
      const mx = width * this.x;
      const my = height * this.y + bob;

      const glowColor = this.synced ? '16, 185, 129' : '34, 211, 238';
      const fillColor = this.synced ? '#10b981' : '#22d3ee';

      const glow = context.createRadialGradient(mx, my, 2, mx, my, 24);
      glow.addColorStop(0, `rgba(${glowColor}, 0.55)`);
      glow.addColorStop(1, `rgba(${glowColor}, 0)`);
      context.fillStyle = glow;
      context.beginPath();
      context.arc(mx, my, 24, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = fillColor;
      context.strokeStyle = '#ecfeff';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(mx, my - 10);
      context.lineTo(mx + 8, my);
      context.lineTo(mx, my + 10);
      context.lineTo(mx - 8, my);
      context.closePath();
      context.fill();
      context.stroke();

      context.fillStyle = '#ecfeff';
      context.font = '700 10px system-ui, -apple-system, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'bottom';
      context.fillText(this.synced ? `${this.label} OK` : this.label, mx, my - 14);
    }
  }

  class Iceberg {
    constructor({ x, y, radius = 20, driftX = 0, driftAmp = 0, driftSpeed = 1 }) {
      this.baseX = x;
      this.baseY = y;
      this.x = x;
      this.y = y;
      this.radius = radius;
      this.driftX = driftX;
      this.driftAmp = driftAmp;
      this.driftSpeed = driftSpeed;
      this.phaseOffset = 0;
      this.warning = false;
      this.cycleTime = 6.0; // 1.6s warning, 4.4s slow drift
    }

    update(dt, t) {
      const local = (t + this.driftX) % this.cycleTime;
      if (local < 1.6) {
        // Warning window before calving movement
        this.warning = true;
      } else {
        this.warning = false;
        this.phaseOffset += dt * this.driftSpeed * 0.65;
        this.x = this.baseX + Math.sin(this.phaseOffset) * this.driftAmp;
      }
    }

    hits(px, py, playerRadius) {
      // Fair, slightly forgiving hitbox
      const hx = width * this.x;
      const hy = height * this.y;
      return Math.hypot(px - hx, py - hy) < this.radius * 0.58 + playerRadius * 0.58;
    }

    draw(context, t, index) {
      const hx = width * this.x;
      const hy = height * this.y + Math.sin(t * 1.8 + index) * 2.5;
      const pulse = 0.5 + 0.5 * Math.sin(t * 6 + index * 2);

      // Telegraph lane when warning is active before movement
      if (this.warning && this.driftAmp > 0) {
        const laneW = width * this.driftAmp * 2;
        context.save();
        context.strokeStyle = `rgba(251, 191, 36, ${(0.35 + pulse * 0.4).toFixed(3)})`;
        context.lineWidth = 2;
        context.setLineDash([6, 6]);
        context.beginPath();
        context.moveTo(width * this.baseX - laneW / 2, hy);
        context.lineTo(width * this.baseX + laneW / 2, hy);
        context.stroke();
        context.setLineDash([]);

        context.fillStyle = '#fcd34d';
        context.font = '700 10px system-ui, -apple-system, sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'bottom';
        context.fillText('! CALVING', hx, hy - this.radius - 10);
        context.restore();
      }

      // Danger aura
      const glow = context.createRadialGradient(hx, hy, 2, hx, hy, this.radius + 14);
      const auraColor = this.warning ? '245, 158, 11' : '244, 63, 94';
      glow.addColorStop(0, `rgba(${auraColor}, ${(0.28 + pulse * 0.25).toFixed(3)})`);
      glow.addColorStop(1, `rgba(${auraColor}, 0)`);
      context.fillStyle = glow;
      context.beginPath();
      context.arc(hx, hy, this.radius + 14, 0, Math.PI * 2);
      context.fill();

      // Jagged iceberg body
      context.fillStyle = '#1e293b';
      context.strokeStyle = '#fb7185';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(hx - this.radius, hy + 4);
      context.lineTo(hx - this.radius * 0.55, hy - this.radius * 0.9);
      context.lineTo(hx + this.radius * 0.15, hy - this.radius * 1.05);
      context.lineTo(hx + this.radius * 0.85, hy - this.radius * 0.45);
      context.lineTo(hx + this.radius, hy + 6);
      context.closePath();
      context.fill();
      context.stroke();

      // Ice highlight facet
      context.fillStyle = 'rgba(224, 242, 254, 0.35)';
      context.beginPath();
      context.moveTo(hx - this.radius * 0.55, hy - this.radius * 0.9);
      context.lineTo(hx + this.radius * 0.15, hy - this.radius * 1.05);
      context.lineTo(hx, hy);
      context.closePath();
      context.fill();

      // Warning core
      context.fillStyle = pulse > 0.5 ? '#fb7185' : '#f59e0b';
      context.beginPath();
      context.arc(hx, hy - 2, 3.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  class ExitGate {
    constructor({ x, y, radius = 26 }) {
      this.x = x;
      this.y = y;
      this.radius = radius;
      this.unlocked = false;
    }

    hits(px, py, playerRadius) {
      return Math.hypot(px - width * this.x, py - height * this.y) < this.radius + playerRadius * 0.5;
    }

    draw(context, t) {
      const gx = width * this.x;
      const gy = height * this.y;
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.5);
      const color = this.unlocked ? '16, 185, 129' : '148, 163, 184';

      const glow = context.createRadialGradient(gx, gy, 4, gx, gy, this.radius + 18);
      glow.addColorStop(0, `rgba(${color}, ${(this.unlocked ? 0.48 + pulse * 0.2 : 0.2).toFixed(3)})`);
      glow.addColorStop(1, `rgba(${color}, 0)`);
      context.fillStyle = glow;
      context.beginPath();
      context.arc(gx, gy, this.radius + 18, 0, Math.PI * 2);
      context.fill();

      context.strokeStyle = this.unlocked ? '#6ee7b7' : '#94a3b8';
      context.lineWidth = this.unlocked ? 3 : 2;
      context.setLineDash(this.unlocked ? [] : [5, 4]);
      context.beginPath();
      context.arc(gx, gy, this.radius, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);

      context.fillStyle = this.unlocked ? '#ecfdf5' : '#cbd5e1';
      context.font = '700 10px system-ui, -apple-system, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(this.unlocked ? 'EXIT' : 'LOCKED', gx, gy);
    }
  }

  class Player {
    constructor(startX = 0.22, startY = 0.62) {
      this.startX = startX;
      this.startY = startY;
      this.radius = 14;
      this.reset();
    }

    reset() {
      this.x = this.startX;
      this.y = this.startY;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.walkPhase = 0;
      this.moving = false;
      this.interactFlash = 0;
    }

    update(dt, keys, obstacles) {
      if (this.interactFlash > 0) this.interactFlash = Math.max(0, this.interactFlash - dt);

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

      const speed = 195;
      const accel = 12;
      this.vx += (ix * speed - this.vx) * Math.min(1, accel * dt);
      this.vy += (iy * speed - this.vy) * Math.min(1, accel * dt);

      const speedMag = Math.hypot(this.vx, this.vy);
      this.moving = speedMag > 8;
      if (Math.abs(this.vx) > 6) this.facing = this.vx > 0 ? 1 : -1;
      this.walkPhase = this.moving ? this.walkPhase + dt * (speedMag * 0.065) : 0;

      let nx = this.x * width + this.vx * dt;
      let ny = this.y * height + this.vy * dt;

      // Cliff & horizon boundaries
      nx = Math.max(width * 0.16 + this.radius, Math.min(width * 0.84 - this.radius, nx));
      ny = Math.max(height * 0.49, Math.min(height * 0.89, ny));

      // Solid obstacle collisions
      for (const s of obstacles) {
        const dx = nx - s.x;
        const dy = ny - s.y;
        const dist = Math.hypot(dx, dy);
        const minDist = this.radius + s.r;
        if (dist < minDist && dist > 0.0001) {
          const push = (minDist - dist) / dist;
          nx += dx * push;
          ny += dy * push;
        }
      }

      this.x = nx / Math.max(width, 1);
      this.y = ny / Math.max(height, 1);
    }

    draw(context, t, nearby, feedbackMsg, feedbackTimer) {
      const px = this.x * width;
      const py = this.y * height;
      const bob = this.moving
        ? Math.abs(Math.sin(this.walkPhase)) * -4.5
        : Math.sin(t * 2.4) * 1.4;
      const stride = this.moving ? Math.sin(this.walkPhase) * 4.5 : 0;

      context.fillStyle = 'rgba(15, 23, 42, 0.38)';
      context.beginPath();
      context.ellipse(px, py + 4, 13, 4.5, 0, 0, Math.PI * 2);
      context.fill();

      if (this.interactFlash > 0) {
        const f = this.interactFlash / 0.45;
        context.strokeStyle = `rgba(103, 232, 249, ${(f * 0.9).toFixed(3)})`;
        context.lineWidth = 2.5;
        context.beginPath();
        context.arc(px, py - 14, 18 + (1 - f) * 34, 0, Math.PI * 2);
        context.stroke();
      }

      const aura = context.createRadialGradient(px, py - 14 + bob, 4, px, py - 14 + bob, 32);
      aura.addColorStop(0, 'rgba(251, 146, 60, 0.38)');
      aura.addColorStop(1, 'rgba(251, 146, 60, 0)');
      context.fillStyle = aura;
      context.beginPath();
      context.arc(px, py - 14 + bob, 32, 0, Math.PI * 2);
      context.fill();

      context.save();
      context.translate(px, py + bob);

      context.fillStyle = '#0f172a';
      context.fillRect(-6 + stride * 0.6, -6, 4.5, 9);
      context.fillRect(1.5 - stride * 0.6, -6, 4.5, 9);

      context.fillStyle = '#f97316';
      context.strokeStyle = '#ffedd5';
      context.lineWidth = 1.5;
      context.beginPath();
      context.roundRect(-9, -24, 18, 19, 5);
      context.fill();
      context.stroke();

      context.fillStyle = '#ea580c';
      context.beginPath();
      context.arc(0, -29, 7.5, 0, Math.PI * 2);
      context.fill();
      context.stroke();

      context.fillStyle = '#38bdf8';
      context.beginPath();
      context.roundRect(this.facing > 0 ? -1.5 : -7, -32, 8.5, 5, 2);
      context.fill();

      context.restore();

      if (nearby && state.mode === GAME_STATES.PLAYING) {
        const label = `[E / Click] ${nearby.label}`;
        context.font = '600 11px system-ui, -apple-system, sans-serif';
        const bw = context.measureText(label).width + 16;
        const bh = 22;
        const bx = px - bw / 2;
        const by = py - 58;

        context.fillStyle = 'rgba(6, 20, 36, 0.85)';
        context.strokeStyle = 'rgba(103, 232, 249, 0.7)';
        context.lineWidth = 1;
        context.beginPath();
        context.roundRect(bx, by, bw, bh, 6);
        context.fill();
        context.stroke();

        context.fillStyle = '#ecfeff';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(label, px, by + bh / 2);
      } else if (feedbackTimer > 0 && feedbackMsg) {
        context.font = '600 11px system-ui, -apple-system, sans-serif';
        context.fillStyle = `rgba(165, 243, 252, ${Math.min(1, feedbackTimer).toFixed(3)})`;
        context.textAlign = 'center';
        context.textBaseline = 'bottom';
        context.fillText(feedbackMsg, px, py - 46);
      }
    }
  }

  // --- HUD & Overlay DOM ---
  const hud = {
    level: document.getElementById('hudLevel'),
    steps: document.getElementById('hudSteps'),
    score: document.getElementById('hudScore'),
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
    overlay: document.getElementById('stateOverlay'),
    overlayBadge: document.getElementById('overlayBadge'),
    overlayTitle: document.getElementById('overlayTitle'),
    overlayDesc: document.getElementById('overlayDesc'),
    overlayPrimaryBtn: document.getElementById('overlayPrimaryBtn'),
    overlaySecondaryBtn: document.getElementById('overlaySecondaryBtn'),
    rigPanel: document.getElementById('rigPanel'),
    rigCloseBtn: document.getElementById('rigCloseBtn'),
    rigMercury: document.getElementById('rigMercury'),
    rigTempReadout: document.getElementById('rigTempReadout'),
    rigTubeStatus: document.getElementById('rigTubeStatus'),
    rigHeatSlider: document.getElementById('rigHeatSlider'),
    rigHeatStatus: document.getElementById('rigHeatStatus'),
    rigAlignSlider: document.getElementById('rigAlignSlider'),
    rigAlignStatus: document.getElementById('rigAlignStatus'),
    rigMeasureStatus: document.getElementById('rigMeasureStatus'),
    rigMeasureBtn: document.getElementById('rigMeasureBtn'),
    rigHint: document.getElementById('rigHint'),
    tutorialBanner: document.getElementById('tutorialBanner'),
    tutorialStep: document.getElementById('tutorialStep'),
    tutorialText: document.getElementById('tutorialText'),
    btnSkipTutorial: document.getElementById('btnSkipTutorial'),
  };

  // --- Phase 10: Level 1 Guided Tutorial ---
  const TUTORIAL_STEPS = [
    { label: 'STEP 1/7', text: 'Move with WASD or Arrow keys.' },
    { label: 'STEP 2/7', text: 'Walk to the Research Rig and press E / Click to interact.' },
    { label: 'STEP 3/7', text: 'Heat the tube into the green boiling range (72–88%).' },
    { label: 'STEP 4/7', text: 'Check the HUD Phase: wait for EXPANSION phase.' },
    { label: 'STEP 5/7', text: 'Center the Alignment Guide inside the green zone (42–58%).' },
    { label: 'STEP 6/7', text: 'Click "Record Elevation Step" to complete the measurement.' },
    { label: 'STEP 7/7', text: 'Walk into the green EXIT gate to clear Level 1!' },
  ];

  const tutorial = {
    active: false,
    skipped: false,
    step: 0,
    moved: false,
  };

  function updateTutorialUI() {
    if (!hud.tutorialBanner) return;
    if (!tutorial.active || tutorial.skipped || state.mode !== GAME_STATES.PLAYING) {
      hud.tutorialBanner.classList.add('is-hidden');
      return;
    }
    hud.tutorialBanner.classList.remove('is-hidden');
    const info = TUTORIAL_STEPS[Math.min(tutorial.step, TUTORIAL_STEPS.length - 1)];
    if (hud.tutorialStep) hud.tutorialStep.textContent = info.label;
    if (hud.tutorialText) hud.tutorialText.textContent = info.text;
  }

  function updateTutorial() {
    if (!tutorial.active || tutorial.skipped || state.mode !== GAME_STATES.PLAYING) {
      updateTutorialUI();
      return;
    }

    if (tutorial.step === 0 && (player.moving || Math.hypot(player.x - player.startX, player.y - player.startY) > 0.03)) {
      tutorial.step = 1;
      playTone(540, 0.07, 0.04);
    } else if (tutorial.step === 1 && rigState.open) {
      tutorial.step = 2;
      playTone(580, 0.07, 0.04);
    } else if (tutorial.step === 2 && isTubeInRange()) {
      tutorial.step = 3;
      playTone(620, 0.07, 0.04);
    } else if (tutorial.step === 3 && state.phase === 'EXPANSION') {
      tutorial.step = 4;
      playTone(660, 0.07, 0.04);
    } else if (tutorial.step === 4 && rigState.align >= 42 && rigState.align <= 58) {
      tutorial.step = 5;
      playTone(700, 0.07, 0.04);
    } else if (tutorial.step === 5 && rigState.measured) {
      tutorial.step = 6;
      playTone(780, 0.1, 0.05);
    }
    updateTutorialUI();
  }

  function drawTutorialHighlight() {
    if (!tutorial.active || tutorial.skipped || state.mode !== GAME_STATES.PLAYING) return;
    let target = null;
    if (tutorial.step === 1) {
      const b = rig.getBeaconPos();
      target = { x: b.x, y: b.y - 16, r: 42 };
    } else if (tutorial.step === 6 && exitGate) {
      target = { x: width * exitGate.x, y: height * exitGate.y, r: exitGate.radius + 14 };
    }
    if (!target) return;

    const pulse = 0.5 + 0.5 * Math.sin(time * 5.2);
    ctx.save();
    ctx.strokeStyle = `rgba(103, 232, 249, ${(0.55 + pulse * 0.4).toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.r + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // --- Phase 08: Predictable Temperature Phases ---
  const TEMP_PHASE_DURATION = 12; // seconds per phase
  function getTempPhase(elapsed) {
    return Math.floor(elapsed / TEMP_PHASE_DURATION) % 2 === 0 ? 'EXPANSION' : 'CONTRACTION';
  }
  function getRequiredTempPhase() {
    return state.level === 2 ? 'CONTRACTION' : 'EXPANSION';
  }

  // --- Phase 06 & 07: Interactive Hypsometer Rig State ---
  const TUBE_READY_MIN = 72;
  const TUBE_READY_MAX = 88;
  const rigState = {
    open: false,
    heat: 15, // burner setting (0–100%)
    align: 20,
    measured: false,
    tubeFeedback: 'Tube too cold — increase heat.',
  };

  function isTubeInRange() {
    return state.tubeReadiness >= TUBE_READY_MIN && state.tubeReadiness <= TUBE_READY_MAX;
  }

  function updateTubeHeating(dt) {
    if (rigState.measured) return;
    // Ambient thermal drift based on predictable Expansion / Contraction phase
    const phaseDrift = state.phase === 'EXPANSION' ? 2.2 : -2.6;
    const targetTemp = Math.max(15, rigState.heat);
    const rate = targetTemp > state.tubeReadiness ? 0.55 : 0.25;
    state.tubeReadiness += (targetTemp - state.tubeReadiness) * Math.min(1, rate * dt * 2.2) + phaseDrift * dt;
    state.tubeReadiness = Math.max(0, Math.min(100, state.tubeReadiness));

    if (state.tubeReadiness < TUBE_READY_MIN) {
      rigState.tubeFeedback = 'Tube too cold — increase heat.';
    } else if (state.tubeReadiness > TUBE_READY_MAX) {
      rigState.tubeFeedback = 'Tube overheating — lower heat.';
    } else {
      rigState.tubeFeedback = 'Tube ready in target range!';
    }
  }

  function setRigPanelOpen(isOpen) {
    rigState.open = isOpen;
    if (hud.rigPanel) hud.rigPanel.classList.toggle('is-hidden', !isOpen);
    if (isOpen) updateRigUI();
  }

  function updateRigUI() {
    if (!hud.rigPanel) return;
    const tubeVal = state.tubeReadiness;
    const align = rigState.align;

    // Barometric tube level (0–100°C) driven by tubeReadiness over time
    if (hud.rigMercury) {
      hud.rigMercury.style.height = `${Math.max(4, Math.min(96, tubeVal))}%`;
      hud.rigMercury.classList.toggle('is-boiling', isTubeInRange());
      hud.rigMercury.classList.toggle('is-overheat', tubeVal > TUBE_READY_MAX);
    }
    if (hud.rigTempReadout) hud.rigTempReadout.textContent = `${Math.round(tubeVal)}°C`;

    // Heat / Tube status
    const tubeBoiling = isTubeInRange();
    const tubeOver = tubeVal > TUBE_READY_MAX;
    if (hud.rigTubeStatus && hud.rigHeatStatus) {
      hud.rigTubeStatus.className = 'mini-status';
      hud.rigHeatStatus.className = 'mini-status';
      if (tubeBoiling) {
        hud.rigTubeStatus.textContent = 'READY';
        hud.rigTubeStatus.classList.add('is-good');
        hud.rigHeatStatus.textContent = 'OPTIMAL';
        hud.rigHeatStatus.classList.add('is-good');
      } else if (tubeOver) {
        hud.rigTubeStatus.textContent = 'OVERHEAT';
        hud.rigTubeStatus.classList.add('is-bad');
        hud.rigHeatStatus.textContent = 'TOO HIGH';
        hud.rigHeatStatus.classList.add('is-bad');
      } else if (tubeVal >= 40) {
        hud.rigTubeStatus.textContent = 'WARMING';
        hud.rigTubeStatus.classList.add('is-warn');
        hud.rigHeatStatus.textContent = 'HEATING';
        hud.rigHeatStatus.classList.add('is-warn');
      } else {
        hud.rigTubeStatus.textContent = 'COLD';
        hud.rigHeatStatus.textContent = 'LOW';
      }
    }

    // Alignment status
    const isAligned = align >= 42 && align <= 58;
    const isClose = align >= 30 && align <= 70;
    if (hud.rigAlignStatus) {
      hud.rigAlignStatus.className = 'mini-status';
      if (isAligned) {
        hud.rigAlignStatus.textContent = 'ALIGNED';
        hud.rigAlignStatus.classList.add('is-good');
      } else if (isClose) {
        hud.rigAlignStatus.textContent = 'CLOSE';
        hud.rigAlignStatus.classList.add('is-warn');
      } else {
        hud.rigAlignStatus.textContent = 'MISALIGNED';
        hud.rigAlignStatus.classList.add('is-bad');
      }
    }

    // Measurement control status (requires tube in range + aligned + required temperature phase)
    const requiredPhase = getRequiredTempPhase();
    const phaseMatches = state.phase === requiredPhase;
    const canMeasure = tubeBoiling && isAligned && phaseMatches;
    if (hud.rigMeasureStatus && hud.rigMeasureBtn && hud.rigHint) {
      hud.rigMeasureStatus.className = 'mini-status';
      if (rigState.measured) {
        hud.rigMeasureStatus.textContent = 'MEASURED';
        hud.rigMeasureStatus.classList.add('is-good');
        hud.rigMeasureBtn.disabled = true;
        hud.rigMeasureBtn.textContent = 'Measurement Recorded';
        hud.rigHint.textContent = `Elevation calibrated: ${state.elevationTarget} m.`;
      } else if (canMeasure) {
        hud.rigMeasureStatus.textContent = 'READY';
        hud.rigMeasureStatus.classList.add('is-good');
        hud.rigMeasureBtn.disabled = false;
        hud.rigMeasureBtn.textContent = 'Record Elevation Step';
        hud.rigHint.textContent = `${requiredPhase} active, tube ready & aligned!`;
      } else {
        hud.rigMeasureStatus.textContent = 'NOT READY';
        hud.rigMeasureStatus.classList.add('is-warn');
        // Keep button clickable so players get explicit error feedback if they try early
        hud.rigMeasureBtn.disabled = false;
        hud.rigMeasureBtn.textContent = 'Record Elevation Step';
        hud.rigHint.textContent = !tubeBoiling
          ? rigState.tubeFeedback
          : !isAligned
            ? 'Align level inside green zone (42–58%).'
            : `Wait for ${requiredPhase} phase to measure.`;
      }
    }
  }

  // --- Level Definitions ---
  const rig = new Rig({ x: 0.13, y: 0.84 });
  const player = new Player(0.22, 0.62);
  let platforms = [];
  let shaftMarkers = [];
  let icebergs = [];
  let exitGate = null;

  function loadLevel(lvl) {
    state.level = lvl;
    state.elevation = 0;
    state.elevationTarget = lvl === 1 ? 500 : lvl === 2 ? 750 : 1000;
    state.temperature = lvl === 1 ? -18.4 : lvl === 2 ? -24.0 : -28.5;
    state.tubeReadiness = 0;
    state.alignment = 0;
    state.elapsed = 0;
    state.timeLimit = lvl === 1 ? 180 : lvl === 2 ? 150 : 135;
    state.phase = 'INIT';
    state.failReason = '';
    rigState.heat = 15;
    rigState.align = 20;
    rigState.measured = false;
    if (hud.rigHeatSlider) hud.rigHeatSlider.value = '15';
    if (hud.rigAlignSlider) hud.rigAlignSlider.value = '20';
    setRigPanelOpen(false);
    player.reset();

    platforms = [
      new Platform({ x: 0.22, y: 0.62, rx: 0.085, ry: 0.032, bobOffset: 0.0, rot: -0.04, thickness: 16 }),
      new Platform({ x: 0.46, y: 0.58, rx: 0.075, ry: 0.028, bobOffset: 1.7, rot: 0.05, thickness: 14 }),
      new Platform({ x: 0.74, y: 0.63, rx: 0.095, ry: 0.034, bobOffset: 3.1, rot: -0.03, thickness: 18 }),
      new Platform({ x: 0.34, y: 0.76, rx: 0.115, ry: 0.040, bobOffset: 0.9, rot: 0.02, thickness: 22 }),
      new Platform({ x: 0.64, y: 0.79, rx: 0.105, ry: 0.038, bobOffset: 2.5, rot: -0.02, thickness: 20 }),
    ];

    if (lvl === 1) {
      // Calm Level 1 Tutorial: 1 rig, 1 measurement marker, NO moving iceberg hazards
      shaftMarkers = [
        new ShaftMarker({ x: 0.46, y: 0.555, label: 'M1' }),
      ];
      icebergs = [];
      exitGate = new ExitGate({ x: 0.78, y: 0.80 });
      tutorial.active = true;
      tutorial.skipped = false;
      tutorial.step = 0;
    } else if (lvl === 2) {
      tutorial.active = false;
      shaftMarkers = [
        new ShaftMarker({ x: 0.34, y: 0.73, label: 'M1' }),
        new ShaftMarker({ x: 0.50, y: 0.55, label: 'M2' }),
        new ShaftMarker({ x: 0.74, y: 0.62, label: 'M3' }),
      ];
      icebergs = [
        // Two slow, predictable calving icebergs with clear safe waiting areas
        new Iceberg({ x: 0.40, y: 0.64, radius: 19, driftAmp: 0.032, driftSpeed: 1.15, driftX: 0.0 }),
        new Iceberg({ x: 0.64, y: 0.72, radius: 20, driftAmp: 0.036, driftSpeed: 1.05, driftX: 2.8 }),
      ];
      exitGate = new ExitGate({ x: 0.80, y: 0.54 });
    } else {
      // Level 3 Challenge: 3 measurement points + 3 carefully timed predictable calving icebergs
      tutorial.active = false;
      shaftMarkers = [
        new ShaftMarker({ x: 0.32, y: 0.56, label: 'M1' }),
        new ShaftMarker({ x: 0.55, y: 0.78, label: 'M2' }),
        new ShaftMarker({ x: 0.76, y: 0.58, label: 'M3' }),
      ];
      icebergs = [
        new Iceberg({ x: 0.38, y: 0.64, radius: 19, driftAmp: 0.038, driftSpeed: 1.35, driftX: 0.0 }),
        new Iceberg({ x: 0.54, y: 0.60, radius: 21, driftAmp: 0.04, driftSpeed: 1.4, driftX: 2.0 }),
        new Iceberg({ x: 0.69, y: 0.72, radius: 20, driftAmp: 0.038, driftSpeed: 1.3, driftX: 4.0 }),
      ];
      exitGate = new ExitGate({ x: 0.80, y: 0.80 });
    }
    updateTutorialUI();
  }

  // --- Audio ---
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
      // ignore
    }
  }

  // --- State Transitions & HUD ---
  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(total / 60)).padStart(2, '0');
    const secs = String(total % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function setMode(nextMode) {
    state.mode = nextMode;
    if (nextMode !== GAME_STATES.PLAYING) {
      // Prevent stuck movement keys & stale rig panel across state transitions
      for (const k of Object.keys(keys)) keys[k] = false;
      setRigPanelOpen(false);
    }
    switch (nextMode) {
      case GAME_STATES.TITLE:
        state.status = 'READY';
        state.phase = 'INIT';
        break;
      case GAME_STATES.PLAYING:
        state.status = 'RUNNING';
        state.phase = shaftMarkers.every((m) => m.synced) ? 'EXIT OPEN' : 'ACTIVE';
        break;
      case GAME_STATES.PAUSED:
        state.status = 'PAUSED';
        break;
      case GAME_STATES.LEVEL_COMPLETE:
        state.status = 'CLEARED';
        state.phase = 'COMPLETE';
        break;
      case GAME_STATES.GAME_OVER:
        state.status = 'FAILED';
        state.phase = 'ABORT';
        break;
      case GAME_STATES.VICTORY:
        state.status = 'VICTORY';
        state.phase = 'COMPLETE';
        break;
    }
    updateOverlay();
    updateHUD();
  }

  function updateOverlay() {
    if (!hud.overlay) return;
    if (state.mode === GAME_STATES.PLAYING) {
      hud.overlay.classList.add('is-hidden');
      return;
    }
    hud.overlay.classList.remove('is-hidden');
    hud.overlaySecondaryBtn.hidden = true;

    if (state.mode === GAME_STATES.TITLE) {
      hud.overlayBadge.textContent = 'ARCTIC EXPEDITION';
      hud.overlayTitle.textContent = 'Frozen Fjord';
      hud.overlayDesc.textContent = 'Sync all shaft markers (E / Click), dodge icebergs, and reach the Exit gate.';
      hud.overlayPrimaryBtn.textContent = 'Start Expedition';
    } else if (state.mode === GAME_STATES.PAUSED) {
      hud.overlayBadge.textContent = `LEVEL ${state.level}`;
      hud.overlayTitle.textContent = 'Paused';
      hud.overlayDesc.textContent = 'Expedition suspended. Resume when ready.';
      hud.overlayPrimaryBtn.textContent = 'Resume';
      hud.overlaySecondaryBtn.hidden = false;
      hud.overlaySecondaryBtn.textContent = 'Restart Level';
    } else if (state.mode === GAME_STATES.LEVEL_COMPLETE) {
      hud.overlayBadge.textContent = `LEVEL ${state.level} COMPLETE`;
      hud.overlayTitle.textContent = 'Sector Cleared';
      hud.overlayDesc.textContent = `Completed in ${formatTime(state.elapsed)} · Score: ${state.score}. Ready for Level ${state.level + 1}!`;
      hud.overlayPrimaryBtn.textContent = `Continue to Level ${state.level + 1}`;
      hud.overlaySecondaryBtn.hidden = false;
      hud.overlaySecondaryBtn.textContent = `Retry Level ${state.level}`;
    } else if (state.mode === GAME_STATES.GAME_OVER) {
      hud.overlayBadge.textContent = 'MISSION FAILED';
      hud.overlayTitle.textContent = 'Game Over';
      hud.overlayDesc.textContent = `${state.failReason || 'You struck a drifting iceberg.'} Use the safe waiting zones, then click Retry Level to try again.`;
      hud.overlayPrimaryBtn.textContent = 'Retry Level';
    } else if (state.mode === GAME_STATES.VICTORY) {
      hud.overlayBadge.textContent = 'EXPEDITION COMPLETE';
      hud.overlayTitle.textContent = 'Victory!';
      hud.overlayDesc.textContent = `All 3 arctic sectors secured! Final Score: ${state.score}.`;
      hud.overlayPrimaryBtn.textContent = 'Play Again';
    }
  }

  function updateHUD() {
    if (!hud.level) return;
    const elevPct = Math.min(100, (state.elevation / state.elevationTarget) * 100);
    hud.level.textContent = String(state.level);
    if (hud.steps) {
      const done = shaftMarkers.filter((m) => m.synced).length;
      hud.steps.textContent = `${done} / ${shaftMarkers.length}`;
    }
    if (hud.score) hud.score.textContent = String(state.score);
    hud.elevationText.textContent = `${Math.round(state.elevation)} / ${state.elevationTarget} m`;
    hud.elevationBar.style.width = `${elevPct.toFixed(1)}%`;

    hud.temp.textContent = `${state.temperature.toFixed(1)}°C`;
    hud.phase.textContent = state.phase;

    hud.tubeText.textContent = `${Math.round(state.tubeReadiness)}%`;
    hud.tubeBar.style.width = `${Math.min(100, state.tubeReadiness).toFixed(1)}%`;

    hud.alignText.textContent = `${Math.round(state.alignment)}%`;
    hud.alignBar.style.width = `${Math.min(100, state.alignment).toFixed(1)}%`;

    hud.timer.textContent = formatTime(state.timeLimit - state.elapsed);
    hud.status.textContent = state.status;
    hud.status.classList.toggle('is-paused', state.mode === GAME_STATES.PAUSED);
    hud.status.classList.toggle(
      'is-complete',
      state.mode === GAME_STATES.LEVEL_COMPLETE || state.mode === GAME_STATES.VICTORY
    );

    hud.btnStart.disabled = state.mode === GAME_STATES.PLAYING;
    hud.btnStart.textContent = state.mode === GAME_STATES.PAUSED ? 'Resume' : 'Start';
    hud.btnPause.disabled = state.mode !== GAME_STATES.PLAYING;
    hud.btnMute.setAttribute('aria-pressed', String(state.muted));
    hud.btnMute.textContent = state.muted ? 'Unmute' : 'Mute';
  }

  // --- Input & Interaction ---
  const keys = Object.create(null);
  let lastInteractMsg = '';
  let lastInteractTimer = 0;

  function getNearbyInteractable() {
    const px = player.x * width;
    const py = player.y * height;
    for (let i = 0; i < shaftMarkers.length; i++) {
      const m = shaftMarkers[i];
      if (!m.synced && m.isNear(px, py)) {
        return { kind: 'marker', obj: m, label: `Sync ${m.label}` };
      }
    }
    const beacon = rig.getBeaconPos();
    if (Math.hypot(px - beacon.x, py - beacon.y) <= 84) {
      return { kind: 'rig', obj: rig, label: 'Ping Comm Rig' };
    }
    return null;
  }

  function triggerInteract() {
    if (state.mode !== GAME_STATES.PLAYING) return;
    const target = getNearbyInteractable();
    if (!target) {
      lastInteractMsg = 'No target nearby';
      lastInteractTimer = 1.0;
      return;
    }

    player.interactFlash = 0.45;
    if (target.kind === 'marker') {
      target.obj.sync();
      const syncedCount = shaftMarkers.filter((m) => m.synced).length;
      const frac = syncedCount / shaftMarkers.length;
      state.alignment = Math.round(frac * 100);
      state.tubeReadiness = Math.min(100, Math.max(state.tubeReadiness, frac * 100));
      state.elevation = Math.min(state.elevationTarget, state.elevationTarget * frac);
      lastInteractMsg = `Synced ${target.obj.label}!`;
      playTone(720, 0.12, 0.06);

      if (syncedCount === shaftMarkers.length) {
        exitGate.unlocked = true;
        state.phase = 'EXIT OPEN';
        lastInteractMsg = 'Exit Gate Unlocked!';
        playTone(880, 0.2, 0.07);
      }
    } else {
      setRigPanelOpen(true);
      lastInteractMsg = 'Hypsometer Rig Opened';
      playTone(600, 0.1, 0.06);
    }
    lastInteractTimer = 1.8;
    updateHUD();
  }

  function handlePrimaryOverlayAction() {
    if (state.mode === GAME_STATES.TITLE) {
      loadLevel(1);
      setMode(GAME_STATES.PLAYING);
      playTone(520, 0.1, 0.06);
    } else if (state.mode === GAME_STATES.PAUSED) {
      setMode(GAME_STATES.PLAYING);
      playTone(480, 0.08, 0.05);
    } else if (state.mode === GAME_STATES.LEVEL_COMPLETE) {
      loadLevel(state.level + 1);
      setMode(GAME_STATES.PLAYING);
      playTone(580, 0.12, 0.06);
    } else if (state.mode === GAME_STATES.GAME_OVER) {
      loadLevel(state.level);
      setMode(GAME_STATES.PLAYING);
      playTone(440, 0.1, 0.05);
    } else if (state.mode === GAME_STATES.VICTORY) {
      state.score = 0;
      loadLevel(1);
      setMode(GAME_STATES.PLAYING);
      playTone(620, 0.12, 0.06);
    }
  }

  function bindEvents() {
    hud.btnStart?.addEventListener('click', () => {
      if (state.mode === GAME_STATES.TITLE || state.mode === GAME_STATES.GAME_OVER || state.mode === GAME_STATES.VICTORY) {
        handlePrimaryOverlayAction();
      } else if (state.mode === GAME_STATES.PAUSED) {
        setMode(GAME_STATES.PLAYING);
        playTone(480, 0.08, 0.05);
      }
    });
    hud.btnPause?.addEventListener('click', () => {
      if (state.mode === GAME_STATES.PLAYING) {
        setMode(GAME_STATES.PAUSED);
        playTone(300, 0.09, 0.05);
      }
    });
    hud.btnRestart?.addEventListener('click', () => {
      state.score = 0;
      loadLevel(1);
      setMode(GAME_STATES.PLAYING);
      playTone(400, 0.09, 0.05);
    });
    hud.btnMute?.addEventListener('click', () => {
      state.muted = !state.muted;
      if (!state.muted) playTone(620, 0.07, 0.04);
      updateHUD();
    });
    hud.overlayPrimaryBtn?.addEventListener('click', handlePrimaryOverlayAction);
    hud.overlaySecondaryBtn?.addEventListener('click', () => {
      loadLevel(state.level);
      setMode(GAME_STATES.PLAYING);
    });

    // Hypsometer Rig UI controls
    hud.rigCloseBtn?.addEventListener('click', () => setRigPanelOpen(false));
    hud.btnSkipTutorial?.addEventListener('click', () => {
      tutorial.skipped = true;
      updateTutorialUI();
      playTone(420, 0.07, 0.04);
    });
    hud.rigHeatSlider?.addEventListener('input', (e) => {
      rigState.heat = Number(e.target.value);
      updateRigUI();
    });
    hud.rigAlignSlider?.addEventListener('input', (e) => {
      rigState.align = Number(e.target.value);
      const distFromCenter = Math.abs(rigState.align - 50);
      state.alignment = Math.max(0, Math.round(100 - distFromCenter * 2));
      updateRigUI();
      updateHUD();
    });
    hud.rigMeasureBtn?.addEventListener('click', () => {
      if (rigState.measured) return;

      const tubeReady = isTubeInRange();
      const aligned = rigState.align >= 42 && rigState.align <= 58;
      const requiredPhase = getRequiredTempPhase();
      const phaseOk = state.phase === requiredPhase;

      if (!tubeReady || !aligned || !phaseOk) {
        const issues = [];
        if (!tubeReady) issues.push('Tube not ready (72–88%)');
        if (!phaseOk) issues.push(`Need ${requiredPhase} phase`);
        if (!aligned) issues.push('Alignment off (42–58%)');
        const msg = `Error: ${issues.join(' · ')}`;
        if (hud.rigHint) hud.rigHint.textContent = msg;
        if (hud.rigMeasureStatus) {
          hud.rigMeasureStatus.className = 'mini-status is-bad';
          hud.rigMeasureStatus.textContent = 'ERROR';
        }
        lastInteractMsg = msg;
        lastInteractTimer = 2.2;
        playTone(190, 0.18, 0.08);
        return;
      }

      // Record an elevation step & sync the next shaft marker
      const nextMarker = shaftMarkers.find((m) => !m.synced);
      if (nextMarker) nextMarker.sync();

      const syncedCount = shaftMarkers.filter((m) => m.synced).length;
      const frac = syncedCount / Math.max(1, shaftMarkers.length);
      state.elevation = Math.min(state.elevationTarget, Math.round(state.elevationTarget * frac));
      state.alignment = Math.round(frac * 100);
      state.score += 150;
      lastInteractMsg = nextMarker
        ? `Success: Recorded ${nextMarker.label} (${state.elevation} m)`
        : `Success: Calibration Complete (${state.elevation} m)`;
      lastInteractTimer = 2.2;
      if (hud.rigHint) hud.rigHint.textContent = lastInteractMsg;
      spawnMeasureBurst(player.x * width, player.y * height - 16, '#6ee7b7', 18);

      if (syncedCount === shaftMarkers.length) {
        rigState.measured = true;
        exitGate.unlocked = true;
        state.phase = 'EXIT OPEN';
        playTone(920, 0.24, 0.08);
      } else {
        playTone(760, 0.15, 0.07);
      }
      updateRigUI();
      updateHUD();
    });

    window.addEventListener('keydown', (e) => {
      keys[e.code] = true;
      if (e.code === 'KeyE') triggerInteract();
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (state.mode === GAME_STATES.PLAYING) setMode(GAME_STATES.PAUSED);
        else if (state.mode === GAME_STATES.PAUSED) setMode(GAME_STATES.PLAYING);
      }
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    window.addEventListener('blur', () => {
      for (const k of Object.keys(keys)) keys[k] = false;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) triggerInteract();
    });
  }

  // --- Snow & Fog ---
  const SNOW_COUNT = 120;
  const snowflakes = [];
  const fogBands = [
    { yFrac: 0.44, heightFrac: 0.14, speed: 12, alpha: 0.16, offset: 0 },
    { yFrac: 0.56, heightFrac: 0.18, speed: -8, alpha: 0.12, offset: 240 },
    { yFrac: 0.72, heightFrac: 0.16, speed: 6, alpha: 0.09, offset: 510 },
  ];

  function initSnow() {
    snowflakes.length = 0;
    for (let i = 0; i < SNOW_COUNT; i++) {
      const layer = Math.random();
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

  // --- Environment Layers ---
  function drawSky() {
    const horizonY = height * 0.46;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, '#040b18');
    skyGrad.addColorStop(0.45, '#0a1f36');
    skyGrad.addColorStop(0.78, '#0f3854');
    skyGrad.addColorStop(1, '#1d6f8a');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY + 2);

    for (let i = 0; i < 48; i++) {
      const sx = ((i * 197.3) % 1) * width;
      const sy = ((i * 83.7) % 1) * horizonY * 0.65;
      const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.6 + i * 2.1));
      ctx.fillStyle = `rgba(210, 245, 255, ${twinkle.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 3 === 0 ? 1.5 : 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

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
      const wave = Math.sin(x * 0.0045 + time * 0.35) * 18 + Math.cos(x * 0.009 - time * 0.22) * 10;
      ctx.lineTo(x, height * 0.18 + wave);
    }
    ctx.lineTo(width, height * 0.36);
    ctx.lineTo(0, height * 0.36);
    ctx.closePath();
    ctx.fill();

    const glow = ctx.createRadialGradient(width * 0.5, horizonY, width * 0.02, width * 0.5, horizonY, width * 0.48);
    glow.addColorStop(0, 'rgba(103, 232, 249, 0.34)');
    glow.addColorStop(0.5, 'rgba(34, 211, 238, 0.12)');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, horizonY + height * 0.1);
  }

  function drawDistantPeaks() {
    const baseY = height * 0.48;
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
  }

  function drawWater() {
    const horizonY = height * 0.46;
    const waterGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    waterGrad.addColorStop(0, '#0e4f68');
    waterGrad.addColorStop(0.25, '#0a334a');
    waterGrad.addColorStop(0.65, '#061d2f');
    waterGrad.addColorStop(1, '#04121f');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const ry = horizonY + 12 + t * t * (height - horizonY - 24);
      const rw = (36 + t * 140) * (0.7 + 0.3 * Math.sin(time * 0.9 + i));
      const rx = width * (0.15 + ((i * 37) % 70) / 100) + Math.sin(time * 0.6 + i * 1.4) * 14;
      ctx.fillStyle = `rgba(103, 232, 249, ${(0.04 + (1 - t) * 0.09).toFixed(3)})`;
      ctx.fillRect(rx - rw / 2, ry, rw, 1.5 + t * 1.5);
    }
  }

  function drawCliffs() {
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
  }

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
      if (f.x > width + 8) f.x = -8;
      else if (f.x < -8) f.x = width + 8;

      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // --- Simulation Update ---
  function updateSimulation(dt) {
    if (lastInteractTimer > 0) lastInteractTimer = Math.max(0, lastInteractTimer - dt);
    if (state.mode !== GAME_STATES.PLAYING) return;

    state.elapsed += dt;
    state.phase = getTempPhase(state.elapsed);
    const phaseTempOffset = state.phase === 'EXPANSION' ? 1.8 : -2.2;
    state.temperature = (state.level === 1 ? -18.4 : -24.0) + phaseTempOffset - (state.elapsed / state.timeLimit) * 3.0 + Math.sin(time * 1.4) * 0.2;

    if (state.elapsed >= state.timeLimit) {
      state.failReason = 'Thermal timer expired before reaching the exit.';
      playTone(180, 0.25, 0.08);
      setMode(GAME_STATES.GAME_OVER);
      return;
    }

    for (const berg of icebergs) berg.update(dt, time);
    updateTubeHeating(dt);
    updateTutorial();
    if (rigState.open) updateRigUI();
    player.update(dt, keys, rig.getColliders());

    const px = player.x * width;
    const py = player.y * height;

    // Iceberg collision -> Game Over
    for (const berg of icebergs) {
      if (berg.hits(px, py, player.radius)) {
        state.failReason = 'Hull breached by a drifting iceberg.';
        playTone(160, 0.28, 0.09);
        setMode(GAME_STATES.GAME_OVER);
        return;
      }
    }

    // Exit Gate collision -> Level Complete / Victory
    if (exitGate && exitGate.unlocked && exitGate.hits(px, py, player.radius)) {
      if (state.level < MAX_LEVEL) {
        playTone(820, 0.25, 0.07);
        setMode(GAME_STATES.LEVEL_COMPLETE);
      } else {
        playTone(960, 0.35, 0.08);
        setMode(GAME_STATES.VICTORY);
      }
      return;
    }

    updateHUD();
  }

  // --- Phase 15: Lightweight Measurement Spark Particles ---
  const particles = [];
  function spawnMeasureBurst(x, y, color = '#6ee7b7', count = 16) {
    if (particles.length > 60) particles.splice(0, particles.length - 60);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
      const spd = 45 + Math.random() * 95;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9,
        r: 2 + Math.random() * 2.5,
        color,
      });
    }
  }

  function updateAndDrawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 90 * dt;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // --- Phase 08: Subtle Steam (Expansion) & Frost (Contraction) Effects ---
  function drawPhaseEffects() {
    if (state.mode !== GAME_STATES.PLAYING) return;

    if (state.phase === 'EXPANSION') {
      // Soft rising steam wisps near the hypsometer rig
      const base = rig.getBasePos();
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const cycle = (time * 0.55 + i * 0.17) % 1;
        const sx = base.x + 42 + Math.sin(time * 1.8 + i * 2.1) * 14;
        const sy = base.y - 12 - cycle * 95;
        const r = 10 + cycle * 22;
        ctx.fillStyle = `rgba(224, 242, 254, ${((1 - cycle) * 0.16).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (state.phase === 'CONTRACTION') {
      // Subtle icy frost vignette around canvas edges
      const pulse = 0.18 + 0.08 * Math.sin(time * 2.4);
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.28,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.65
      );
      grad.addColorStop(0, 'rgba(165, 243, 252, 0)');
      grad.addColorStop(1, `rgba(103, 232, 249, ${pulse.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  // --- Main Loop ---
  function frame(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    const isPaused = state.mode === GAME_STATES.PAUSED;
    if (!isPaused) {
      time += dt;
      updateSimulation(dt);
    }

    drawSky();
    drawDistantPeaks();
    drawWater();
    drawCliffs();
    for (const p of platforms) p.draw(ctx, time);
    rig.draw(ctx, time);
    for (let i = 0; i < icebergs.length; i++) icebergs[i].draw(ctx, time, i);
    for (let i = 0; i < shaftMarkers.length; i++) shaftMarkers[i].draw(ctx, time, i);
    if (exitGate) exitGate.draw(ctx, time);
    drawTutorialHighlight();
    player.draw(ctx, time, getNearbyInteractable(), lastInteractMsg, lastInteractTimer);
    drawFog(isPaused ? 0 : dt);
    updateAndDrawSnow(isPaused ? 0 : dt);
    updateAndDrawParticles(isPaused ? 0 : dt);
    drawPhaseEffects();

    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  loadLevel(1);
  bindEvents();
  setMode(GAME_STATES.TITLE);
  console.info('Phase 05: Reusable objects and game states initialized.');
  requestAnimationFrame(frame);
})();
