// Hero animation: the Talaria Jet in side view, accelerating through Mach 1.
// Illustrative only. Shock positions are placed on the visible leading edges, not taken from simulation.
(function () {
  var canvas = document.getElementById('gl');
  if (!canvas) return;
  var stage = canvas.parentElement;
  var ctx = canvas.getContext('2d');
  var machEl = document.getElementById('mach');
  var regimeEl = document.getElementById('regime');
  var hud = machEl ? machEl.closest('.hud') : null;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var img = new Image();
  img.src = 'talaria-jet-profile.webp';

  // Features in image coordinates (u along the length from the probe tip, v from fin top to belly).
  // dir: 1 = wave runs downward, -1 = upward. on = Mach number where the wave starts to show.
  var WAVES = [
    { u: 0.070, v: 0.780, dir: -1, on: 0.96, len: 1.00, bow: true },
    { u: 0.070, v: 0.780, dir: 1, on: 0.96, len: 0.80, bow: true },
    { u: 0.425, v: 0.800, dir: 1, on: 0.86, len: 0.55 },
    { u: 0.330, v: 0.640, dir: -1, on: 0.90, len: 0.50 },
    { u: 0.640, v: 0.580, dir: -1, on: 0.88, len: 0.45 },
    { u: 0.800, v: 0.300, dir: -1, on: 0.84, len: 0.34 },
    { u: 0.995, v: 0.600, dir: -1, on: 0.93, len: 0.70 },
    { u: 0.995, v: 0.980, dir: 1, on: 0.93, len: 0.60 }
  ];
  var AXIS_V = 0.78;      // height of the nose tip: streamlines split here
  var BODY_TOP_V = 0.575; // top of the fuselage; the fin above it is thin, so air passes beside it

  var W = 0, H = 0, dpr = 1;
  var jet = { x: 0, y: 0, w: 0, h: 0 };
  var topH = [], botH = [], NS = 160;   // body half-heights above and below the axis, per column
  var ready = false;

  function measure() {
    // Read the silhouette from the image so the airflow bends around the real outline.
    var c = document.createElement('canvas');
    c.width = NS; c.height = 64;
    var x = c.getContext('2d');
    x.drawImage(img, 0, 0, NS, 64);
    var d = x.getImageData(0, 0, NS, 64).data;
    var axis = AXIS_V * 64, cap = BODY_TOP_V * 64;
    for (var i = 0; i < NS; i++) {
      var t = -1, b = -1;
      for (var j = 0; j < 64; j++) {
        if (d[(j * NS + i) * 4 + 3] > 40) { if (t < 0) t = j; b = j; }
      }
      if (t < 0) { topH[i] = 0; botH[i] = 0; continue; }
      t = Math.max(t, cap);
      topH[i] = Math.max(0, axis - t) / 64;
      botH[i] = Math.max(0, b + 1 - axis) / 64;
    }
    // soften so the lines curve instead of kinking
    for (var p = 0; p < 3; p++) { topH = blur(topH); botH = blur(botH); }
  }
  function blur(a) {
    var o = [];
    for (var i = 0; i < a.length; i++) o[i] = ((a[i - 1] || a[i]) + 2 * a[i] + (a[i + 1] !== undefined ? a[i + 1] : a[i])) / 4;
    return o;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = stage.clientWidth; H = stage.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    var wide = W > 900;
    jet.w = wide ? Math.min(W * 0.62, 980) : W * 0.9;
    jet.h = jet.w * (img.naturalHeight / img.naturalWidth || 0.211);
    jet.x = wide ? W * 0.5 - jet.w * 0.44 : (W - jet.w) / 2;
    jet.y = (wide ? H * 0.36 : H * 0.40) - jet.h * 0.6;
    if (reduce && ready) draw(1.02, 0, 1);
  }

  function smooth(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  // Mach number over one loop of the animation.
  var LOOP = 15;
  function machAt(t) {
    if (t < 9) return 0.70 + 0.30 * (t / 9);            // steady climb to Mach 1
    if (t < 11) return 1.00 + 0.02 * smooth(9, 11, t);  // through it
    return 1.02;                                         // hold
  }

  function half(arr, u) {
    if (u <= 0) return 0;
    if (u >= 1) return arr[NS - 1] * Math.exp(-(u - 1) / 0.10);   // wake closes gradually behind the tail
    var f = u * (NS - 1), i = Math.floor(f), k = f - i;
    return arr[i] * (1 - k) + (arr[i + 1] || 0) * k;
  }

  function drawFlow(M, time, fade) {
    var axisY = jet.y + AXIS_V * jet.h;
    var n = W > 900 ? 22 : 16;
    var span = Math.min(H * 0.46, jet.w * 0.34);
    var speed = 190 + 260 * (M - 0.7) / 0.32;
    // Ahead of the nose the air "feels" the jet less and less as it nears Mach 1.
    var lead = 0.16 * (1 - smooth(0.85, 1.0, M)) + 0.015;
    ctx.lineWidth = 1;
    for (var s = 0; s < n; s++) {
      var side = s % 2 ? 1 : -1;
      var rank = Math.floor(s / 2) + 0.5;
      var d0 = rank / (n / 2) * span;
      var arr = side < 0 ? topH : botH;
      ctx.beginPath();
      for (var px = -20; px <= W + 20; px += 8) {
        var u = (px - jet.x) / jet.w;
        var hh = Math.max(half(arr, u), half(arr, u + lead) * 0.85) * jet.h;
        var d = d0 + hh * Math.exp(-d0 / (jet.h * 1.5));
        var y = axisY + side * d;
        if (px === -20) ctx.moveTo(px, y); else ctx.lineTo(px, y);
      }
      var near = 1 - rank / (n / 2);
      ctx.strokeStyle = 'rgba(200,208,220,' + (0.07 + 0.17 * near) * fade + ')';
      ctx.setLineDash([26 + 30 * near, 34 + 40 * (1 - near)]);
      ctx.lineDashOffset = -(time * speed * (0.75 + 0.25 * near)) + s * 37;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  function drawWaves(M, time, fade) {
    var sweep = smooth(0.9, 1.02, M);   // waves lean back as speed rises
    for (var i = 0; i < WAVES.length; i++) {
      var w = WAVES[i];
      var k = smooth(w.on, w.bow ? 1.02 : 1.0, M);
      if (k <= 0) continue;
      var x0 = jet.x + w.u * jet.w, y0 = jet.y + w.v * jet.h;
      var L = jet.w * 0.30 * w.len * (0.25 + 0.75 * k);
      var lean = (w.bow ? 0.20 : 0.10 + 0.22 * sweep) * (0.4 + 0.6 * sweep);
      var x1 = x0 + L * lean, y1 = y0 + w.dir * L;
      var shimmer = reduce ? 1 : 0.85 + 0.15 * Math.sin(time * 6 + i * 1.7);
      var a = k * fade * shimmer;
      // pressure building at the surface
      var r = jet.h * (0.10 + 0.16 * k);
      var g = ctx.createRadialGradient(x0, y0, 0, x0, y0, r);
      g.addColorStop(0, 'rgba(236,238,241,' + 0.30 * a + ')');
      g.addColorStop(1, 'rgba(236,238,241,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x0, y0, r, 0, Math.PI * 2); ctx.fill();
      // the wave itself: a soft band with a sharp core, fading away from the body
      var lg = ctx.createLinearGradient(x0, y0, x1, y1);
      lg.addColorStop(0, 'rgba(236,238,241,' + 0.75 * a + ')');
      lg.addColorStop(0.6, 'rgba(236,238,241,' + 0.28 * a + ')');
      lg.addColorStop(1, 'rgba(236,238,241,0)');
      ctx.strokeStyle = lg;
      var bend = L * 0.10 * sweep;
      ctx.lineCap = 'round';
      ctx.lineWidth = 7; ctx.globalAlpha = 0.16;
      curve(x0, y0, x1, y1, bend);
      ctx.lineWidth = 1.4; ctx.globalAlpha = 1;
      curve(x0, y0, x1, y1, bend);
    }
  }
  function curve(x0, y0, x1, y1, bend) {
    ctx.beginPath(); ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 - bend, (y0 + y1) / 2, x1, y1);
    ctx.stroke();
  }

  function draw(M, time, fade) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawFlow(M, time, fade);
    ctx.globalAlpha = 1;
    ctx.drawImage(img, jet.x, jet.y, jet.w, jet.h);
    drawWaves(M, time, fade);
    if (machEl) {
      var txt = M.toFixed(2);
      if (machEl.textContent !== txt) machEl.textContent = txt;
      var reg = M < 0.8 ? 'Subsonic' : M < 1 ? 'Transonic' : 'Supersonic';
      if (regimeEl.textContent !== reg) regimeEl.textContent = reg;
      if (hud) hud.classList.toggle('sonic', M >= 1);
    }
  }

  var start = null;
  function tick(now) {
    if (start === null) start = now;
    var t = ((now - start) / 1000) % LOOP;
    var fade = Math.min(1, t / 0.8) * (1 - smooth(LOOP - 1.0, LOOP, t));
    // a slight buffet as it goes through Mach 1
    var M = machAt(t);
    var shake = Math.exp(-Math.pow((M - 0.985) / 0.012, 2)) * 1.2;
    var jy = jet.y;
    jet.y = jy + Math.sin(now / 28) * shake;
    draw(M, (now - start) / 1000, 0.25 + 0.75 * fade);
    jet.y = jy;
    requestAnimationFrame(tick);
  }

  img.onload = function () {
    measure(); ready = true; resize();
    if (reduce) draw(1.02, 0, 1); else requestAnimationFrame(tick);
  };
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage); else window.addEventListener('resize', resize);
})();
