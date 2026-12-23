// track.js — the two Lantern Bay circuits: spline centreline, surface
// tests, and a pre-rendered top-down painting of each track (asphalt,
// red-white kerbs, dirt shortcut apron, lanterns, trees, grandstand).
// Everything is drawn with canvas paths; there are no image files.

export const WORLD_W = 2800;
export const WORLD_H = 2000;
export const ROAD_HALF = 108;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TRACK_DEFS = [
  {
    id: 'bay',
    name: 'Lantern Bay Sunset',
    sub: 'Bay loop at dusk - wide sweepers, one tight hairpin',
    theme: 'bay',
    seed: 7101,
    points: [
      [560, 1540], [1150, 1600], [1800, 1600], [2280, 1340],
      [2400, 880], [2080, 590], [1620, 660], [1380, 400],
      [930, 380], [560, 600], [420, 1020], [440, 1400],
    ],
    apron: { x: 2060, y: 1060, rx: 320, ry: 250, rot: -0.5 },
    palette: {
      ground: '#69b455', groundDark: '#57a047', sand: '#f2d492',
      water: '#2e9bc6', waterLight: '#57c3e8', asphalt: '#4a4f5c',
      asphaltLight: '#565c6b', tree: '#2e7d46', treeLight: '#43a35e',
      trunk: '#8a5a33', lantern: '#ffb347',
    },
  },
  {
    id: 'pine',
    name: 'Pine Hollow Night',
    sub: 'Forest night race - kinked straights, lantern-lit bends',
    theme: 'pine',
    seed: 9202,
    points: [
      [620, 1520], [1250, 1580], [1850, 1480], [2280, 1180],
      [2050, 820], [2320, 480], [1800, 340], [1250, 520],
      [900, 340], [520, 560], [430, 1020], [460, 1360],
    ],
    apron: { x: 1880, y: 1010, rx: 300, ry: 230, rot: 0.4 },
    palette: {
      ground: '#2c5d3f', groundDark: '#234e34', sand: '#c9b183',
      water: '#1d4e6b', waterLight: '#2b6f92', asphalt: '#3d4250',
      asphaltLight: '#484e5e', tree: '#17452c', treeLight: '#22633e',
      trunk: '#5d3d22', lantern: '#ffd166',
    },
  },
];

// Closed Catmull-Rom spline through the control points, resampled to
// roughly even spacing so a sample index is a fair unit of progress.
function buildCentreline(points) {
  const raw = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const steps = 60;
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      raw.push({
        x: 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        y: 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      });
    }
  }
  const spacing = 14;
  const samples = [];
  let carry = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    carry += d;
    if (carry >= spacing) { samples.push({ x: b.x, y: b.y }); carry = 0; }
  }
  const m = samples.length;
  for (let i = 0; i < m; i++) {
    const prev = samples[(i - 1 + m) % m];
    const next = samples[(i + 1) % m];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len; samples[i].ty = dy / len;
    samples[i].nx = -samples[i].ty; samples[i].ny = samples[i].tx;
  }
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 6) % m];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    samples[i].curve = Math.atan2(cross, dot); // signed bend ahead
  }
  return samples;
}

export function buildTrack(def) {
  const samples = buildCentreline(def.points);
  // Start line sits on the bottom straight, a little past control point 0.
  let startIndex = 0, best = Infinity;
  samples.forEach((s, i) => {
    const d = Math.hypot(s.x - 1320, s.y - 1605);
    if (d < best) { best = d; startIndex = i; }
  });
  const track = {
    def, samples, startIndex,
    count: samples.length,
    roadHalf: ROAD_HALF,
    boxRows: [0.018, 0.27, 0.52, 0.78].map(
      (f) => (startIndex + Math.floor(f * samples.length)) % samples.length),
    canvas: null,
  };
  track.canvas = paintTrack(track);
  return track;
}

export function sampleAt(track, indexFloat) {
  const m = track.count;
  const i = ((Math.floor(indexFloat) % m) + m) % m;
  const j = (i + 1) % m;
  const f = indexFloat - Math.floor(indexFloat);
  const a = track.samples[i], b = track.samples[j];
  return {
    x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny, curve: a.curve,
  };
}

// Nearest centreline sample, searching a window around the kart's last
// index so progress can never teleport across the infield.
export function nearestIndex(track, x, y, around, window = 46) {
  const m = track.count;
  let bestI = around, bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((around + k) % m) + m) % m;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; bestI = i; }
  }
  return { index: bestI, dist: Math.sqrt(bestD) };
}

function insideApron(track, x, y) {
  const a = track.def.apron;
  const dx = x - a.x, dy = y - a.y;
  const c = Math.cos(-a.rot), s = Math.sin(-a.rot);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return (lx * lx) / (a.rx * a.rx) + (ly * ly) / (a.ry * a.ry) <= 1;
}

