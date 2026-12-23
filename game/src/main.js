// main.js — Lantern Bay Kart GP game loop: title and track select,
// countdown, the 3-lap race against seven rivals, finish podium,
// keyboard + mouse input, particles, and the deterministic ?shot=
// scenes used for the entry screenshots.

import { TRACK_DEFS, buildTrack, sampleAt, mulberry32 } from './track.js';
import {
  RACERS, TOTAL_LAPS, createKart, placeOnGrid, stepKart,
  aiDrive, collideKarts, rankKarts,
} from './karts.js';
import { makeItemBoxes, useItem, stepItems, ITEMS } from './items.js';
import {
  VIEW_W, VIEW_H, drawWorld, drawHud, drawCountdown, drawTitle,
  drawHelp, drawFinish, drawPaused, ordinal,
} from './render.js';
import { KartAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new KartAudio();
const tracks = TRACK_DEFS.map((def) => buildTrack(def));

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7);

const world = {
  state: 'title',
  track: tracks[0],
  selectedTrack: 0,
  karts: RACERS.map((def, i) => createKart(def, i === 0)),
  boxes: [],
  projectiles: [],
  slicks: [],
  particles: [],
  events: [],
  rng: mulberry32(seed),
  time: 0,
  raceClock: 0,
  countdown: 0,
  lastBeep: 9,
  toast: '',
  toastT: 0,
  help: false,
  paused: false,
  muted: false,
  cam: { x: 1400, y: 1000, scale: 0.62 },
  standings: [],
};
world.player = world.karts[0];
world.standings = rankKarts(world.karts);

const keys = new Set();
let mouseSteer = 0;

function toast(text, seconds = 2.4) {
  world.toast = text;
  world.toastT = seconds;
}

function startRace(trackIndex) {
  world.selectedTrack = trackIndex;
  world.track = tracks[trackIndex];
  world.karts.forEach((kart, i) => {
    const fresh = createKart(RACERS[i], i === 0);
    Object.assign(kart, fresh);
    kart.aiOffset = (world.rng() * 2 - 1) * 46;
  });
  world.player = world.karts[0];
  placeOnGrid(world.karts, world.track);
  world.boxes = makeItemBoxes(world.track);
  world.projectiles = [];
  world.slicks = [];
  world.particles = [];
  world.events = [];
  world.raceClock = 0;
  world.countdown = 3.55;
  world.lastBeep = 9;
  world.state = 'countdown';
  world.paused = false;
  world.help = false;
  world.standings = rankKarts(world.karts);
  snapCameraToPlayer(0.72);
  toast(`${world.track.def.name} - get ready`, 2.2);
}

function snapCameraToPlayer(scale) {
  world.cam.x = world.player.x;
  world.cam.y = world.player.y;
  if (scale) world.cam.scale = scale;
}

function playerInput() {
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0) + mouseSteer,
    throttle: keys.has('ArrowUp') || keys.has('KeyW'),
    brake: keys.has('ArrowDown') || keys.has('KeyS'),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

function spawnParticle(p) {
  if (world.particles.length < 700) world.particles.push(p);
}

function burst(x, y, colour, count, speed, size, life, shape = 'dot') {
  for (let i = 0; i < count; i++) {
    const a = world.rng() * Math.PI * 2;
    const v = speed * (0.35 + world.rng() * 0.85);
    spawnParticle({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.6 + world.rng() * 0.7), maxLife: life,
      size: size * (0.6 + world.rng() * 0.8), colour, shape,
      rot: world.rng() * Math.PI,
    });
  }
}

function confetti(x, y, count) {
  const colours = ['#e63946', '#f0b429', '#12b5a5', '#4361ee', '#ef6fb0', '#ffd166'];
  for (let i = 0; i < count; i++) {
    spawnParticle({
      x: x + (world.rng() * 2 - 1) * 260,
      y: y - 160 - world.rng() * 160,
      vx: (world.rng() * 2 - 1) * 70,
      vy: 60 + world.rng() * 130,
      life: 2.6 + world.rng() * 1.6, maxLife: 4,
      size: 9 + world.rng() * 8,
      colour: colours[i % colours.length], shape: 'rect',
      rot: world.rng() * Math.PI,
    });
  }
}

