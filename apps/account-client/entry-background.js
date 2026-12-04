/* Shared animated artwork for the HTML proposal and its GIF. No account data. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  function createPainter({ ocean, ship }) {
    function draw(ctx, time, width, height) {
      const t = Number.isFinite(time) ? time : 0, p = t / 8 * TAU;
      const scale = Math.max(width / 1440, height / 810);
      ctx.save();
      ctx.translate((width - 1440 * scale) / 2, (height - 810 * scale) / 2);
      ctx.scale(scale, scale);
      ctx.drawImage(ocean, 0, 0, 1440, 810);
      // Only the sea moves; the coast, architecture and horizon stay planted.
      ctx.save();ctx.beginPath();
      ctx.moveTo(0, 443);ctx.lineTo(95, 429);ctx.lineTo(170, 409);
      ctx.lineTo(256, 383);ctx.lineTo(346, 364);ctx.lineTo(1440, 364);
      ctx.lineTo(1440, 810);ctx.lineTo(0, 810);ctx.closePath();ctx.clip();
      for (let y = 362; y < 812; y += 3) {
        const depth = (y - 362) / 448;
        const dx = Math.sin(p + depth * 9) * (1 + depth * 3.4);
        const dy = Math.sin(p * 2 - depth * 11) * (0.2 + depth * 1.3);
        const sy = Math.max(0, Math.min(ocean.height - 6, (y + dy) / 810 * ocean.height));
        ctx.drawImage(ocean, 0, sy, ocean.width, 4.6 / 810 * ocean.height,
          dx - 5, y, 1450, 4.5);
      }
      // Thin glints reinforce the sun path without covering the illustration.
      ctx.lineCap = 'round';
      for (let i = 0; i < 24; i++) {
        const d = i / 24, y = 407 + d * 365;
        const x = 957 + Math.sin(i * 5.79) * (11 + d * 101);
        ctx.globalAlpha = (0.12 + d * 0.1) * (0.5 + 0.5 * Math.sin(p * 2 + i * 1.7));
        ctx.strokeStyle = '#ffecd0';ctx.lineWidth = 0.8 + d;
        ctx.beginPath();ctx.moveTo(x - 4 - d * 11, y);
        ctx.quadraticCurveTo(x, y - 1, x + 6 + d * 18, y);ctx.stroke();
      }
      ctx.restore();
      // A small flock follows a closed route, so the exported animation loops.
      for (let i = 0; i < 6; i++) {
        const group = Math.floor(i / 3), member = i % 3, phase = p + group * 2.4;
        const x = 670 + group * 180 + Math.sin(phase) * 87 + member * 25;
        const y = 206 + group * 67 + Math.cos(phase) * 17 + member * 8;
        const wing = 2 + 4 * (0.5 + 0.5 * Math.sin(p * 4 + i * 0.8));
        ctx.save();ctx.translate(x, y);ctx.strokeStyle = group ? '#edf3e9' : '#173b50';
        ctx.globalAlpha = 0.8;ctx.lineWidth = 1.8;ctx.beginPath();
        ctx.moveTo(-9, -wing);ctx.quadraticCurveTo(-4, -wing - 2, 0, 1);
        ctx.quadraticCurveTo(4, -wing - 2, 9, -wing);ctx.stroke();ctx.restore();
      }
      const bob = Math.sin(p) * 3.2, drift = Math.cos(p) * 3;
      ctx.save();
      ctx.translate(740 + drift, 681 + bob);
      const shadow = ctx.createRadialGradient(0, 0, 8, 0, 0, 236);
      shadow.addColorStop(0, '#052a3d52');shadow.addColorStop(1, '#052a3d00');
      ctx.scale(1, 0.105);ctx.fillStyle = shadow;ctx.fillRect(-250, -250, 500, 500);ctx.restore();
      ctx.save();ctx.translate(740 + drift, 681 + bob);ctx.rotate(Math.sin(p) * 0.009);
      ctx.drawImage(ship, -225, -288, 450, 300);ctx.restore();
      // Wake stays attached to the hull and breaks into the surrounding waves.
      ctx.save();ctx.strokeStyle = '#caeee5';ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        ctx.globalAlpha = 0.07 + (i % 3) * 0.025;ctx.lineWidth = 1 + i % 2;
        const y = 677 + i * 4 + bob * 0.5;
        ctx.beginPath();ctx.moveTo(552 - i * 9, y);
        ctx.bezierCurveTo(634, y + 4, 773, y + 17, 923 + i * 4, y - 7);ctx.stroke();
      }
      ctx.restore();
      // Directional shade leaves the adventure visible while protecting the form.
      let g = ctx.createLinearGradient(0, 0, 1100, 0);
      g.addColorStop(0, '#031a2cf2');g.addColorStop(0.29, '#051e32d9');
      g.addColorStop(0.55, '#08263f78');g.addColorStop(0.83, '#08263f00');
      g.addColorStop(1, '#08263f00');ctx.fillStyle = g;ctx.fillRect(0, 0, 1440, 810);
      g = ctx.createLinearGradient(900, 0, 1440, 0);
      g.addColorStop(0, '#05182a00');g.addColorStop(1, '#04152483');
      ctx.fillStyle = g;ctx.fillRect(0, 0, 1440, 810);
      g = ctx.createLinearGradient(0, 0, 0, 810);
      g.addColorStop(0, '#03152673');g.addColorStop(0.2, '#03152600');
      g.addColorStop(0.63, '#03152600');g.addColorStop(1, '#021321f2');
      ctx.fillStyle = g;ctx.fillRect(0, 0, 1440, 810);
      ctx.restore();
    }
    return { draw };
  }
  async function create({ canvas, assets }) {
    const load = src => new Promise((resolve, reject) => {
      const image = new Image();image.onload = () => resolve(image);image.onerror = reject;image.src = src;
    });
    const [ocean, ship] = await Promise.all([load(assets.ocean), load(assets.ship)]);
    const painter = createPainter({ ocean, ship }), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    const pixelBudget = 1440 * 810;
    let raf = null, time = 0, last = null, lastDraw = -Infinity, needsPaint = true;
    function stop() {
      if (raf !== null) cancelAnimationFrame(raf);
      raf = null;
      last = null;
    }
    function draw() {
      ctx.imageSmoothingQuality = 'high';
      painter.draw(ctx, time, canvas.width, canvas.height);
      needsPaint = false;
    }
    function frame(stamp) {
      if (last !== null) time += Math.min(0.1, (stamp - last) / 1000);
      last = stamp;
      if (needsPaint || stamp - lastDraw >= 32) {
        draw();
        lastDraw = stamp;
      }
      raf = requestAnimationFrame(frame);
    }
    function show(animated) {
      const scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(pixelBudget / (innerWidth * innerHeight)));
      const width = Math.max(1, Math.floor(innerWidth * scale));
      const height = Math.max(1, Math.floor(innerHeight * scale));
      if (canvas.width !== width) { canvas.width = width; needsPaint = true; }
      if (canvas.height !== height) { canvas.height = height; needsPaint = true; }
      if (animated) {
        if (raf === null) raf = requestAnimationFrame(frame);
      } else {
        stop();
        if (needsPaint) draw();
      }
    }
    function hide() {
      stop();
      if (canvas.width !== 1) canvas.width = 1;
      if (canvas.height !== 1) canvas.height = 1;
      needsPaint = true;
    }
    return { show, hide };
  }
  const api = { createPainter, create };
  if (typeof module !== 'undefined') module.exports = api;
  root.KaizokuBackground = api;
})(typeof globalThis === 'undefined' ? window : globalThis);
