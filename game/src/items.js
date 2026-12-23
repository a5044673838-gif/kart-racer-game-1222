// items.js — glowing item boxes and the four Lantern Bay pickups:
// Turbo Pepper (boost), Oil Slick (drop), Seeker Star (homing) and
// Bubble Shield (blocks one hit). Leaders draw defence, the back of
// the pack draws comebacks, so races stay alive to the last corner.

import { sampleAt } from './track.js';

export const ITEMS = {
  pepper: { name: 'Turbo Pepper', icon: 'pepper', colour: '#e63946' },
  slick: { name: 'Oil Slick', icon: 'slick', colour: '#343a40' },
  star: { name: 'Seeker Star', icon: 'star', colour: '#ffd166' },
  bubble: { name: 'Bubble Shield', icon: 'bubble', colour: '#57c3e8' },
};

// Four boxes across the road at each row the track declares.
export function makeItemBoxes(track) {
  const boxes = [];
  for (const rowIndex of track.boxRows) {
    const at = sampleAt(track, rowIndex);
    for (const side of [-72, -24, 24, 72]) {
      boxes.push({
        x: at.x + at.nx * side, y: at.y + at.ny * side,
        active: true, respawn: 0, phase: boxes.length * 0.7,
      });
    }
  }
  return boxes;
}

export function rollItem(place, rng) {
  const r = rng();
  if (place <= 2) {
    if (r < 0.42) return 'slick';
    if (r < 0.78) return 'bubble';
    return 'pepper';
  }
  if (place <= 5) {
    if (r < 0.34) return 'pepper';
    if (r < 0.58) return 'star';
    if (r < 0.8) return 'bubble';
    return 'slick';
  }
  if (r < 0.42) return 'pepper';
  if (r < 0.82) return 'star';
  return 'bubble';
}

function applyHit(world, victim, source) {
  if (victim.invuln > 0 || victim.spin > 0 || victim.finished) return false;
  if (victim.shield > 0) {
    victim.shield = 0;
    victim.invuln = 1.4;
    world.events.push({ type: 'shieldBlock', kart: victim });
    return true;
  }
  victim.spin = 0.85;
  victim.invuln = 1.8;
  victim.hitFlash = 0.5;
  victim.boost = 0;
  world.events.push({ type: 'hit', kart: victim, source });
  return true;
}

export function useItem(world, kart) {
  if (!kart.item || kart.spin > 0) return;
  const item = kart.item;
  kart.item = null;
  if (item === 'pepper') {
    kart.boost = Math.max(kart.boost, 1.7);
    world.events.push({ type: 'boost', kart, item });
  } else if (item === 'bubble') {
    kart.shield = 7;
    world.events.push({ type: 'shieldUp', kart, item });
  } else if (item === 'slick') {
    world.slicks.push({
      x: kart.x - Math.cos(kart.angle) * 44,
      y: kart.y - Math.sin(kart.angle) * 44,
      owner: kart, age: 0, life: 20,
    });
    world.events.push({ type: 'slickDrop', kart, item });
  } else if (item === 'star') {
    // Lock onto the nearest rival ahead in the standings.
    let target = null, bestGap = Infinity;
    for (const other of world.karts) {
      if (other === kart || other.finished) continue;
      const gap = other.progress - kart.progress;
      if (gap > 2 && gap < bestGap) { bestGap = gap; target = other; }
    }
    world.projectiles.push({
      x: kart.x + Math.cos(kart.angle) * 40,
      y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, speed: 660, owner: kart, target, life: 7,
    });
    world.events.push({ type: 'starLaunch', kart, item });
  }
}

// Advance boxes, roulette timers, homing stars and oil slicks.
export function stepItems(world, dt) {
  for (const box of world.boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of world.karts) {
      if (kart.item || kart.roulette > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 36) {
        box.active = false;
        box.respawn = 4;
        kart.roulette = 0.9;
        kart.pendingItem = rollItem(kart.place, world.rng);
        world.events.push({ type: 'pickup', kart });
        break;
      }
    }
  }

  for (const kart of world.karts) {
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      if (kart.roulette <= 0) {
        kart.item = kart.pendingItem;
        kart.pendingItem = null;
        world.events.push({ type: 'itemReady', kart, item: kart.item });
        if (!kart.isPlayer) {
          kart.aiUseAt = world.time + 0.8 + world.rng() * 2.6;
        }
      }
    }
  }

  for (const star of world.projectiles) {
    star.life -= dt;
    if (star.target && !star.target.finished) {
      const want = Math.atan2(star.target.y - star.y, star.target.x - star.x);
      let diff = want - star.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      star.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
    }
    star.x += Math.cos(star.angle) * star.speed * dt;
    star.y += Math.sin(star.angle) * star.speed * dt;
    for (const kart of world.karts) {
      if (kart === star.owner || kart.finished) continue;
      if (Math.hypot(kart.x - star.x, kart.y - star.y) < 34) {
        if (applyHit(world, kart, star.owner)) star.life = 0;
        break;
      }
    }
  }
  world.projectiles = world.projectiles.filter((s) => s.life > 0);

  for (const slick of world.slicks) {
    slick.age += dt;
    slick.life -= dt;
    for (const kart of world.karts) {
      if (kart.finished) continue;
      if (kart === slick.owner && slick.age < 1.4) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 30) {
        if (applyHit(world, kart, slick.owner)) slick.life = 0;
        break;
      }
    }
  }
  world.slicks = world.slicks.filter((s) => s.life > 0);
}