function handleEvents() {
  for (const ev of world.events) {
    const mine = ev.kart === world.player;
    if (ev.type === 'pickup' && mine) audio.pickup();
    if (ev.type === 'itemReady' && mine) {
      toast(`${ITEMS[ev.item].name}! Press Space to use`, 2.2);
    }
    if (ev.type === 'boost') {
      burst(ev.kart.x, ev.kart.y, '#ff9f1c', 16, 160, 6, 0.5);
      if (mine) { audio.boost(); toast('Turbo Pepper boost!', 1.6); }
    }
    if (ev.type === 'driftBoost' && mine) audio.boost();
    if (ev.type === 'shieldUp') {
      if (mine) { audio.shield(); toast('Bubble Shield up', 1.6); }
    }
    if (ev.type === 'shieldBlock') {
      burst(ev.kart.x, ev.kart.y, '#9fdcff', 20, 200, 5, 0.55);
      if (mine) { audio.shield(); toast('Shield blocked the hit!', 2); }
    }
    if (ev.type === 'hit') {
      burst(ev.kart.x, ev.kart.y, '#ffd166', 24, 240, 6, 0.65);
      if (mine) { audio.hit(); toast('Spun out! Back on it', 2); }
      else if (ev.source === world.player) {
        audio.hit();
        toast(`${ev.kart.name} spun out!`, 2);
      }
    }
    if (ev.type === 'starLaunch') {
      if (mine) { audio.launch(); toast('Seeker Star away!', 1.8); }
    }
    if (ev.type === 'slickDrop' && mine) toast('Oil Slick dropped', 1.5);
  }
  world.events = [];
}

function emitKartParticles(dt) {
  for (const kart of world.karts) {
    const backX = kart.x - Math.cos(kart.angle) * 24;
    const backY = kart.y - Math.sin(kart.angle) * 24;
    if (kart.drifting && kart.speedF > 180) {
      const colour = kart.driftCharge > 1.55 ? '#c77dff'
        : kart.driftCharge > 0.85 ? '#ff9f1c' : '#4cc9f0';
      for (let i = 0; i < 3; i++) {
        spawnParticle({
          x: backX + (world.rng() * 2 - 1) * 14,
          y: backY + (world.rng() * 2 - 1) * 14,
          vx: -kart.vx * 0.25 + (world.rng() * 2 - 1) * 90,
          vy: -kart.vy * 0.25 + (world.rng() * 2 - 1) * 90,
          life: 0.34, maxLife: 0.34, size: 4.6, colour, shape: 'dot',
        });
      }
    }
    if (kart.boost > 0 && kart.speedF > 200) {
      spawnParticle({
        x: backX, y: backY,
        vx: -kart.vx * 0.4, vy: -kart.vy * 0.4,
        life: 0.3, maxLife: 0.3, size: 7, colour: '#ffb347', shape: 'dot',
      });
    }
    if ((kart.surface === 'off' || kart.surface === 'dirt')
      && Math.abs(kart.speedF) > 150 && world.rng() < dt * 22) {
      spawnParticle({
        x: backX, y: backY,
        vx: (world.rng() * 2 - 1) * 60, vy: (world.rng() * 2 - 1) * 60 - 30,
        life: 0.7, maxLife: 0.7, size: 8,
        colour: kart.surface === 'dirt' ? '#c49a63' : '#7fae5f',
        shape: 'dot',
      });
    }
  }
  for (const star of world.projectiles) {
    spawnParticle({
      x: star.x, y: star.y, vx: 0, vy: 0,
      life: 0.4, maxLife: 0.4, size: 6, colour: '#ffe29a', shape: 'dot',
    });
  }
}

function stepParticles(dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.shape === 'rect') {
      p.vy += 55 * dt;
      p.rot += dt * 4;
    } else {
      p.vx *= Math.max(0, 1 - dt * 2.4);
      p.vy *= Math.max(0, 1 - dt * 2.4);
    }
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

