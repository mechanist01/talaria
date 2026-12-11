// Hero animation: the Talaria Jet in side view, pushing through Mach 1.
// Illustrative only. Cloud and wave positions sit on the visible leading edges, not on simulation output.
(function () {
  var canvas = document.getElementById('gl');
  if (!canvas) return;
  var stage = canvas.parentElement;
  var ctx = canvas.getContext('2d');
  var machEl = document.getElementById('mach');
  var regimeEl = document.getElementById('regime');
  var hud = machEl ? machEl.closest('.hud') : null;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;   // still plays, without the shake

  var img = new Image();

  // Image coordinates: u along the length from the probe tip, v from fin top to belly.
  var AXIS_V = 0.78;       // nose-tip height; the airflow splits here
  var BODY_TOP_V = 0.575;  // top of the fuselage; the thin fin above it does not push the air aside
  var BODY_MID_V = 0.79;

  // Where vapour builds. The first is the big one, just ahead of the wing.
  // len and rad are in jet lengths; on = Mach number where it starts to show.
  var CLOUDS = [
    { u: 0.385, len: 0.210, rad: 0.185, on: 0.900, rate: 1.00 },
    { u: 0.215, len: 0.085, rad: 0.075, on: 0.935, rate: 0.30 },
    { u: 0.740, len: 0.100, rad: 0.100, on: 0.950, rate: 0.35 }
  ];
  // Thin shock lines that stay once the vapour has blown off. dir: 1 down, -1 up.
  var WAVES = [
    { u: 0.070, v: 0.780, dir: -1, on: 0.985, len: 1.00 },
    { u: 0.070, v: 0.780, dir: 1, on: 0.985, len: 0.80 },
    { u: 0.425, v: 0.800, dir: 1, on: 0.960, len: 0.55 },
    { u: 0.400, v: 0.600, dir: -1, on: 0.960, len: 0.60 },
    { u: 0.800, v: 0.300, dir: -1, on: 0.970, len: 0.34 },
    { u: 0.995, v: 0.600, dir: -1, on: 0.985, len: 0.70 },
    { u: 0.995, v: 0.980, dir: 1, on: 0.985, len: 0.60 }
  ];

  var W = 0, H = 0, dpr = 1;
  var jet = { x: 0, y: 0, w: 0, h: 0 };
  var topH = [], botH = [], NS = 160;
  var puff = null;          // soft white sprite
  var parts = [];           // vapour particles, positions in jet lengths relative to the image box
  var MAXP = 700;

  function makePuff() {
    puff = document.createElement('canvas');
    puff.width = puff.height = 96;
    var x = puff.getContext('2d');
    var g = x.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(240,244,250,0.55)');
    g.addColorStop(1, 'rgba(230,236,245,0)');
    x.fillStyle = g; x.fillRect(0, 0, 96, 96);
  }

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
    jet.w = wide ? Math.min(W * 0.62, 980) : W * 0.70;   // narrow screens: leave room for the flame
    jet.h = jet.w * (img.naturalHeight / img.naturalWidth || 0.211);
    jet.x = wide ? W * 0.5 - jet.w * 0.44 : W * 0.045;
    jet.y = (wide ? H * 0.36 : H * 0.40) - jet.h * 0.6;
    placeHud(wide);
  }

  // Readout sits over the animation, under the nose at the lower left of the jet.
  function placeHud(wide) {
    if (!hud) return;
    var top = jet.y + jet.h + (wide ? 22 : 16);
    var h1 = stage.querySelector('h1');
    if (h1) {
      var limit = h1.getBoundingClientRect().top - stage.getBoundingClientRect().top - hud.offsetHeight - 14;
      if (top > limit) top = limit;
    }
    hud.style.left = Math.round(jet.x) + 'px';
    hud.style.top = Math.round(top) + 'px';
  }

  function smooth(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  // One loop: Mach 0.85 up to 1.00, through it to 1.02, hold, reset.
  var LOOP = 15, T_SONIC = 8.5, T_TOP = 11;
  function machAt(t) {
    if (t < T_SONIC) return 0.85 + 0.15 * (t / T_SONIC);
    if (t < T_TOP) return 1.00 + 0.02 * smooth(T_SONIC, T_TOP, t);
    return 1.02;
  }

  function half(arr, u) {
    if (u <= 0) return 0;
    if (u >= 1) return arr[NS - 1] * Math.exp(-(u - 1) / 0.10);
    var f = u * (NS - 1), i = Math.floor(f), k = f - i;
    return arr[i] * (1 - k) + (arr[i + 1] || 0) * k;
  }

  // ---- airflow -------------------------------------------------------------
  function drawFlow(M, time, fade, buffet) {
    var axisY = jet.y + AXIS_V * jet.h;
    var n = W > 900 ? 24 : 16;
    var span = Math.min(H * 0.46, jet.w * 0.34);
    var speed = 240 + 420 * (M - 0.85) / 0.17;
    var lead = 0.16 * (1 - smooth(0.88, 1.0, M)) + 0.015;   // near Mach 1 the air gets no warning
    var flut = (1.2 + 5.5 * buffet) * (jet.w / 900);          // wind flutter, strongest at the barrier
    ctx.lineWidth = 1;
    for (var s = 0; s < n; s++) {
      var side = s % 2 ? 1 : -1;
      var rank = Math.floor(s / 2) + 0.5;
      var d0 = rank / (n / 2) * span;
      var arr = side < 0 ? topH : botH;
      var near = 1 - rank / (n / 2);
      ctx.beginPath();
      for (var px = -20; px <= W + 20; px += 7) {
        var u = (px - jet.x) / jet.w;
        var hh = Math.max(half(arr, u), half(arr, u + lead) * 0.85) * jet.h;
        var d = d0 + hh * Math.exp(-d0 / (jet.h * 1.5));
        // flutter grows along the body and trails off into the wake
        var along = smooth(-0.05, 0.5, u);
        var wob = Math.sin(px * 0.045 - time * 9 + s * 1.9) * 0.6 + Math.sin(px * 0.021 + time * 5.3 + s * 0.7) * 0.4;
        var y = axisY + side * d + wob * flut * along * (0.4 + 0.6 * near);
        if (px === -20) ctx.moveTo(px, y); else ctx.lineTo(px, y);
      }
      ctx.strokeStyle = 'rgba(200,208,220,' + (0.07 + 0.19 * near) * fade + ')';
      ctx.setLineDash([26 + 30 * near, 30 + 36 * (1 - near)]);
      ctx.lineDashOffset = -(time * speed * (0.75 + 0.25 * near)) + s * 37;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // ---- vapour --------------------------------------------------------------
  function spawn(c, grow, M) {
    if (parts.length >= MAXP) return;
    var s = Math.sqrt(Math.random());                 // denser toward the sharp back edge
    var r = (Math.random() * 2 - 1);
    var broke = M >= 1;
    parts.push({
      x: c.u + s * c.len * grow - 0.01,
      y: BODY_MID_V * (jet.h / jet.w) + r * s * c.rad * grow,
      vx: broke ? 0.10 + Math.random() * 0.25 : 0.01 + Math.random() * 0.03,
      vy: r * (broke ? 0.05 : 0.008),
      age: 0,
      life: broke ? 0.7 + Math.random() * 0.9 : 0.45 + Math.random() * 0.55,
      size: (0.032 + 0.050 * Math.random()) * (0.55 + 0.75 * s) * (c.rad / 0.185 * 0.6 + 0.4),
      a: 0.085 + 0.085 * Math.random(),
      seed: Math.random() * 6.28
    });
  }

  function stepVapour(M, t, dt, time, fade) {
    // How hard the vapour is forming: builds toward Mach 1, then shuts off as the jet punches through.
    var after = t - T_SONIC;
    var shut = after > 0 ? Math.exp(-after / 0.55) : 1;
    for (var i = 0; i < CLOUDS.length; i++) {
      var c = CLOUDS[i];
      var grow = smooth(c.on, 0.998, M);
      if (grow <= 0) continue;
      var rate = 380 * c.rate * grow * grow * shut;      // puffs per second
      var nSpawn = rate * dt, whole = Math.floor(nSpawn);
      if (Math.random() < nSpawn - whole) whole++;
      for (var k = 0; k < whole; k++) spawn(c, 0.35 + 0.65 * grow, M);
    }
    // Once through, whatever vapour is left tears away aft and spreads.
    var tear = after > 0 ? Math.min(1, after / 0.25) : 0;
    for (var j = parts.length - 1; j >= 0; j--) {
      var p = parts[j];
      p.age += dt;
      if (p.age >= p.life) { parts.splice(j, 1); continue; }
      p.vx += tear * 0.9 * dt;
      p.vy += tear * (p.vy >= 0 ? 0.10 : -0.10) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      var k2 = p.age / p.life;
      var alpha = p.a * Math.sin(Math.PI * Math.min(1, k2 * 1.15)) * fade;
      var sz = p.size * (1 + 1.6 * k2 + tear * 1.2 * k2) * jet.w;
      var jx = Math.sin(time * 11 + p.seed) * 0.0035 * jet.w;          // shimmer
      var jy2 = Math.cos(time * 8 + p.seed * 1.7) * 0.0035 * jet.w;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.drawImage(puff, jet.x + p.x * jet.w - sz / 2 + jx, jet.y + p.y * jet.w - sz / 2 + jy2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  // ---- exhaust -------------------------------------------------------------
  function mix(a, b, k) { return Math.round(a + (b - a) * k); }
  function plume(L, r, rgb, alpha) {
    var g = ctx.createLinearGradient(0, 0, L, 0);
    g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
    g.addColorStop(0.45, 'rgba(' + rgb + ',' + alpha * 0.55 + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(' + rgb + ',' + alpha * 0.8 + ')';
    ctx.shadowBlur = r * 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(L * 0.30, -r * 1.05, L * 0.70, -r * 0.30, L, 0);
    ctx.bezierCurveTo(L * 0.70, r * 0.30, L * 0.30, r * 1.05, 0, r);
    ctx.closePath();
    ctx.fill();
  }
  function drawFlame(t, time, fade) {
    // hot: 0 below Mach 1, 1 once through it. The flame lengthens and whitens.
    var hot = smooth(T_SONIC - 0.15, T_SONIC + 0.7, t);
    var fl = 0.90 + 0.06 * Math.sin(time * 31) + 0.04 * Math.sin(time * 47 + 1.3);
    var x0 = jet.x + 0.992 * jet.w, y0 = jet.y + 0.79 * jet.h;
    if (CFD.on && CFD.ready) {             // the CFD body ends a little ahead of the profile image's tail
      var sc = jet.w / (CFD.ix1 - CFD.ix0);
      x0 = jet.x + (CFD.tail - CFD.ix0) * sc; y0 = jet.y + (CFD.iy1 - CFD.axis) * sc;
    }
    var r = jet.h * (0.105 + 0.035 * hot);
    var L = jet.w * (0.085 + 0.175 * hot) * fl;
    ctx.save();
    ctx.translate(x0, y0);
    ctx.globalCompositeOperation = 'lighter';
    var a = fade;
    plume(L, r, '255,' + mix(110, 150, hot) + ',' + mix(35, 70, hot), (0.38 + 0.20 * hot) * a);
    plume(L * 0.72, r * 0.62, '255,' + mix(190, 225, hot) + ',' + mix(120, 190, hot), (0.45 + 0.25 * hot) * a);
    plume(L * 0.46, r * 0.34, mix(255, 200, hot) + ',' + mix(235, 225, hot) + ',' + mix(200, 255, hot), (0.55 + 0.35 * hot) * a);
    // shock diamonds in the hot plume
    if (hot > 0.05) {
      ctx.shadowBlur = r * 0.8;
      for (var i = 0; i < 4; i++) {
        var dx = L * (0.13 + 0.15 * i), dr = r * (0.42 - 0.07 * i) * fl;
        var al = hot * (0.55 - 0.11 * i) * a;
        ctx.shadowColor = 'rgba(220,235,255,' + al + ')';
        ctx.fillStyle = 'rgba(235,242,255,' + al + ')';
        ctx.beginPath(); ctx.ellipse(dx, 0, dr * 1.25, dr, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // ---- shock lines ---------------------------------------------------------
  function drawWaves(M, time, fade) {
    var sweep = smooth(0.97, 1.02, M);
    ctx.lineCap = 'round';
    for (var i = 0; i < WAVES.length; i++) {
      var w = WAVES[i];
      var k = smooth(w.on, 1.012, M);
      if (k <= 0) continue;
      var x0 = jet.x + w.u * jet.w, y0 = jet.y + w.v * jet.h;
      var L = jet.w * 0.30 * w.len * (0.25 + 0.75 * k);
      var lean = 0.06 + 0.22 * sweep;
      var x1 = x0 + L * lean, y1 = y0 + w.dir * L;
      var a = k * fade * (0.82 + 0.18 * Math.sin(time * 7 + i * 1.7));
      var lg = ctx.createLinearGradient(x0, y0, x1, y1);
      lg.addColorStop(0, 'rgba(236,238,241,' + 0.70 * a + ')');
      lg.addColorStop(0.6, 'rgba(236,238,241,' + 0.25 * a + ')');
      lg.addColorStop(1, 'rgba(236,238,241,0)');
      ctx.strokeStyle = lg;
      var bend = L * 0.10 * sweep;
      ctx.lineWidth = 6; ctx.globalAlpha = 0.14; curve(x0, y0, x1, y1, bend);
      ctx.lineWidth = 1.3; ctx.globalAlpha = 1; curve(x0, y0, x1, y1, bend);
    }
  }
  function curve(x0, y0, x1, y1, bend) {
    ctx.beginPath(); ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 - bend, (y0 + y1) / 2, x1, y1);
    ctx.stroke();
  }

  // ---- CFD view -----------------------------------------------------------
  // Pre-rendered frames from an Euler CFD sweep of the airframe skin: pressure on the skin and in the
  // air on the centre plane. Each frame covers the same window around the aircraft.
  var CFD = {
    on: false, ready: false, loading: false, imgs: [],
    machs: [0.85, 0.90, 0.95, 0.98, 1.00, 1.02],
    files: ['m085', 'm090', 'm095', 'm098', 'm100', 'm102'],
    // window in metres (x aft from the datum, y up) and where the profile image sits in the same frame
    wx0: -0.45, wx1: 2.60, wy0: -0.50, wy1: 0.75, ix0: -0.080, ix1: 2.025, iy1: 0.352, tail: 1.924, axis: 0.0
  };
  var cfdBtn = document.getElementById('b-cfd'), illus = document.getElementById('illus');
  var ILLUS = illus ? illus.textContent : '';
  function loadCfd(done) {
    if (CFD.ready) return done();
    if (CFD.loading) return;
    CFD.loading = true; if (cfdBtn) cfdBtn.setAttribute('aria-busy', 'true');
    var left = CFD.files.length, failed = false;
    CFD.files.forEach(function (f, i) {
      var im = new Image();
      im.onload = function () { if (--left === 0 && !failed) { CFD.ready = true; CFD.loading = false; if (cfdBtn) cfdBtn.removeAttribute('aria-busy'); done(); } };
      im.onerror = function () { failed = true; CFD.loading = false; if (cfdBtn) cfdBtn.removeAttribute('aria-busy'); };
      im.src = 'cfd/' + f + '.webp';
      CFD.imgs[i] = im;
    });
  }
  function setCfd(on) {
    CFD.on = on;
    if (cfdBtn) cfdBtn.setAttribute('aria-pressed', on);
    if (illus) illus.textContent = on ? 'Euler CFD on the airframe skin. Colour is pressure: blue low, red high' : ILLUS;
    stage.classList.toggle('cfd', on);
  }
  if (cfdBtn) cfdBtn.onclick = function () {
    if (CFD.on) return setCfd(false);
    loadCfd(function () { setCfd(true); });
  };
  function drawCfd(M, fade) {
    var s = jet.w / (CFD.ix1 - CFD.ix0);                 // pixels per metre, from the profile image
    var x = jet.x + (CFD.wx0 - CFD.ix0) * s, y = jet.y + (CFD.iy1 - CFD.wy1) * s;
    var w = (CFD.wx1 - CFD.wx0) * s, h = (CFD.wy1 - CFD.wy0) * s;
    var ms = CFD.machs, i = 0;
    while (i < ms.length - 2 && M > ms[i + 1]) i++;
    var k = Math.min(1, Math.max(0, (M - ms[i]) / (ms[i + 1] - ms[i])));
    ctx.globalAlpha = fade;
    ctx.drawImage(CFD.imgs[i], x, y, w, h);
    if (k > 0.001) { ctx.globalAlpha = fade * k; ctx.drawImage(CFD.imgs[i + 1], x, y, w, h); }
    ctx.globalAlpha = 1;
  }

  // ---- frame ---------------------------------------------------------------
  var start = null, last = null, lastT = 0;
  function tick(now) {
    if (start === null) { start = now; last = now; }
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    var time = (now - start) / 1000;
    var t = time % LOOP;
    if (t < lastT) parts.length = 0;      // new loop
    lastT = t;
    var fade = Math.min(1, t / 0.6) * (1 - smooth(LOOP - 0.9, LOOP, t));
    var M = machAt(t);
    var buffet = Math.exp(-Math.pow((M - 0.992) / 0.02, 2));   // roughest right at the barrier
    var shake = calm ? 0 : buffet * 1.6;
    var baseY = jet.y;
    jet.y = baseY + Math.sin(now / 26) * shake + Math.sin(now / 61) * shake * 0.5;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (CFD.on && CFD.ready) {
      jet.y = baseY;                       // the CFD view holds still
      drawCfd(M, fade);
      drawFlame(t, time, fade);
    } else {
      drawFlow(M, time, fade, buffet);
      ctx.globalAlpha = 1;
      drawFlame(t, time, fade);
      ctx.drawImage(img, jet.x, jet.y, jet.w, jet.h);
      stepVapour(M, t, dt, time, fade);
      drawWaves(M, time, fade);
    }
    jet.y = baseY;

    if (machEl) {
      var txt = M.toFixed(2);
      if (machEl.textContent !== txt) machEl.textContent = txt;
      var reg = M < 1 ? 'Transonic' : 'Supersonic';
      if (regimeEl.textContent !== reg) regimeEl.textContent = reg;
      if (hud) hud.classList.toggle('sonic', M >= 1);
    }
    requestAnimationFrame(tick);
  }

  img.onload = function () {
    makePuff(); measure(); resize();
    requestAnimationFrame(tick);
  };
  img.src = 'talaria-jet-profile.webp';
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage); else window.addEventListener('resize', resize);
})();
