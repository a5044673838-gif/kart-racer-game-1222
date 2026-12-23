// karts.js — the eight racers: arcade kart physics (grip, drift charge,
// boost, one clean spin when hit) and the rival AI that picks a racing
// line, brakes for bends, drifts the hairpins and uses its items.

import { nearestIndex, sampleAt, surfaceAt } from './track.js';

export const RACERS = [
  { name: 'You', colour: '#12b5a5', accent: '#f0b429', skill: 1.0 },
  { name: 'Pico', colour: '#e63946', accent: '#ffffff', skill: 0.985 },
  { name: 'Suki', colour: '#ef6fb0', accent: '#5b2a86', skill: 0.975 },
  { name: 'Otto', colour: '#4361ee', accent: '#ffd166', skill: 0.965 },
  { name: 'Bramble', colour: '#43a35e', accent: '#f4f1de', skill: 0.955 },
  { name: 'Wren', colour: '#f4842c', accent: '#173f5f', skill: 0.945 },
  { name: 'Miso', colour: '#8e5bd6', accent: '#ffe45e', skill: 0.935 },
  { name: 'Jago', colour: '#e8c832', accent: '#22262f', skill: 0.925 },
];

export const TOTAL_LAPS = 3;

export function createKart(def, isPlayer) {
  return {
    name: def.name, colour: def.colour, accent: def.accent,
    skill: def.skill, isPlayer,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speedF: 0, slip: 0,
    index: 0, progress: 0, lap: 1, place: 8,
    finished: false, finishTime: 0, raceTime: 0,
    item: null, roulette: 0, shield: 0, spin: 0, invuln: 0,
    boost: 0, drifting: false, driftCharge: 0, driftDir: 0,
    surface: 'road', aiOffset: 0, aiWander: 0, aiUseAt: 0,
    wheelSpin: 0, hitFlash: 0,
  };
}