function updateRace(dt) {
  world.raceClock += dt;
  const player = world.player;
  const prevLap = player.lap;
  const input = playerInput();
  input.steer = Math.max(-1, Math.min(1, input.steer));
  stepKart(player, input, world.track, dt, world.events);
  for (const kart of world.karts) {
    if (kart.isPlayer) continue;
    const ai = aiDrive(kart, world.track, world.time, player.progress,
      world.slicks);
    stepKart(kart, ai, world.track, dt, world.events);
    if (kart.item && world.time >= kart.aiUseAt && kart.spin <= 0) {
      // Rivals spend items with intent, not on a blind timer: stars
      // need a target in range, slicks need a chaser, peppers a straight.
      const gapAhead = Math.min(...world.karts
        .filter((o) => o !== kart && !o.finished)
        .map((o) => o.progress - kart.progress)
        .filter((g) => g > 0), Infinity);
      const gapBehind = Math.min(...world.karts
        .filter((o) => o !== kart && !o.finished)
        .map((o) => kart.progress - o.progress)
        .filter((g) => g > 0), Infinity);
      const bend = Math.abs(
        sampleAt(world.track, kart.index + 16).curve);
      const ripe = kart.item === 'bubble'
        || (kart.item === 'star' && gapAhead < 70)
        || (kart.item === 'slick' && gapBehind < 46)
        || (kart.item === 'pepper' && bend < 0.18);
      if (ripe || world.time > kart.aiUseAt + 6) useItem(world, kart);
    }
  }
  collideKarts(world.karts);
  stepItems(world, dt);
  const tangent = world.track.samples[player.index];
  world.wrongWay = player.speedF > 90
    && (Math.cos(player.angle) * tangent.tx
      + Math.sin(player.angle) * tangent.ty) < -0.45;
  emitKartParticles(dt);
  world.standings = rankKarts(world.karts);

  for (const kart of world.karts) {
    if (!kart.finished && kart.progress >= TOTAL_LAPS * world.track.count) {
      kart.finished = true;
      kart.finishTime = world.raceClock;
      world.standings = rankKarts(world.karts);
      if (kart.isPlayer) {
        world.state = 'finish';
        audio.fanfare();
        confetti(player.x, player.y, 150);
        toast(player.place === 1 ? 'You cross first!' : 'Chequered flag', 3);
      } else if (kart.place === 1) {
        toast(`${kart.name} takes the flag`, 2.6);
      }
    }
  }
  if (player.lap > prevLap && !player.finished) {
    audio.lap();
    toast(player.lap === TOTAL_LAPS
      ? 'Final lap!' : `Lap ${player.lap} of ${TOTAL_LAPS}`, 2.2);
  }
  // Camera follows with a little look-ahead; boosts pull it back.
  const lookX = player.x + player.vx * 0.34;
  const lookY = player.y + player.vy * 0.34;
  const k = 1 - Math.exp(-dt * 4.2);
  world.cam.x += (lookX - world.cam.x) * k;
  world.cam.y += (lookY - world.cam.y) * k;
  const targetScale = player.boost > 0 ? 0.84 : 0.92;
  world.cam.scale += (targetScale - world.cam.scale) * k;
  audio.engine(player.speedF / 600, player.boost > 0, true);
}

function update(dt) {
  world.time += dt;
  world.toastT = Math.max(0, world.toastT - dt);
  stepParticles(dt);
  if (world.state === 'title') {
    const t = world.time * 0.05;
    world.cam.x = 1400 + Math.cos(t) * 620;
    world.cam.y = 1000 + Math.sin(t * 1.3) * 330;
    world.cam.scale = 0.58;
    world.track = tracks[0];
    audio.engine(0, false, false);
  } else if (world.state === 'countdown') {
    world.countdown -= dt;
    const beep = Math.ceil(world.countdown - 0.55);
    if (beep !== world.lastBeep && beep >= 0 && beep <= 3) {
      world.lastBeep = beep;
      audio.countdown(beep === 0);
    }
    if (world.countdown <= 0) {
      world.state = 'race';
      toast('GO! First across the line after 3 laps', 2.4);
    }
    const k = 1 - Math.exp(-dt * 3);
    world.cam.scale += (0.92 - world.cam.scale) * k;
    audio.engine(playerInput().throttle ? 0.35 : 0.08, false, true);
  } else if (world.state === 'race' && !world.paused && !world.help) {
    updateRace(dt);
  } else if (world.state === 'finish') {
    if (world.rng() < dt * 2.2) confetti(world.player.x, world.player.y, 26);
    audio.engine(0, false, false);
  }
  handleEvents();
}

function render() {
  drawWorld(ctx, world);
  if (world.state === 'title') {
    drawTitle(ctx, world, tracks);
  } else if (world.state === 'finish') {
    drawFinish(ctx, world);
  } else {
    drawHud(ctx, world);
    if (world.state === 'countdown') drawCountdown(ctx, world);
    if (world.paused) drawPaused(ctx);
  }
  if (world.help) drawHelp(ctx);
}

// ---- deterministic screenshot scenes ---------------------------------

