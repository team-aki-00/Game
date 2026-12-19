import {
  MAPS,
  ORB_SVG_PATHS,
  POWER_UPS,
  WORLD_CENTER_X,
  WORLD_CENTER_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type MapDef,
  type PowerUpKey,
} from '@/game/shared/constants';
import type { Obstacle } from '@/game/shared/rules';
import type { GameSnapshot, SnapshotPlayer } from '@/game/shared/types';
import { drawHero, drawPet, getSkinById } from './drawHero';

let orbPathCache: Record<PowerUpKey, Path2D> | null = null;

function getOrbPaths(): Record<PowerUpKey, Path2D> {
  if (!orbPathCache && typeof Path2D !== 'undefined') {
    orbPathCache = {
      s: new Path2D(ORB_SVG_PATHS.s),
      h: new Path2D(ORB_SVG_PATHS.h),
      m: new Path2D(ORB_SVG_PATHS.m),
      d: new Path2D(ORB_SVG_PATHS.d),
    };
  }
  return orbPathCache as Record<PowerUpKey, Path2D>;
}

function drawTree(ctx: CanvasRenderingContext2D, map: MapDef, x: number, y: number): void {
  const t = map.t;
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t[2];
  ctx.fillRect(x - 6, y - 12, 12, 24);
  ctx.fillStyle = t[0];
  ctx.beginPath();
  ctx.arc(x, y - 26, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t[1];
  ctx.beginPath();
  ctx.arc(x - 8, y - 34, 15, 0, Math.PI * 2);
  ctx.fill();
}

export function drawAmbientParticles(
  ctx: CanvasRenderingContext2D,
  map: MapDef,
  width: number,
  height: number,
  dpr: number,
  time: number,
): void {
  if (!map.pt) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = map.pt;
  for (let i = 0; i < 26; i += 1) {
    const u = (i * 0.6180339) % 1;
    const sp = 0.02 + (i % 5) * 0.008;
    const x = (((u * width + Math.sin(time * 0.8 + i) * 22 + time * (6 + (i % 4) * 5)) % width) + width) % width;
    const y = ((i * 0.137 + time * sp) % 1) * height;
    ctx.globalAlpha = 0.35 + 0.35 * ((i % 3) / 2);
    ctx.beginPath();
    ctx.arc(x, y, 1.5 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export interface RenderPlayerEntry {
  player: SnapshotPlayer;
  drawX: number;
  drawY: number;
  petX?: number;
  petY?: number;
}

export function renderGameWorld(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
  zoom: number;
  time: number;
  mapId: number;
  obstacles: readonly Obstacle[];
  snapshot: GameSnapshot;
  myUserId: string;
  interpolatedPlayers: RenderPlayerEntry[];
  shake: number;
}): { camX: number; camY: number } {
  const { ctx, width, height, dpr, zoom, time, mapId, obstacles, snapshot, myUserId, interpolatedPlayers, shake } =
    params;
  const map = MAPS[mapId] ?? MAPS[0];
  const meEntry = interpolatedPlayers.find((p) => p.player.id === myUserId) ?? interpolatedPlayers[0];
  const focusX = meEntry ? meEntry.drawX : WORLD_CENTER_X;
  const focusY = meEntry ? meEntry.drawY : WORLD_CENTER_Y;

  const vw = width / zoom;
  const vh = height / zoom;
  const camX = focusX - vw / 2 + (shake > 0 ? (Math.random() - 0.5) * shake * 26 : 0);
  const camY = focusY - vh / 2 + (shake > 0 ? (Math.random() - 0.5) * shake * 26 : 0);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = map.e;
  ctx.fillRect(0, 0, width, height);

  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Checkered ground tiles
  const startX = Math.max(0, Math.floor(camX / 60) * 60);
  const endX = Math.min(WORLD_WIDTH, camX + vw + 60);
  const startY = Math.max(0, Math.floor(camY / 60) * 60);
  const endY = Math.min(WORLD_HEIGHT, camY + vh + 60);
  for (let x = startX; x < endX; x += 60) {
    for (let y = startY; y < endY; y += 60) {
      ctx.fillStyle = map.gr[((x + y) / 60) % 2 ? 0 : 1];
      ctx.fillRect(x, y, 60, 60);
    }
  }

  // Central clearing plaza
  ctx.fillStyle = map.c;
  ctx.beginPath();
  ctx.arc(WORLD_CENTER_X, WORLD_CENTER_Y, 120, 0, Math.PI * 2);
  ctx.fill();

  // Ponds
  for (let i = 0; i < obstacles.length; i += 1) {
    const o = obstacles[i];
    if (o.t !== 'p') continue;
    ctx.fillStyle = map.w[1];
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = map.w[0];
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath();
    ctx.arc(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Coins
  for (let i = 0; i < snapshot.coins.length; i += 1) {
    const c = snapshot.coins[i];
    if (c.x < camX - 30 || c.x > camX + vw + 30 || c.y < camY - 30 || c.y > camY + vh + 30) continue;
    const s = Math.abs(Math.cos(time * 3 + c.ph));
    const r = c.v > 1 ? 11 : 8;
    ctx.fillStyle = 'rgba(0,0,0,.15)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + r, r * 0.8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.v > 1 ? '#ffd25a' : '#f5b82e';
    ctx.strokeStyle = '#c78a0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - 4, Math.max(2, r * s), r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Treasure chest
  if (!snapshot.chest.found) {
    const d = Math.hypot(snapshot.chest.x - focusX, snapshot.chest.y - focusY);
    if (d < 190) {
      ctx.globalAlpha = Math.min(1, (190 - d) / 90);
      ctx.fillStyle = '#b5651d';
      ctx.fillRect(snapshot.chest.x - 14, snapshot.chest.y - 10, 28, 20);
      ctx.fillStyle = '#f5b82e';
      ctx.fillRect(snapshot.chest.x - 14, snapshot.chest.y - 3, 28, 5);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 3; i += 1) {
      const a = time * 2 + i * 2.1;
      const p = 0.5 + 0.5 * Math.sin(time * 4 + i);
      ctx.fillStyle = `rgba(255,226,120,${p})`;
      ctx.beginPath();
      ctx.arc(
        snapshot.chest.x + Math.cos(a) * 22,
        snapshot.chest.y + Math.sin(a) * 16 - 6,
        3,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  // Power-up orbs
  const orbPaths = getOrbPaths();
  for (let i = 0; i < snapshot.items.length; i += 1) {
    const item = snapshot.items[i];
    const b = Math.sin(time * 4 + item.ph) * 3;
    const def = POWER_UPS[item.k];
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.beginPath();
    ctx.ellipse(item.x, item.y + 12, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(item.x, item.y - 6 + b, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (orbPaths && orbPaths[item.k]) {
      ctx.save();
      ctx.translate(item.x - 8, item.y - 14 + b);
      ctx.scale(0.67, 0.67);
      ctx.fillStyle = '#fff';
      ctx.fill(orbPaths[item.k], 'evenodd');
      ctx.restore();
    }
  }

  // Depth-sorted trees and players
  const drawables: Array<{ y: number; tree?: Obstacle; entry?: RenderPlayerEntry }> = [];
  for (let i = 0; i < obstacles.length; i += 1) {
    const o = obstacles[i];
    if (o.t === 't' && o.x > camX - 60 && o.x < camX + vw + 60 && o.y > camY - 60 && o.y < camY + vh + 100) {
      drawables.push({ y: o.y, tree: o });
    }
  }
  for (let i = 0; i < interpolatedPlayers.length; i += 1) {
    drawables.push({ y: interpolatedPlayers[i].drawY, entry: interpolatedPlayers[i] });
  }
  drawables.sort((a, b) => a.y - b.y);

  for (let i = 0; i < drawables.length; i += 1) {
    const d = drawables[i];
    if (d.tree) {
      drawTree(ctx, map, d.tree.x, d.tree.y);
      continue;
    }
    const entry = d.entry!;
    const p = entry.player;
    const em = p.em?.k || '';
    const bob =
      (p.mv ? Math.sin(time * 14 + entry.drawX) * 2 : 0) -
      (em === 'cheer' ? Math.abs(Math.sin(time * 9)) * 14 : 0) +
      (em === 'dance' ? Math.sin(time * 16) * 4 : 0);
    const r = 14;
    const py = entry.drawY - 4 + bob;
    const skin = getSkinById(p.sk);

    ctx.fillStyle = 'rgba(0,0,0,.2)';
    ctx.beginPath();
    ctx.ellipse(entry.drawX, entry.drawY + r * 0.8, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.team >= 0) {
      ctx.strokeStyle = p.team ? '#4cc9f0' : '#ff6b57';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(entry.drawX, entry.drawY + r * 0.8, r * 1.15, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (p.pet > 0) {
      drawPet(ctx, entry.petX ?? entry.drawX - p.f * 30, entry.petY ?? entry.drawY + 6, p.pet, time);
    }

    drawHero(ctx, entry.drawX, py, r, skin, p.f, time);

    if (em === 'wave') {
      ctx.fillStyle = skin.c;
      ctx.strokeStyle = 'rgba(0,0,0,.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(entry.drawX + p.f * (r + 5), py - 6 - Math.sin(time * 16) * 7, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (em === 'cheer') {
      ctx.fillStyle = '#ffd25a';
      for (let j = 0; j < 3; j += 1) {
        ctx.beginPath();
        ctx.arc(
          entry.drawX + Math.cos(time * 4 + j * 2.1) * (r + 10),
          py - r - 4 + Math.sin(time * 4 + j * 2.1) * 6,
          3,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }

    if (p.pw.h) {
      ctx.strokeStyle = 'rgba(74,163,199,.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(entry.drawX, py, r + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (p.pw.m) {
      ctx.strokeStyle = 'rgba(141,111,209,.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(entry.drawX, py, r + 12 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (p.pw.s) {
      ctx.strokeStyle = 'rgba(245,184,46,.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(entry.drawX - p.f * (r + 4), py - 6);
      ctx.lineTo(entry.drawX - p.f * (r + 18), py - 6);
      ctx.moveTo(entry.drawX - p.f * (r + 4), py + 4);
      ctx.lineTo(entry.drawX - p.f * (r + 14), py + 4);
      ctx.stroke();
    }
    if (p.sw > 0) {
      const progress = 1 - Math.min(1, p.sw / 0.25);
      ctx.strokeStyle = `rgba(255,255,255,${1 - progress})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(entry.drawX, py, r + 8 + progress * 40, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.font = '800 12px Nunito, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20,40,30,.75)';
    ctx.fillStyle = p.id === myUserId ? '#ffc928' : '#fff';
    ctx.strokeText(p.n, entry.drawX, entry.drawY - r - 12);
    ctx.fillText(p.n, entry.drawX, entry.drawY - r - 12);

    if (p.b?.s) {
      const w = ctx.measureText(p.b.s).width + 14;
      ctx.fillStyle = '#fffcf3';
      ctx.strokeStyle = '#1d2340';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(entry.drawX - w / 2, entry.drawY - r - 44, w, 22, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1d2340';
      ctx.fillText(p.b.s, entry.drawX, entry.drawY - r - 29);
    }
  }

  // Storm overlay + lightning bolts
  if (snapshot.storm) {
    const st = snapshot.storm;
    ctx.save();
    ctx.beginPath();
    ctx.rect(camX - 20, camY - 20, vw + 40, vh + 40);
    ctx.arc(st.centerX, st.centerY, st.radius, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(110,40,150,.38)';
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(220,150,255,.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(st.centerX, st.centerY, st.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    for (const bolt of st.lightnings) {
      if (!bolt.done) {
        const p = Math.max(0, Math.min(1, bolt.strikeAt / 0.8));
        ctx.strokeStyle = `rgba(255,230,120,${0.9 - p * 0.5})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bolt.x, bolt.y, 18 + p * 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(bolt.x, bolt.y, 6, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,.92)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        const y0 = camY - 20;
        ctx.moveTo(bolt.x, y0);
        for (let k = 1; k <= 9; k += 1) {
          ctx.lineTo(
            bolt.x + Math.sin(bolt.id * 91 + k * 7.3) * 30 * (1 - k / 9),
            y0 + (bolt.y - y0) * (k / 9),
          );
        }
        ctx.stroke();
      }
    }
  }

  // Float texts (+1, +5, -3, CHEST +15, BLOCK!)
  ctx.textAlign = 'center';
  ctx.font = '800 16px Nunito, system-ui, sans-serif';
  for (const f of snapshot.floatTexts) {
    const rise = f.expiresAt < 0.8 ? (0.8 - f.expiresAt) * 30 : 0;
    ctx.strokeStyle = '#8a5a00';
    ctx.lineWidth = 3;
    ctx.fillStyle = '#fff';
    ctx.strokeText(f.s, f.x, f.y - 20 - rise);
    ctx.fillText(f.s, f.x, f.y - 20 - rise);
  }

  drawAmbientParticles(ctx, map, width, height, dpr, time);
  return { camX, camY };
}

export function renderMinimap(params: {
  canvas: HTMLCanvasElement;
  mapId: number;
  obstacles: readonly Obstacle[];
  snapshot: GameSnapshot;
  myUserId: string;
  viewW: number;
  viewH: number;
  zoom: number;
  time: number;
}): void {
  const { canvas, mapId, obstacles, snapshot, myUserId, viewW, viewH, zoom, time } = params;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const map = MAPS[mapId] ?? MAPS[0];
  const k = canvas.width / WORLD_WIDTH;

  ctx.fillStyle = map.gr[0];
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = map.w[0];
  for (let i = 0; i < obstacles.length; i += 1) {
    const o = obstacles[i];
    if (o.t !== 'p') continue;
    ctx.beginPath();
    ctx.arc(o.x * k, o.y * k, o.r * k, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f5b82e';
  for (let i = 0; i < snapshot.coins.length; i += 1) {
    const q = snapshot.coins[i];
    ctx.fillRect(q.x * k - 1, q.y * k - 1, 2, 2);
  }

  if (!snapshot.chest.found && Math.sin(time * 5) > 0) {
    ctx.fillStyle = '#7b5cff';
    ctx.fillRect(snapshot.chest.x * k - 2.5, snapshot.chest.y * k - 2.5, 5, 5);
  }

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1d2340';
  let me = snapshot.players[0];
  for (const p of snapshot.players) {
    if (p.id === myUserId) me = p;
    ctx.fillStyle = p.id === myUserId ? '#fff' : getSkinById(p.sk).c;
    ctx.beginPath();
    ctx.arc(p.x * k, p.y * k, p.id === myUserId ? 3.6 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (snapshot.storm) {
    ctx.strokeStyle = '#c77dff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(snapshot.storm.centerX * k, snapshot.storm.centerY * k, snapshot.storm.radius * k, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (me) {
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 1;
    ctx.strokeRect((me.x - viewW / zoom / 2) * k, (me.y - viewH / zoom / 2) * k, (viewW / zoom) * k, (viewH / zoom) * k);
  }
}

/**
 * Renders a living, ambient pan of the chosen Trailmates world behind menus & auth screens.
 * Pure visual backdrop — NO gameplay bots or fake players.
 */
export function renderBackdropWorld(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number,
  time: number,
  mapId: number,
  obstacles: readonly Obstacle[],
): void {
  const map = MAPS[mapId] ?? MAPS[0];
  const zoom = Math.max(0.75, Math.min(width, height) / 600);
  const vw = width / zoom;
  const vh = height / zoom;
  const camX = WORLD_CENTER_X + Math.sin(time * 0.14) * 380 - vw / 2;
  const camY = WORLD_CENTER_Y + Math.cos(time * 0.11) * 220 - vh / 2;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = map.e;
  ctx.fillRect(0, 0, width, height);

  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  const startX = Math.max(0, Math.floor(camX / 60) * 60);
  const endX = Math.min(WORLD_WIDTH, camX + vw + 60);
  const startY = Math.max(0, Math.floor(camY / 60) * 60);
  const endY = Math.min(WORLD_HEIGHT, camY + vh + 60);
  for (let x = startX; x < endX; x += 60) {
    for (let y = startY; y < endY; y += 60) {
      ctx.fillStyle = map.gr[((x + y) / 60) % 2 ? 0 : 1];
      ctx.fillRect(x, y, 60, 60);
    }
  }

  ctx.fillStyle = map.c;
  ctx.beginPath();
  ctx.arc(WORLD_CENTER_X, WORLD_CENTER_Y, 120, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < obstacles.length; i += 1) {
    const o = obstacles[i];
    if (o.t !== 'p') continue;
    ctx.fillStyle = map.w[1];
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = map.w[0];
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < obstacles.length; i += 1) {
    const o = obstacles[i];
    if (o.t === 't' && o.x > camX - 60 && o.x < camX + vw + 60 && o.y > camY - 60 && o.y < camY + vh + 100) {
      drawTree(ctx, map, o.x, o.y);
    }
  }

  drawAmbientParticles(ctx, map, width, height, dpr, time);
}
