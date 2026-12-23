// render.js — everything the player sees: the pre-painted track under a
// following camera, karts with names and drift sparks, item boxes, the
// finish arch, HUD (lap, position, item slot, standings, minimap,
// speedometer), title / help / countdown / podium screens.

import { WORLD_W, WORLD_H } from './track.js';
import { ITEMS } from './items.js';
import { TOTAL_LAPS } from './karts.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14)
    ? 0 : Math.min(n % 10, 4)] || 'th');
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pill(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
}

export function drawItemIcon(ctx, icon, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 2;
  if (icon === 'pepper') {
    ctx.rotate(0.5);
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.7);
    ctx.quadraticCurveTo(s * 0.95, -s * 0.2, s * 0.35, s * 0.95);
    ctx.quadraticCurveTo(0, s * 0.55, -s * 0.4, s * 0.9);
    ctx.quadraticCurveTo(-s * 0.85, -s * 0.25, 0, -s * 0.7);
    ctx.fill();
    ctx.strokeStyle = '#2e7d46';
    ctx.lineWidth = size * 0.14;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.7);
    ctx.quadraticCurveTo(s * 0.3, -s * 1.15, s * 0.62, -s * 1.05);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-s * 0.28, 0, s * 0.16, s * 0.5, 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'slick') {
    ctx.fillStyle = '#23272f';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.25, s * 0.95, s * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7b5ea7';
    ctx.lineWidth = size * 0.09;
    ctx.beginPath();
    ctx.ellipse(-s * 0.2, s * 0.2, s * 0.55, s * 0.3, -0.2, 0.4, 2.6);
    ctx.stroke();
    ctx.fillStyle = '#23272f';
    ctx.beginPath();
    ctx.arc(s * 0.15, -s * 0.55, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'star') {
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#e09f3e';
    ctx.lineWidth = size * 0.07;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? s * 0.48 : s;
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7a4a12';
    ctx.beginPath();
    ctx.arc(-s * 0.22, -s * 0.08, s * 0.09, 0, Math.PI * 2);
    ctx.arc(s * 0.22, -s * 0.08, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'bubble') {
    const grad = ctx.createRadialGradient(-s * 0.35, -s * 0.4, s * 0.1, 0, 0, s);
    grad.addColorStop(0, 'rgba(220,245,255,0.95)');
    grad.addColorStop(0.55, 'rgba(120,200,240,0.45)');
    grad.addColorStop(1, 'rgba(70,150,220,0.75)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dff4ff';
    ctx.lineWidth = size * 0.06;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(-s * 0.38, -s * 0.45, s * 0.2, s * 0.11, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawKartBody(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Soft shadow first, unrotated.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(4, 9, 30, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(kart.angle + kart.slip * 0.55);
  if (kart.boost > 0) {
    const flick = 26 + Math.sin(time * 42 + kart.x) * 9;
    const flame = ctx.createLinearGradient(-24, 0, -24 - flick - 22, 0);
    flame.addColorStop(0, 'rgba(255,240,180,0.95)');
    flame.addColorStop(0.45, 'rgba(255,150,50,0.9)');
    flame.addColorStop(1, 'rgba(230,57,70,0)');
    ctx.fillStyle = flame;
    for (const side of [-9, 9]) {
      ctx.beginPath();
      ctx.moveTo(-24, side - 6);
      ctx.lineTo(-26 - flick - 20, side);
      ctx.lineTo(-24, side + 6);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Wheels.
  ctx.fillStyle = '#1c1f26';
  for (const [wx, wy] of [[17, -19], [17, 19], [-17, -20], [-17, 20]]) {
    roundRect(ctx, wx - 9, wy - 6, 18, 12, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#cfd4dc';
  for (const [wx, wy] of [[17, -19], [17, 19], [-17, -20], [-17, 20]]) {
    ctx.beginPath();
    ctx.arc(wx, wy, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Body: nose, side pods, rear wing.
  ctx.fillStyle = kart.hitFlash > 0 ? '#ffffff' : kart.colour;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(30, -13, 14, -16);
  ctx.lineTo(-16, -17);
  ctx.quadraticCurveTo(-27, -16, -27, -7);
  ctx.lineTo(-27, 7);
  ctx.quadraticCurveTo(-27, 16, -16, 17);
  ctx.lineTo(14, 16);
  ctx.quadraticCurveTo(30, 13, 30, 0);
  ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(26, -8, 12, -9);
  ctx.lineTo(12, 9);
  ctx.quadraticCurveTo(26, 8, 30, 0);
  ctx.fill();
  ctx.fillStyle = kart.colour;
  roundRect(ctx, -34, -21, 10, 42, 4);
  ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.fillRect(-34, -21, 10, 7);
  ctx.fillRect(-34, 14, 10, 7);
  // Cockpit and driver helmet.
  ctx.fillStyle = '#23272f';
  ctx.beginPath();
  ctx.ellipse(-4, 0, 15, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.arc(-5, 0, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.colour;
  ctx.beginPath();
  ctx.arc(-5, 0, 9.5, -0.7, 0.7);
  ctx.lineTo(-5, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(20,24,32,0.85)';
  ctx.beginPath();
  ctx.ellipse(1, 0, 4.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (kart.shield > 0) {
    const pulse = 40 + Math.sin(time * 6) * 3;
    const grad = ctx.createRadialGradient(
      kart.x - 12, kart.y - 14, 6, kart.x, kart.y, pulse);
    grad.addColorStop(0, 'rgba(220,245,255,0.10)');
    grad.addColorStop(0.8, 'rgba(120,200,240,0.22)');
    grad.addColorStop(1, 'rgba(120,200,240,0.55)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(kart.x, kart.y, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,240,255,0.8)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  if (kart.spin > 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + (i / 3) * Math.PI * 2;
      drawItemIcon(ctx, 'star',
        kart.x + Math.cos(a) * 26, kart.y - 30 + Math.sin(a) * 7, 17);
    }
  }
  // Name tag; the player gets a bouncing marker instead.
  if (kart.noTag) return;
  ctx.font = 'bold 15px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#f0b429';
    ctx.beginPath();
    ctx.moveTo(kart.x, kart.y - 40 + bob);
    ctx.lineTo(kart.x - 11, kart.y - 58 + bob);
    ctx.lineTo(kart.x + 11, kart.y - 58 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 3;
    ctx.strokeText('YOU', kart.x, kart.y - 64 + bob);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('YOU', kart.x, kart.y - 64 + bob);
  } else {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 3.5;
    ctx.strokeText(kart.name, kart.x, kart.y - 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(kart.name, kart.x, kart.y - 34);
  }
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.2 + box.phase) * 4;
  const spin = Math.sin(time * 2.4 + box.phase) * 0.28;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  glow.addColorStop(0, 'rgba(255,205,80,0.65)');
  glow.addColorStop(1, 'rgba(255,205,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(spin);
  const grad = ctx.createLinearGradient(-20, -20, 20, 20);
  grad.addColorStop(0, '#ffe29a');
  grad.addColorStop(0.5, '#f0b429');
  grad.addColorStop(1, '#d97b16');
  ctx.fillStyle = grad;
  roundRect(ctx, -21, -21, 42, 42, 9);
  ctx.fill();
  ctx.strokeStyle = '#fff3cf';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#7a3c08';
  ctx.font = 'bold 30px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

function drawFinishArch(ctx, track) {
  const s = track.samples[track.startIndex];
  const span = track.roadHalf + 34;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#374151';
    ctx.fillRect(-7, side * span - 7, 14, 14);
    ctx.fillStyle = '#f0b429';
    ctx.beginPath();
    ctx.arc(0, side * span, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#173f5f';
  roundRect(ctx, -19, -span, 38, span * 2, 9);
  ctx.fill();
  ctx.strokeStyle = '#f0b429';
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? '#15181f' : '#f7f5ee';
    ctx.fillRect(-19, -span + i * (span * 2 / 14), 7, span * 2 / 14);
    ctx.fillStyle = i % 2 ? '#f7f5ee' : '#15181f';
    ctx.fillRect(12, -span + i * (span * 2 / 14), 7, span * 2 / 14);
  }
  ctx.save();
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LANTERN BAY GP', 0, 1);
  ctx.restore();
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

export function drawWorld(ctx, world) {
  const { cam, track } = world;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = track.def.theme === 'bay' ? '#57a047' : '#1d3325';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.setTransform(cam.scale, 0, 0, cam.scale,
    VIEW_W / 2 - cam.x * cam.scale, VIEW_H / 2 - cam.y * cam.scale);
  ctx.drawImage(track.canvas, 0, 0);

  for (const slick of world.slicks) {
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(24,26,34,0.92)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 19, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,110,220,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(-4, -3, 19, 11, 0.4, 0.5, 2.8);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90,200,230,0.7)';
    ctx.beginPath();
    ctx.ellipse(5, 4, 13, 7, 0.4, 3.4, 5.6);
    ctx.stroke();
    ctx.restore();
  }
  for (const box of world.boxes) {
    if (box.active) drawItemBox(ctx, box, world.time);
  }
  drawFinishArch(ctx, track);
  const byY = [...world.karts].sort((a, b) => a.y - b.y);
  for (const kart of byY) drawKartBody(ctx, kart, world.time);
  for (const star of world.projectiles) {
    ctx.save();
    ctx.translate(star.x, star.y);
    ctx.rotate(world.time * 9);
    ctx.restore();
    drawItemIcon(ctx, 'star', star.x, star.y, 40);
  }
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    if (p.shape === 'rect') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

function drawMinimap(ctx, world, x, y, w) {
  const h = w * WORLD_H / WORLD_W;
  ctx.fillStyle = 'rgba(13,20,36,0.72)';
  roundRect(ctx, x - 8, y - 8, w + 16, h + 16, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,180,41,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  world.track.samples.forEach((s, i) => {
    const px = x + (s.x / WORLD_W) * w;
    const py = y + (s.y / WORLD_H) * h;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e4da';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#4a4f5c';
  ctx.lineWidth = 4;
  ctx.stroke();
  for (const kart of world.karts) {
    ctx.fillStyle = kart.colour;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(x + (kart.x / WORLD_W) * w, y + (kart.y / WORLD_H) * h,
      kart.isPlayer ? 6 : 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawHud(ctx, world) {
  const player = world.player;
  ctx.textBaseline = 'alphabetic';
  // Lap and race clock, top left.
  pill(ctx, 22, 20, 216, 56, 'rgba(13,20,36,0.78)');
  ctx.fillStyle = '#f0b429';
  ctx.font = 'bold 15px Trebuchet MS, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 42, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Trebuchet MS, sans-serif';
  ctx.fillText(`${player.lap}/${TOTAL_LAPS}`, 42, 72);
  ctx.font = 'bold 19px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#cdbfa3';
  ctx.fillText(formatTime(world.raceClock), 140, 68);
  // Position, top centre.
  pill(ctx, VIEW_W / 2 - 92, 18, 184, 64, 'rgba(13,20,36,0.78)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f0b429';
  ctx.font = 'bold 14px Trebuchet MS, sans-serif';
  ctx.fillText('POSITION', VIEW_W / 2, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px Trebuchet MS, sans-serif';
  ctx.fillText(`${ordinal(player.place)} / 8`, VIEW_W / 2, 74);
  // Item slot, under the minimap.
  drawMinimap(ctx, world, VIEW_W - 252, 26, 216);
  const slotX = VIEW_W - 252, slotY = 206;
  ctx.fillStyle = 'rgba(13,20,36,0.78)';
  roundRect(ctx, slotX - 8, slotY, 232, 74, 14);
  ctx.fill();
  ctx.strokeStyle = player.item ? '#f0b429' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f0b429';
  ctx.font = 'bold 13px Trebuchet MS, sans-serif';
  ctx.fillText('ITEM  [Space]', slotX + 8, slotY + 22);
  if (player.roulette > 0) {
    const icons = ['pepper', 'star', 'bubble', 'slick'];
    const icon = icons[Math.floor(world.time * 14) % icons.length];
    drawItemIcon(ctx, icon, slotX + 38, slotY + 50, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px Trebuchet MS, sans-serif';
    ctx.fillText('Rolling...', slotX + 68, slotY + 57);
  } else if (player.item) {
    drawItemIcon(ctx, ITEMS[player.item].icon, slotX + 38, slotY + 50, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Trebuchet MS, sans-serif';
    ctx.fillText(ITEMS[player.item].name, slotX + 68, slotY + 57);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 18px Trebuchet MS, sans-serif';
    ctx.fillText('Grab a ? box', slotX + 12, slotY + 56);
  }
  // Live standings, left side.
  const sx = 22, sy = 104;
  ctx.fillStyle = 'rgba(13,20,36,0.66)';
  roundRect(ctx, sx, sy, 196, 8 * 27 + 16, 14);
  ctx.fill();
  world.standings.forEach((kart, i) => {
    const y = sy + 12 + i * 27;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(240,180,41,0.3)';
      roundRect(ctx, sx + 6, y - 3, 184, 25, 8);
      ctx.fill();
    }
    ctx.fillStyle = kart.colour;
    ctx.beginPath();
    ctx.arc(sx + 24, y + 10, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px Trebuchet MS, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${kart.name}${kart.finished ? '  FINISH' : ''}`,
      sx + 42, y + 16);
  });
  // Speedometer, bottom right.
  const cx = VIEW_W - 118, cy = VIEW_H - 96;
  ctx.fillStyle = 'rgba(13,20,36,0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,180,41,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
  const ratio = Math.min(1, Math.abs(player.speedF) / 600);
  ctx.strokeStyle = player.boost > 0 ? '#ff7b39' : '#12b5a5';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, Math.PI * 0.78, Math.PI * 0.78 + ratio * Math.PI * 1.44);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 40px Trebuchet MS, sans-serif';
  ctx.fillText(String(Math.round(Math.abs(player.speedF) * 0.24)), cx, cy + 8);
  ctx.font = 'bold 14px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#cdbfa3';
  ctx.fillText('km/h', cx, cy + 30);
  if (player.drifting) {
    ctx.fillStyle = player.driftCharge > 1.55 ? '#c77dff'
      : player.driftCharge > 0.85 ? '#ff9f1c' : '#4cc9f0';
    ctx.font = 'bold 19px Trebuchet MS, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('DRIFT CHARGING', VIEW_W - 24, cy - 92);
    ctx.textAlign = 'center';
  }
  // Toast line under the position pill.
  if (world.toastT > 0) {
    ctx.globalAlpha = Math.min(1, world.toastT);
    pill(ctx, VIEW_W / 2 - 230, 96, 460, 44, 'rgba(23,63,95,0.88)');
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 23px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(world.toast, VIEW_W / 2, 126);
    ctx.globalAlpha = 1;
  }
  if (world.wrongWay && Math.sin(world.time * 9) > -0.2) {
    ctx.fillStyle = 'rgba(214,58,47,0.92)';
    roundRect(ctx, VIEW_W / 2 - 150, 150, 300, 54, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WRONG WAY!', VIEW_W / 2, 188);
  }
  if (world.muted) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 15px Trebuchet MS, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED [M]', VIEW_W - 24, VIEW_H - 18);
  }
}

export function drawCountdown(ctx, world) {
  const t = world.countdown;
  const label = t > 0.55 ? String(Math.ceil(t - 0.55)) : 'GO!';
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    const lit = t <= 0.55 || Math.ceil(t - 0.55) <= 3 - i;
    ctx.fillStyle = t <= 0.55 ? '#2ecc71' : lit ? '#e63946' : 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 62 + i * 62, 152, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.font = 'bold 104px Trebuchet MS, sans-serif';
  ctx.strokeStyle = 'rgba(10,14,24,0.75)';
  ctx.lineWidth = 12;
  ctx.strokeText(label, VIEW_W / 2, 302);
  ctx.fillStyle = t <= 0.55 ? '#2ecc71' : '#ffffff';
  ctx.fillText(label, VIEW_W / 2, 302);
  ctx.font = 'bold 25px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(10,14,24,0.7)';
  ctx.lineWidth = 6;
  const line = `${world.track.def.name} - ${TOTAL_LAPS} laps, first across the line wins`;
  ctx.strokeText(line, VIEW_W / 2, 350);
  ctx.fillText(line, VIEW_W / 2, 350);
}

function trackOutline(ctx, track, x, y, w) {
  const h = w * WORLD_H / WORLD_W;
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const px = x + (s.x / WORLD_W) * w;
    const py = y + (s.y / WORLD_H) * h;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#f4f1de';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#4a4f5c';
  ctx.lineWidth = 5;
  ctx.stroke();
  return h;
}

export function drawTitle(ctx, world, trackPreviews) {
  ctx.fillStyle = 'rgba(10,16,30,0.58)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 76px Trebuchet MS, sans-serif';
  ctx.strokeStyle = 'rgba(10,14,24,0.8)';
  ctx.lineWidth = 10;
  ctx.strokeText('LANTERN BAY', VIEW_W / 2, 108);
  ctx.fillText('LANTERN BAY', VIEW_W / 2, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px Trebuchet MS, sans-serif';
  ctx.strokeText('KART GP', VIEW_W / 2, 158);
  ctx.fillText('KART GP', VIEW_W / 2, 158);
  ctx.font = 'bold 21px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#f4e9d4';
  ctx.fillText('8 karts - 3 laps - drift boosts, item comebacks, one chequered line',
    VIEW_W / 2, 196);
  trackPreviews.forEach((track, i) => {
    const x = 190 + i * 470, y = 232, w = 400, h = 252;
    const selected = world.selectedTrack === i;
    ctx.fillStyle = selected ? 'rgba(23,63,95,0.94)' : 'rgba(13,20,36,0.85)';
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = selected ? '#f0b429' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = selected ? 5 : 2.5;
    ctx.stroke();
    trackOutline(ctx, track, x + 70, y + 22, 260);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 27px Trebuchet MS, sans-serif';
    ctx.fillText(`${i + 1}. ${track.def.name}`, x + w / 2, y + 228);
    ctx.font = '16px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#cdbfa3';
    ctx.fillText(track.def.sub, x + w / 2, y + h - 12);
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 23px Trebuchet MS, sans-serif';
  ctx.fillText('Click a track (or press 1 / 2), then Enter to race',
    VIEW_W / 2, 548);
  ctx.font = '19px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#f4e9d4';
  ctx.fillText('Drive: Arrows / WASD    Drift: hold Shift in corners, release for boost',
    VIEW_W / 2, 586);
  ctx.fillText('Item: Space or click    Pause: P    Mute: M    Help: H',
    VIEW_W / 2, 616);
  const icons = ['pepper', 'slick', 'star', 'bubble'];
  ctx.textAlign = 'left';
  icons.forEach((icon, i) => {
    const x = 300 + i * 225;
    drawItemIcon(ctx, icon, x, 664, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px Trebuchet MS, sans-serif';
    ctx.fillText(Object.values(ITEMS)[i].name, x + 30, 670);
  });
}

export function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(10,16,30,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(13,20,36,0.95)';
  roundRect(ctx, 300, 92, 680, 536, 20);
  ctx.fill();
  ctx.strokeStyle = '#f0b429';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 36px Trebuchet MS, sans-serif';
  ctx.fillText('How to race', 348, 152);
  const lines = [
    'Arrows / WASD - steer, accelerate, brake and reverse',
    'Shift - drift: hold through a corner, sparks turn blue,',
    '        orange, then violet; release for a bigger boost',
    'Space / E / mouse click - use the item in your slot',
    'Drive through a glowing ? box to roll an item:',
    '        Turbo Pepper boosts, Oil Slick drops behind you,',
    '        Seeker Star hunts the kart ahead, Bubble Shield',
    '        blocks one hit. A hit spins you exactly once.',
    'Grass and forest floor are slow; the dirt apron inside',
    'the hairpin is a shortcut if you dare. Kerbs are grippy.',
    'P pause - M mute - R restart - T back to title - H close',
  ];
  ctx.font = '21px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#f4f1de';
  lines.forEach((line, i) => ctx.fillText(line, 348, 200 + i * 36));
}

export function drawFinish(ctx, world) {
  ctx.fillStyle = 'rgba(10,16,30,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const player = world.player;
  ctx.textAlign = 'center';
  ctx.font = 'bold 64px Trebuchet MS, sans-serif';
  ctx.strokeStyle = 'rgba(10,14,24,0.8)';
  ctx.lineWidth = 10;
  const headline = player.place === 1
    ? 'YOU WIN THE LANTERN BAY GP!'
    : `FINISH - ${ordinal(player.place)} of 8`;
  ctx.strokeText(headline, VIEW_W / 2, 96);
  ctx.fillStyle = player.place === 1 ? '#ffd166' : '#ffffff';
  ctx.fillText(headline, VIEW_W / 2, 96);
  // Podium for the top three.
  const steps = [
    { place: 2, x: 210, h: 120 }, { place: 1, x: 400, h: 176 },
    { place: 3, x: 590, h: 86 },
  ];
  for (const step of steps) {
    const kart = world.standings[step.place - 1];
    if (!kart) continue;
    const baseY = 560;
    ctx.fillStyle = step.place === 1 ? '#f0b429'
      : step.place === 2 ? '#cfd4dc' : '#cd7f32';
    roundRect(ctx, step.x - 86, baseY - step.h, 172, step.h, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,24,32,0.85)';
    ctx.font = 'bold 54px Trebuchet MS, sans-serif';
    ctx.fillText(String(step.place), step.x, baseY - step.h / 2 + 20);
    const ghost = { ...kart, x: step.x, y: baseY - step.h - 42,
      angle: -Math.PI / 2, slip: 0, boost: 0, shield: 0, spin: 0,
      isPlayer: kart.isPlayer, noTag: true };
    ctx.save();
    ctx.translate(step.x, baseY - step.h - 42);
    ctx.scale(1.5, 1.5);
    ctx.translate(-step.x, -(baseY - step.h - 42));
    drawKartBody(ctx, ghost, world.time);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Trebuchet MS, sans-serif';
    ctx.fillText(kart.name, step.x, baseY + 36);
  }
  // Full standings with times.
  const px = 800, py = 170;
  ctx.fillStyle = 'rgba(13,20,36,0.92)';
  roundRect(ctx, px, py, 400, 8 * 42 + 58, 16);
  ctx.fill();
  ctx.strokeStyle = '#f0b429';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 26px Trebuchet MS, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Final standings', px + 26, py + 40);
  world.standings.forEach((kart, i) => {
    const y = py + 66 + i * 42;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(240,180,41,0.3)';
      roundRect(ctx, px + 12, y - 6, 376, 38, 9);
      ctx.fill();
    }
    ctx.fillStyle = kart.colour;
    ctx.beginPath();
    ctx.arc(px + 36, y + 13, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Trebuchet MS, sans-serif';
    ctx.fillText(`${i + 1}. ${kart.name}`, px + 58, y + 21);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cdbfa3';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : 'DNF',
      px + 374, y + 21);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Trebuchet MS, sans-serif';
  ctx.fillText('Enter / click - race again        T - title screen',
    VIEW_W / 2, 676);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,16,30,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px Trebuchet MS, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, 350);
  ctx.font = 'bold 23px Trebuchet MS, sans-serif';
  ctx.fillText('P or click to resume - R restart - T title', VIEW_W / 2, 398);
}