function setKartAt(kart, track, indexFloat, lateral, lapsDone, speed) {
  const at = sampleAt(track, indexFloat);
  kart.x = at.x + at.nx * lateral;
  kart.y = at.y + at.ny * lateral;
  kart.angle = Math.atan2(at.ty, at.tx);
  kart.index = ((Math.round(indexFloat) % track.count) + track.count)
    % track.count;
  const rel = ((kart.index - track.startIndex) % track.count
    + track.count) % track.count;
  kart.progress = lapsDone * track.count + rel;
  kart.lap = Math.min(TOTAL_LAPS, lapsDone + 1);
  kart.speedF = speed;
  kart.vx = Math.cos(kart.angle) * speed;
  kart.vy = Math.sin(kart.angle) * speed;
  kart.finished = false;
  kart.item = null;
  kart.roulette = 0;
  kart.shield = 0;
  kart.spin = 0;
  kart.boost = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.slip = 0;
  kart.hitFlash = 0;
}

function setupShot(name) {
  world.rng = mulberry32(seed);
  world.time = 12.4;
  world.toastT = 0;
  const bay = tracks[0];
  const pine = tracks[1];
  if (name === 'grid') {
    world.track = bay;
    placeOnGrid(world.karts, bay);
    world.boxes = makeItemBoxes(bay);
    world.state = 'countdown';
    world.countdown = 3.4;
    world.raceClock = 0;
    const s = bay.samples[bay.startIndex];
    world.cam = { x: s.x - 170, y: s.y - 6, scale: 0.76 };
    toast('Lantern Bay Sunset - 3 laps, 8 karts', 9);
  } else if (name === 'race') {
    world.track = pine;
    const base = pine.startIndex + pine.count * 0.31;
    const slots = [
      [0, -30, 392], [16, 34, 405], [7, -58, 398], [-13, 52, 384],
      [24, -6, 412], [-24, -44, 372], [-34, 30, 364], [-46, -12, 355],
    ];
    world.karts.forEach((kart, i) => {
      setKartAt(kart, pine, base + slots[i][0], slots[i][1], 1, slots[i][2]);
    });
    const player = world.player;
    player.drifting = true;
    player.driftCharge = 1.15;
    player.driftDir = 1;
    player.angle += 0.42;
    player.slip = 0.3;
    world.karts[4].boost = 1.2;
    world.karts[2].shield = 5;
    world.boxes = makeItemBoxes(pine);
    world.state = 'race';
    world.raceClock = 74.6;
    world.cam = { x: player.x + 60, y: player.y - 10, scale: 0.94 };
    toast('Drift sparks orange - release for boost!', 9);
    for (let i = 0; i < 7; i++) emitKartParticles(0.016);
    burst(player.x - 26, player.y + 18, '#ff9f1c', 26, 190, 5.5, 0.5);
    burst(player.x - 10, player.y + 30, '#ffd166', 14, 150, 4.5, 0.45);
    stepParticles(0.06);
  } else if (name === 'items') {
    world.track = bay;
    const base = bay.boxRows[2] - 26;
    const slots = [
      [0, -26, 400], [15, 30, 396], [6, -60, 388], [-12, 48, 380],
      [23, -8, 404], [-22, -40, 368], [-32, 26, 360], [-44, -14, 350],
    ];
    world.karts.forEach((kart, i) => {
      setKartAt(kart, bay, base + slots[i][0], slots[i][1], 1, slots[i][2]);
    });
    const player = world.player;
    player.item = 'star';
    player.shield = 6;
    const victim = world.karts[1];
    victim.spin = 0.6;
    victim.angle += 1.9;
    victim.speedF = 120;
    world.projectiles = [{
      x: player.x + Math.cos(player.angle) * 150,
      y: player.y + Math.sin(player.angle) * 150 - 26,
      angle: player.angle, speed: 660, owner: player,
      target: world.karts[4], life: 5,
    }];
    const slickAt = sampleAt(bay, base - 9);
    world.slicks = [{
      x: slickAt.x + slickAt.nx * 18, y: slickAt.y + slickAt.ny * 18,
      owner: world.karts[3], age: 3, life: 18,
    }];
    world.boxes = makeItemBoxes(bay);
    world.state = 'race';
    world.raceClock = 96.2;
    world.cam = { x: player.x + 90, y: player.y, scale: 0.94 };
    toast('Seeker Star away - Pico spun out!', 9);
    burst(victim.x, victim.y, '#ffd166', 22, 230, 6, 0.6);
    emitKartParticles(0.016);
    stepParticles(0.04);
  } else if (name === 'finish') {
    world.track = bay;
    const near = bay.startIndex;
    const slots = [
      [7, -24, 410], [3, 34, 402], [-2, -52, 396], [-16, 44, 388],
      [-28, -30, 380], [-40, 18, 372], [-52, -44, 364], [-64, 30, 356],
    ];
    world.karts.forEach((kart, i) => {
      setKartAt(kart, bay, near + slots[i][0], slots[i][1], 2, slots[i][2]);
    });
    const player = world.player;
    player.progress = TOTAL_LAPS * bay.count + 7;
    player.finished = true;
    player.finishTime = 187.4;
    player.boost = 0.8;
    world.karts[1].progress = TOTAL_LAPS * bay.count + 3;
    world.karts[1].finished = true;
    world.karts[1].finishTime = 188.1;
    world.karts[2].progress = TOTAL_LAPS * bay.count - 2;
    world.karts[2].finished = true;
    world.karts[2].finishTime = 189.6;
    world.boxes = makeItemBoxes(bay);
    world.state = 'finish';
    world.raceClock = 187.4;
    const s = bay.samples[bay.startIndex];
    world.cam = { x: s.x - 60, y: s.y - 40, scale: 0.78 };
    confetti(player.x, player.y, 170);
    confetti(s.x, s.y - 120, 90);
    stepParticles(0.55);
    stepParticles(0.3);
  }
  world.standings = rankKarts(world.karts);
  if (name === 'grid') {
    // Grid slots already carry places 1..8; keep the player 5th.
    world.standings = rankKarts(world.karts);
  }
  render();
}

