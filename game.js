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

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function render() {
    ctx.clearRect(0, 0, width, height);

    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    // Centered ready indicator
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, Math.max(0, width - 48), Math.max(0, height - 48));

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Canvas Ready', width / 2, height / 2 - 12);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${width} × ${height} @ ${dpr}x DPR`, width / 2, height / 2 + 16);
    ctx.restore();
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  resize();
  console.info('Phase 01: Canvas initialized successfully.');
  requestAnimationFrame(loop);
})();