// Place the field on the painted grid: two columns behind the line,
// pole position front-left, the player starting 5th with work to do.
export function placeOnGrid(karts, track) {
  const order = [1, 2, 3, 4, 0, 5, 6, 7]; // kart indices by grid slot
  order.forEach((kartIdx, slot) => {
    const kart = karts[kartIdx];
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 95 + row * 92;
    const at = sampleAt(track, track.startIndex - back / 14);
    kart.x = at.x + at.nx * side * 52;
    kart.y = at.y + at.ny * side * 52;
    kart.angle = Math.atan2(at.ty, at.tx);
    kart.vx = 0; kart.vy = 0; kart.speedF = 0;
    kart.index = ((track.startIndex - Math.round(back / 14)) % track.count
      + track.count) % track.count;
    kart.progress = -back / 14;
    kart.lap = 1;
    kart.finished = false;
    kart.item = null; kart.roulette = 0; kart.shield = 0;
    kart.spin = 0; kart.boost = 0; kart.driftCharge = 0;
    kart.drifting = false; kart.place = slot + 1;
  });
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const SURFACE = {
  road: { top: 438, grip: 9.5, accel: 560 },
  kerb: { top: 420, grip: 8.0, accel: 520 },
  dirt: { top: 338, grip: 5.2, accel: 430 },
  off: { top: 205, grip: 4.2, accel: 330 },
};

// One physics step. input = { steer -1..1, throttle, brake, drift }.
export function stepKart(kart, input, track, dt, events) {
  const near = nearestIndex(track, kart.x, kart.y, kart.index);
  let delta = near.index - kart.index;
  if (delta < -track.count / 2) delta += track.count;
  if (delta > track.count / 2) delta -= track.count;
  kart.index = near.index;
  if (!kart.finished) kart.progress += delta;
  kart.lap = Math.min(TOTAL_LAPS,
    Math.max(1, Math.floor(kart.progress / track.count) + 1));
  kart.surface = surfaceAt(track, kart.x, kart.y, kart.index).kind;
  const surf = SURFACE[kart.surface];

  kart.invuln = Math.max(0, kart.invuln - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.hitFlash = Math.max(0, kart.hitFlash - dt);
  kart.boost = Math.max(0, kart.boost - dt);

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fSpeed = kart.vx * fx + kart.vy * fy;
  let lSpeed = -kart.vx * fy + kart.vy * fx;

  if (kart.spin > 0) {
    // Hit: exactly one full spin, speed bleeding away, no steering.
    kart.spin -= dt;
    kart.angle += dt * Math.PI * 2 / 0.85;
    fSpeed *= Math.max(0, 1 - dt * 3.2);
    lSpeed *= Math.max(0, 1 - dt * 3.2);
    kart.drifting = false;
    kart.driftCharge = 0;
  } else {
    const speedFactor = Math.min(1, Math.abs(fSpeed) / 150);
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25
      && fSpeed > 235 && kart.surface !== 'off';
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftDir = Math.sign(input.steer);
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      if (!input.drift || fSpeed < 150) {
        // Release: charge tiers pay out as boost (blue, orange, violet).
        if (kart.driftCharge > 1.55) kart.boost = Math.max(kart.boost, 1.15);
        else if (kart.driftCharge > 0.85) kart.boost = Math.max(kart.boost, 0.8);
        else if (kart.driftCharge > 0.4) kart.boost = Math.max(kart.boost, 0.45);
        if (kart.driftCharge > 0.4 && events) events.push({ type: 'driftBoost', kart });
        kart.drifting = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge += dt;
      }
    }
    const turnBase = kart.drifting ? 2.85 : 2.25;
    const steer = kart.drifting
      ? kart.driftDir * (0.72 + 0.28 * Math.abs(input.steer))
      : input.steer;
    kart.angle += steer * turnBase * speedFactor * dt
      * (fSpeed < 0 ? -1 : 1);

    const top = (kart.boost > 0 ? 598 : surf.top * (kart.isPlayer ? 1 : kart.skill));
    if (input.throttle) {
      const push = surf.accel * (kart.boost > 0 ? 1.5 : 1);
      fSpeed += push * dt * (fSpeed < top ? 1 : 0.12);
    }
    if (input.brake) {
      fSpeed -= (fSpeed > 12 ? 620 : 300) * dt;
      fSpeed = Math.max(fSpeed, -128);
    }
    if (!input.throttle && !input.brake) fSpeed *= Math.max(0, 1 - dt * 0.55);
    if (fSpeed > top) fSpeed = Math.max(top, fSpeed - dt * 260);
    if (kart.drifting) fSpeed *= Math.max(0, 1 - dt * 0.16);
  }

  // Grip: lateral velocity dies fast on asphalt, slowly in a drift.
  const grip = kart.drifting ? 2.1 : surf.grip;
  lSpeed *= Math.exp(-grip * dt);
  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fSpeed - nfy * lSpeed;
  kart.vy = nfy * fSpeed + nfx * lSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.x = Math.max(40, Math.min(2760, kart.x));
  kart.y = Math.max(40, Math.min(1960, kart.y));
  kart.speedF = fSpeed;
  kart.slip = Math.atan2(lSpeed, Math.max(60, Math.abs(fSpeed)))
    * (kart.drifting ? 1.6 : 1);
  kart.wheelSpin += fSpeed * dt * 0.06;
  if (!kart.finished) kart.raceTime += dt;
}

// Rival brain: aim at a point up the centreline, offset to a personal
// racing line, lift off for sharp bends, drift the tight ones.
export function aiDrive(kart, track, time, playerProgress, slicks = []) {
  const look = 9 + Math.abs(kart.speedF) * 0.045;
  kart.aiWander = Math.sin(time * 0.35 + kart.skill * 40) * 26;
  const target = sampleAt(track, kart.index + look);
  let offset = kart.aiOffset + kart.aiWander;
  // Swerve around any oil slick sitting on the racing line ahead.
  for (const slick of slicks) {
    const dx = slick.x - kart.x, dy = slick.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 30 && ahead < 190 && Math.abs(side) < 52) {
      offset += side > 0 ? -64 : 64;
    }
  }
  offset = Math.max(-78, Math.min(78, offset));
  const tx = target.x + target.nx * offset;
  const ty = target.y + target.ny * offset;
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = wrapAngle(want - kart.angle);
  const ahead = sampleAt(track, kart.index + 20);
  const bend = Math.abs(ahead.curve);
  // Gentle rubber-banding keeps the pack honest but beatable.
  const gap = (playerProgress - kart.progress) / track.count;
  const pace = 1 + Math.max(-0.035, Math.min(0.045, gap * 0.05));
  const cornerSpeed = (bend > 0.42 ? 265 : bend > 0.26 ? 335 : 460) * pace;
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    throttle: kart.speedF < cornerSpeed + 60,
    brake: kart.speedF > cornerSpeed + 95,
    drift: bend > 0.34 && kart.speedF > 300 && Math.abs(diff) > 0.22,
  };
}

// Soft kart-to-kart bumps: push apart, trade a little speed.
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 46 * 46 || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (46 - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      a.vx -= ux * 26; a.vy -= uy * 26;
      b.vx += ux * 26; b.vy += uy * 26;
    }
  }
}

// Live standings: finished karts by time, the rest by progress.
export function rankKarts(karts) {
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.place = i + 1; });
  return sorted;
}