// What the kart is driving on: asphalt, kerb, the dirt shortcut apron,
// or slow grass / forest floor.
export function surfaceAt(track, x, y, index) {
  const s = track.samples[index];
  const dist = Math.hypot(x - s.x, y - s.y);
  if (dist <= track.roadHalf - 14) return { kind: 'road', dist };
  if (dist <= track.roadHalf + 16) return { kind: 'kerb', dist };
  if (insideApron(track, x, y)) return { kind: 'dirt', dist };
  return { kind: 'off', dist };
}

// ---- pre-rendered track painting -------------------------------------

function centrelinePath(ctx, track) {
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
}

function blob(ctx, rng, x, y, r, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  const bumps = 9;
  for (let i = 0; i <= bumps; i++) {
    const a = (i / bumps) * Math.PI * 2;
    const rr = r * (0.78 + rng() * 0.4);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.72;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function paintGround(ctx, track, rng) {
  const p = track.def.palette;
  const grad = ctx.createLinearGradient(0, 0, WORLD_W, WORLD_H);
  grad.addColorStop(0, p.ground);
  grad.addColorStop(1, p.groundDark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  for (let i = 0; i < 90; i++) {
    blob(ctx, rng, rng() * WORLD_W, rng() * WORLD_H,
      60 + rng() * 170, i % 3 ? p.groundDark : p.ground);
  }
  if (track.def.theme === 'bay') {
    // Sandy shore and two ponds: this is a bay-side circuit.
    blob(ctx, rng, 1400, 90, 900, p.sand);
    blob(ctx, rng, 1400, 30, 820, p.water);
    blob(ctx, rng, 1400, 10, 640, p.waterLight);
    blob(ctx, rng, 1400, 1010, 330, p.sand);
    blob(ctx, rng, 1400, 1010, 285, p.water);
    blob(ctx, rng, 1360, 970, 180, p.waterLight);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 46; i++) {
      const x = 500 + rng() * 1800, y = rng() * 150;
      ctx.fillRect(x, y, 26 + rng() * 40, 3);
    }
  } else {
    for (let i = 0; i < 26; i++) {
      blob(ctx, rng, rng() * WORLD_W, rng() * WORLD_H,
        40 + rng() * 110, 'rgba(220,235,240,0.16)');
    }
    blob(ctx, rng, 1400, 1000, 300, p.water);
    blob(ctx, rng, 1360, 960, 190, p.waterLight);
  }
}

function paintApron(ctx, track, rng) {
  const a = track.def.apron;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.rot);
  ctx.fillStyle = '#9c7248';
  ctx.beginPath();
  ctx.ellipse(0, 0, a.rx, a.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a67a44';
  for (let i = 0; i < 130; i++) {
    const x = (rng() * 2 - 1) * a.rx * 0.92;
    const y = (rng() * 2 - 1) * a.ry * 0.92;
    ctx.beginPath();
    ctx.arc(x, y, 3 + rng() * 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90,60,30,0.55)';
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.ellipse(0, 0, a.rx - 8, a.ry - 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function paintRoad(ctx, track) {
  const p = track.def.palette;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Kerbs: a wide white band, then red dashes over it.
  centrelinePath(ctx, track);
  ctx.strokeStyle = '#f5f2ea';
  ctx.lineWidth = track.roadHalf * 2 + 34;
  ctx.stroke();
  centrelinePath(ctx, track);
  ctx.strokeStyle = '#d63a2f';
  ctx.lineWidth = track.roadHalf * 2 + 34;
  ctx.setLineDash([46, 46]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt with a lighter racing surface.
  centrelinePath(ctx, track);
  ctx.strokeStyle = p.asphalt;
  ctx.lineWidth = track.roadHalf * 2;
  ctx.stroke();
  centrelinePath(ctx, track);
  ctx.strokeStyle = p.asphaltLight;
  ctx.lineWidth = track.roadHalf * 2 - 44;
  ctx.stroke();
  // Edge lines and centre dashes.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const x = s.x + s.nx * side * (track.roadHalf - 12);
      const y = s.y + s.ny * side * (track.roadHalf - 12);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  centrelinePath(ctx, track);
  ctx.strokeStyle = 'rgba(255,214,90,0.75)';
  ctx.lineWidth = 6;
  ctx.setLineDash([34, 40]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function paintStartLine(ctx, track) {
  const s = track.samples[track.startIndex];
  const rows = 4, cols = 12;
  const cellW = (track.roadHalf * 2) / cols, cellH = 17;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#15181f' : '#f7f5ee';
      ctx.fillRect(-cellH * rows / 2 + r * cellH,
        -track.roadHalf + c * cellW, cellH, cellW);
    }
  }
  // Grid slots behind the line: two columns, four rows.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 4;
  for (let row = 0; row < 4; row++) {
    for (const side of [-1, 1]) {
      const gx = -95 - row * 92, gy = side * 52;
      ctx.strokeRect(gx - 34, gy - 26, 68, 52);
    }
  }
  ctx.restore();
}

function clearOfRoad(track, x, y, margin) {
  for (let i = 0; i < track.count; i += 4) {
    const s = track.samples[i];
    if (Math.hypot(s.x - x, s.y - y) < track.roadHalf + margin) return false;
  }
  return true;
}

function paintTree(ctx, track, rng, x, y) {
  const p = track.def.palette;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 10, y + 14, 34, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  if (track.def.theme === 'bay') {
    // Palm: curved trunk and fronds.
    ctx.strokeStyle = p.trunk;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 8, y - 34, x + 20, y - 58);
    ctx.stroke();
    ctx.strokeStyle = p.treeLight;
    ctx.lineWidth = 7;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng() * 0.4;
      ctx.beginPath();
      ctx.moveTo(x + 20, y - 58);
      ctx.quadraticCurveTo(
        x + 20 + Math.cos(a) * 34, y - 58 + Math.sin(a) * 20 - 12,
        x + 20 + Math.cos(a) * 56, y - 58 + Math.sin(a) * 30 + 8);
      ctx.stroke();
    }
  } else {
    // Pine: stacked triangles with a snowy tip.
    ctx.fillStyle = p.trunk;
    ctx.fillRect(x - 5, y - 8, 10, 20);
    for (let tier = 0; tier < 3; tier++) {
      const w = 58 - tier * 14, top = y - 96 + tier * 30;
      ctx.fillStyle = tier % 2 ? p.tree : p.treeLight;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x - w / 2, top + 52);
      ctx.lineTo(x + w / 2, top + 52);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,248,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(x, y - 96);
    ctx.lineTo(x - 9, y - 76);
    ctx.lineTo(x + 9, y - 76);
    ctx.closePath();
    ctx.fill();
  }
}

function paintLanterns(ctx, track) {
  const p = track.def.palette;
  for (let i = 0; i < track.count; i += 26) {
    const s = track.samples[i];
    const side = (i / 26) % 2 ? 1 : -1;
    const x = s.x + s.nx * side * (track.roadHalf + 42);
    const y = s.y + s.ny * side * (track.roadHalf + 42);
    const glow = ctx.createRadialGradient(x, y - 26, 2, x, y - 26, 52);
    glow.addColorStop(0, 'rgba(255,190,90,0.75)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y - 26, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a2c1c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x, y - 30);
    ctx.stroke();
    ctx.fillStyle = p.lantern;
    ctx.beginPath();
    ctx.ellipse(x, y - 38, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(x - 8, y - 55, 16, 6);
    ctx.fillRect(x - 8, y - 27, 16, 5);
  }
}

function paintTyreStacks(ctx, track) {
  const colours = ['#e8e4da', '#d63a2f', '#2b6cb0', '#f0b429'];
  for (let i = 0; i < track.count; i += 10) {
    const s = track.samples[i];
    if (Math.abs(s.curve) < 0.16) continue;
    const side = s.curve > 0 ? -1 : 1; // outside of the bend
    const x = s.x + s.nx * side * (track.roadHalf + 30);
    const y = s.y + s.ny * side * (track.roadHalf + 30);
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = colours[(i / 10 + k) % colours.length];
      ctx.beginPath();
      ctx.arc(x + (k - 1) * 17, y + (k % 2) * 8, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22262f';
      ctx.beginPath();
      ctx.arc(x + (k - 1) * 17, y + (k % 2) * 8, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintGrandstand(ctx, track, rng) {
  const s = track.samples[track.startIndex];
  const x = s.x - 120, y = s.y + track.roadHalf + 120;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(-230, 46, 480, 26);
  ctx.fillStyle = '#8d99ae';
  ctx.fillRect(-240, -52, 480, 104);
  const crowd = ['#e63946', '#f0b429', '#2a9d8f', '#4361ee', '#f4f1de', '#e76f51'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-228 + i * 11 + rng() * 5, -40 + row * 19, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(-258, -58);
  ctx.lineTo(258, -58);
  ctx.lineTo(228, -96);
  ctx.lineTo(-228, -96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff7e0';
  ctx.font = 'bold 30px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LANTERN BAY GP', 0, -66);
  ctx.restore();
}

function paintTrack(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(track.def.seed);
  paintGround(ctx, track, rng);
  paintApron(ctx, track, rng);
  paintRoad(ctx, track);
  paintStartLine(ctx, track);
  paintTyreStacks(ctx, track);
  paintLanterns(ctx, track);
  let planted = 0, guard = 0;
  while (planted < 150 && guard++ < 2600) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 60 + rng() * (WORLD_H - 120);
    if (!clearOfRoad(track, x, y, 66)) continue;
    if (insideApron(track, x, y)) continue;
    paintTree(ctx, track, rng, x, y);
    planted++;
  }
  paintGrandstand(ctx, track, rng);
  return canvas;
}
