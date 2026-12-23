/* Hero background: three robots explore an unknown map by flying to the nearest
   unexplored frontier, and mark the targets they find. Drawn in the site palette. */
(function () {
  var cv = document.getElementById('explore');
  if (!cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var hero = document.querySelector('.hero');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var css = getComputedStyle(document.documentElement);
  function col(n, f) { return (css.getPropertyValue(n) || f).trim(); }
  var COLORS = [col('--accent', '#5fd9ff'), col('--accent-2', '#ff6b6b'), col('--accent-3', '#6ff0d2')];
  var WALL = col('--accent', '#5fd9ff'), INK = col('--muted', '#a9cdd2');

  var CELL = 22, R = 5, SPEED = 5.5; // px per cell, sensing radius (cells), cells per second
  var W, H, cols, rows, wall, known, targets, bots, done, fade, dpr;

  function idx(x, y) { return y * cols + x; }
  function inside(x, y) { return x >= 0 && y >= 0 && x < cols && y < rows; }

  function build() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = hero.offsetHeight + 40;
    cv.style.height = H + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(W / CELL); rows = Math.ceil(H / CELL);
    wall = new Uint8Array(cols * rows); known = new Uint8Array(cols * rows);
    // corridors and rooms: a border, then random wall segments with gaps
    var x, y, i;
    for (x = 0; x < cols; x++) { wall[idx(x, 0)] = wall[idx(x, rows - 1)] = 1; }
    for (y = 0; y < rows; y++) { wall[idx(0, y)] = wall[idx(cols - 1, y)] = 1; }
    var segs = Math.round(cols * rows / 55);
    for (i = 0; i < segs; i++) {
      var horiz = Math.random() < 0.5, len = 3 + Math.floor(Math.random() * 7);
      x = 2 + Math.floor(Math.random() * (cols - 4)); y = 2 + Math.floor(Math.random() * (rows - 4));
      var gap = Math.floor(Math.random() * len);
      for (var k = 0; k < len; k++) {
        var xx = horiz ? x + k : x, yy = horiz ? y : y + k;
        if (k !== gap && inside(xx, yy)) wall[idx(xx, yy)] = 1;
      }
    }
    targets = [];
    for (i = 0; i < Math.max(4, Math.round(cols / 9)); i++) {
      var c = freeCell(); targets.push({ x: c[0], y: c[1], seen: 0 });
    }
    bots = [];
    for (i = 0; i < 3; i++) {
      var s = freeCell(i === 0 ? 0.12 : i === 1 ? 0.5 : 0.88);
      bots.push({ x: s[0], y: s[1], path: [], trail: [], goal: -1, color: COLORS[i] });
    }
    done = 0; fade = 1;
    bots.forEach(sense);
  }

  function freeCell(fx) {
    for (var n = 0; n < 400; n++) {
      var x = fx === undefined ? 1 + Math.floor(Math.random() * (cols - 2))
        : Math.max(1, Math.min(cols - 2, Math.round(fx * cols + (Math.random() - 0.5) * 6)));
      var y = 1 + Math.floor(Math.random() * (rows - 2));
      if (!wall[idx(x, y)]) return [x, y];
    }
    return [1, 1];
  }

  // reveal cells in line of sight within the sensing radius
  function sense(b) {
    var cx = Math.round(b.x), cy = Math.round(b.y);
    for (var a = 0; a < 72; a++) {
      var dx = Math.cos(a * Math.PI / 36), dy = Math.sin(a * Math.PI / 36);
      for (var r = 0; r <= R; r += 0.5) {
        var x = Math.round(cx + dx * r), y = Math.round(cy + dy * r);
        if (!inside(x, y)) break;
        known[idx(x, y)] = 1;
        if (wall[idx(x, y)]) break;
      }
    }
    targets.forEach(function (t) { if (!t.seen && known[idx(t.x, t.y)]) t.seen = 0.01; });
  }

  function isFrontier(x, y) {
    if (!known[idx(x, y)] || wall[idx(x, y)]) return false;
    return (inside(x + 1, y) && !known[idx(x + 1, y)]) || (inside(x - 1, y) && !known[idx(x - 1, y)]) ||
      (inside(x, y + 1) && !known[idx(x, y + 1)]) || (inside(x, y - 1) && !known[idx(x, y - 1)]);
  }

  // breadth-first search over known free cells to the nearest frontier no other robot is heading for
  function plan(b) {
    var sx = Math.round(b.x), sy = Math.round(b.y), start = idx(sx, sy);
    var prev = new Int32Array(cols * rows).fill(-1), q = [start], head = 0, taken = {};
    bots.forEach(function (o) { if (o !== b && o.goal >= 0) taken[o.goal] = 1; });
    prev[start] = start;
    while (head < q.length) {
      var c = q[head++], x = c % cols, y = (c / cols) | 0;
      if (c !== start && isFrontier(x, y) && !near(taken, x, y)) {
        var path = [];
        for (var p = c; p !== start; p = prev[p]) path.push(p);
        b.path = path.reverse(); b.goal = c; return;
      }
      var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var i = 0; i < 4; i++) {
        var nx = x + nb[i][0], ny = y + nb[i][1];
        if (!inside(nx, ny)) continue;
        var n = idx(nx, ny);
        if (prev[n] < 0 && known[n] && !wall[n]) { prev[n] = c; q.push(n); }
      }
    }
    b.goal = -1; b.path = [];
  }
  function near(taken, x, y) {
    for (var k in taken) {
      var tx = k % cols, ty = (k / cols) | 0;
      if (Math.abs(tx - x) + Math.abs(ty - y) < 6) return true;
    }
    return false;
  }

  function step(dt) {
    var idle = 0;
    bots.forEach(function (b) {
      if (!b.path.length) { plan(b); if (!b.path.length) { idle++; return; } }
      var move = SPEED * dt;
      while (move > 0 && b.path.length) {
        var n = b.path[0], tx = n % cols, ty = (n / cols) | 0;
        var dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
        if (d <= move) { b.x = tx; b.y = ty; b.path.shift(); move -= d; sense(b); }
        else { b.x += dx / d * move; b.y += dy / d * move; move = 0; }
      }
      b.trail.push([b.x, b.y]); if (b.trail.length > 90) b.trail.shift();
    });
    targets.forEach(function (t) { if (t.seen && t.seen < 1) t.seen = Math.min(1, t.seen + dt * 2); });
    if (idle === bots.length) { done += dt; if (done > 2.5) { fade -= dt * 0.8; if (fade <= 0) build(); } }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = Math.max(0, fade);
    var x, y, h = CELL / 2;
    for (y = 0; y < rows; y++) for (x = 0; x < cols; x++) {
      if (!known[idx(x, y)]) continue;
      if (wall[idx(x, y)]) {
        ctx.fillStyle = WALL; ctx.globalAlpha = 0.20 * fade;
        ctx.fillRect(x * CELL + 2, y * CELL + 2, CELL - 4, CELL - 4);
      } else if (isFrontier(x, y)) {
        ctx.fillStyle = COLORS[2]; ctx.globalAlpha = 0.55 * fade;
        ctx.fillRect(x * CELL + h - 2, y * CELL + h - 2, 4, 4);
      } else {
        ctx.fillStyle = INK; ctx.globalAlpha = 0.13 * fade;
        ctx.fillRect(x * CELL + h - 1, y * CELL + h - 1, 2, 2);
      }
    }
    targets.forEach(function (t) {
      if (!t.seen) return;
      var s = CELL * (0.9 + (1 - t.seen) * 1.2), cx = t.x * CELL + h, cy = t.y * CELL + h, c = s * 0.45;
      ctx.globalAlpha = 0.85 * t.seen * fade; ctx.strokeStyle = COLORS[1]; ctx.lineWidth = 1.6;
      ctx.beginPath();
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) {
        ctx.moveTo(cx + k[0] * s, cy + k[1] * (s - c)); ctx.lineTo(cx + k[0] * s, cy + k[1] * s); ctx.lineTo(cx + k[0] * (s - c), cy + k[1] * s);
      });
      ctx.stroke();
      ctx.fillStyle = COLORS[1]; ctx.fillRect(cx - 2.5, cy - 2.5, 5, 5);
    });
    bots.forEach(function (b) {
      var px = b.x * CELL + h, py = b.y * CELL + h, i;
      ctx.strokeStyle = b.color; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      for (i = 1; i < b.trail.length; i++) {
        ctx.globalAlpha = 0.55 * (i / b.trail.length) * fade;
        ctx.beginPath();
        ctx.moveTo(b.trail[i - 1][0] * CELL + h, b.trail[i - 1][1] * CELL + h);
        ctx.lineTo(b.trail[i][0] * CELL + h, b.trail[i][1] * CELL + h); ctx.stroke();
      }
      ctx.globalAlpha = 0.07 * fade; ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(px, py, R * CELL, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 0.22 * fade; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(px, py, R * CELL, 0, 6.2832); ctx.stroke();
      ctx.globalAlpha = fade; ctx.shadowColor = b.color; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(px, py, 4.5, 0, 6.2832); ctx.fill(); ctx.shadowBlur = 0;
    });
    ctx.globalAlpha = 1;
  }

  var last = 0, visible = true, raf = 0;
  function frame(t) {
    raf = 0;
    var dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    step(dt); draw();
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !still) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  build();
  if (still) { for (var i = 0; i < 900; i++) step(0.05); fade = 1; draw(); } // one explored frame, no motion
  else start();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) start(); }).observe(cv);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });
  var rz; window.addEventListener('resize', function () {
    clearTimeout(rz); rz = setTimeout(function () { if (cv.clientWidth !== W) { build(); if (still) draw(); } }, 200);
  });
})();