// ---- input ------------------------------------------------------------

window.addEventListener('keydown', (ev) => {
  audio.unlock();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']
    .includes(ev.code)) ev.preventDefault();
  if (ev.repeat) return;
  keys.add(ev.code);
  if (ev.code === 'KeyM') {
    world.muted = audio.toggleMute();
    toast(world.muted ? 'Sound off' : 'Sound on', 1.4);
  }
  if (ev.code === 'KeyH') world.help = !world.help;
  if (world.state === 'title') {
    if (ev.code === 'Digit1') world.selectedTrack = 0;
    if (ev.code === 'Digit2') world.selectedTrack = 1;
    if (ev.code === 'ArrowLeft' || ev.code === 'ArrowRight') {
      world.selectedTrack = 1 - world.selectedTrack;
    }
    if (ev.code === 'Enter' || ev.code === 'Space') {
      startRace(world.selectedTrack);
    }
    return;
  }
  if (ev.code === 'KeyP' && world.state === 'race') {
    world.paused = !world.paused;
  }
  if (ev.code === 'KeyR') startRace(world.selectedTrack);
  if (ev.code === 'KeyT') {
    world.state = 'title';
    world.paused = false;
    world.help = false;
  }
  if ((ev.code === 'Space' || ev.code === 'KeyE')
    && world.state === 'race' && !world.paused) {
    useItem(world, world.player);
    handleEvents();
  }
  if (ev.code === 'Enter' && world.state === 'finish') {
    startRace(world.selectedTrack);
  }
});
window.addEventListener('keyup', (ev) => keys.delete(ev.code));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointerdown', (ev) => {
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) / rect.width * VIEW_W;
  const y = (ev.clientY - rect.top) / rect.height * VIEW_H;
  if (world.state === 'title') {
    if (y > 232 && y < 484) {
      const picked = x < VIEW_W / 2 ? 0 : 1;
      if (picked === world.selectedTrack) startRace(picked);
      else world.selectedTrack = picked;
    }
    return;
  }
  if (world.state === 'finish') { startRace(world.selectedTrack); return; }
  if (world.paused) { world.paused = false; return; }
  if (world.state === 'race') {
    useItem(world, world.player);
    handleEvents();
  }
});
canvas.addEventListener('pointermove', (ev) => {
  // Holding the mouse and sliding left/right also steers.
  if (!ev.buttons) { mouseSteer = 0; return; }
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) / rect.width;
  mouseSteer = Math.max(-0.7, Math.min(0.7, (x - 0.5) * 1.6));
});
canvas.addEventListener('pointerup', () => { mouseSteer = 0; });

if (shotName) {
  setupShot(shotName);
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
