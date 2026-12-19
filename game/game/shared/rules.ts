import {
  MAPS,
  TIERS,
  WORLD_CENTER_X,
  WORLD_CENTER_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type CosmeticSlot,
} from './constants';

export interface Obstacle {
  x: number;
  y: number;
  r: number;
  t: 'p' | 't';
}

export interface LevelProgress {
  level: number;
  currentXp: number;
  neededXp: number;
  progressPct: number;
}

export function xpNeededForLevel(level: number): number {
  return 80 + 40 * Math.max(1, Math.floor(level));
}

export function computeLevel(totalXp: number): LevelProgress {
  let remaining = Math.max(0, Math.floor(totalXp || 0));
  let level = 1;
  while (remaining >= xpNeededForLevel(level)) {
    remaining -= xpNeededForLevel(level);
    level += 1;
  }
  const neededXp = xpNeededForLevel(level);
  return {
    level,
    currentXp: remaining,
    neededXp,
    progressPct: Math.min(100, Math.round((remaining / neededXp) * 100)),
  };
}

export function computeTierIndex(rp: number): number {
  const safeRp = Math.max(0, Math.floor(rp || 0));
  let idx = 0;
  for (let i = 0; i < TIERS.length; i += 1) {
    if (safeRp >= TIERS[i].rp) idx = i;
  }
  return idx;
}

export function getDailyReward(dayNumber: number): { coins: number; gems: number } {
  const safeDay = Math.max(1, Math.floor(dayNumber || 1));
  return {
    coins: 20 + 10 * ((safeDay - 1) % 7),
    gems: safeDay % 7 === 0 ? 3 : safeDay % 3 === 0 ? 1 : 0,
  };
}

export function getStormRadius(timeRemainingSec: number, totalDurationSec = 120): number {
  const elapsed = Math.max(0, Math.min(totalDurationSec - 10, totalDurationSec - timeRemainingSec));
  return Math.max(260, 2300 - 2040 * Math.min(1, elapsed / 110));
}

export function createSeededRng(initialSeed: number): () => number {
  let seed = initialSeed % 2147483647;
  if (seed <= 0) seed += 2147483646;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

export function buildMapObstacles(mapIndex: number): Obstacle[] {
  const mapDef = MAPS[mapIndex] ?? MAPS[0];
  const rnd = createSeededRng(mapDef.s);
  const obstacles: Obstacle[] = [];

  for (let n = 0; n < 12; ) {
    const x = 150 + rnd() * (WORLD_WIDTH - 300);
    const y = 150 + rnd() * (WORLD_HEIGHT - 300);
    const r = 70 + rnd() * 50;
    if (
      Math.hypot(x - WORLD_CENTER_X, y - WORLD_CENTER_Y) < r + 210 ||
      obstacles.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + r + 50)
    ) {
      continue;
    }
    obstacles.push({ x, y, r, t: 'p' });
    n += 1;
  }

  for (let n = 0; n < mapDef.k * 5; ) {
    const x = 60 + rnd() * (WORLD_WIDTH - 120);
    const y = 60 + rnd() * (WORLD_HEIGHT - 120);
    if (
      Math.hypot(x - WORLD_CENTER_X, y - WORLD_CENTER_Y) < 170 ||
      obstacles.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + 30)
    ) {
      continue;
    }
    obstacles.push({ x, y, r: 16, t: 't' });
    n += 1;
  }

  for (let x = 30; x < WORLD_WIDTH; x += 80) {
    obstacles.push({ x, y: 30, r: 16, t: 't' }, { x, y: WORLD_HEIGHT - 30, r: 16, t: 't' });
  }
  for (let y = 110; y < WORLD_HEIGHT - 30; y += 80) {
    obstacles.push({ x: 30, y, r: 16, t: 't' }, { x: WORLD_WIDTH - 30, y, r: 16, t: 't' });
  }

  return obstacles;
}

export function resolveEntityCollisions(
  pos: { x: number; y: number; r: number },
  obstacles: readonly Obstacle[],
): { x: number; y: number } {
  let x = pos.x;
  let y = pos.y;
  for (let i = 0; i < obstacles.length; i += 1) {
    const o = obstacles[i];
    const dx = x - o.x;
    const dy = y - o.y;
    const dist = Math.hypot(dx, dy);
    const minDist = o.r + pos.r * 0.8;
    if (dist < minDist) {
      if (dist === 0) {
        x = o.x + minDist;
      } else {
        x = o.x + (dx / dist) * minDist;
        y = o.y + (dy / dist) * minDist;
      }
    }
  }
  x = Math.max(pos.r, Math.min(WORLD_WIDTH - pos.r, x));
  y = Math.max(pos.r, Math.min(WORLD_HEIGHT - pos.r, y));
  return { x, y };
}

export function calculateRankedRpDelta(position: number, totalPlayers: number, quitEarly: boolean): number {
  if (quitEarly) return -10;
  const table = [25, 15, 8, 0, -8, -15];
  if (totalPlayers <= 2) return position === 1 ? 25 : -12;
  const idx = Math.max(0, Math.min(table.length - 1, position - 1));
  return table[idx];
}

export function calculateMatchRewards(params: {
  coinsCollected: number;
  position: number;
  totalPlayers: number;
  foundChest: boolean;
  isCasual: boolean;
  isRanked: boolean;
  isTeamMatch: boolean;
  playerTeamWon: boolean;
  quitEarly: boolean;
}): {
  bankCoins: number;
  gems: number;
  xp: number;
  rpDelta: number;
} {
  let bankCoins = Math.max(0, Math.floor(params.coinsCollected));
  let gems = params.foundChest ? 1 : 0;

  if (!params.isCasual && !params.quitEarly && params.position <= 3) {
    bankCoins += 10;
    gems += params.position === 1 ? 3 : 1;
  }

  if (params.isTeamMatch && !params.quitEarly && params.playerTeamWon) {
    bankCoins += 10;
  }

  const xp = Math.max(
    0,
    Math.floor(
      params.coinsCollected +
        (params.quitEarly ? 0 : 15) +
        (!params.isCasual && !params.quitEarly ? (params.position === 1 ? 30 : params.position <= 3 ? 15 : 0) : 0) +
        (params.foundChest ? 10 : 0),
    ),
  );

  const rpDelta = params.isRanked
    ? calculateRankedRpDelta(params.position, params.totalPlayers, params.quitEarly)
    : 0;

  return { bankCoins, gems, xp, rpDelta };
}

export function calculateCoinStealAmount(victimCoins: number): number {
  return Math.max(0, Math.ceil(Math.max(0, victimCoins) / 2));
}

export interface SafeLegacyPreferences {
  soundEnabled: boolean;
  preferredMapId?: number;
  preferredModeId?: number;
  preferredSkinHint?: number;
  preferredCosmeticsHint?: Partial<Record<CosmeticSlot, number>>;
}

/**
 * Security policy: never trust bank, gems, xp, rp, owned skins, achievements, or wins
 * from legacy `trailmates-offline` localStorage saves. Only extract harmless presentation hints.
 */
export function sanitizeLegacySavePreferences(rawJson: unknown): SafeLegacyPreferences {
  if (!rawJson || typeof rawJson !== 'object') {
    return { soundEnabled: true };
  }
  const obj = rawJson as Record<string, unknown>;
  const prefs: SafeLegacyPreferences = {
    soundEnabled: obj.snd !== 0 && obj.snd !== false,
  };
  if (typeof obj.map === 'number' && Number.isInteger(obj.map) && obj.map >= 0 && obj.map < MAPS.length) {
    prefs.preferredMapId = obj.map;
  }
  if (typeof obj.mode === 'number' && Number.isInteger(obj.mode) && obj.mode >= 0 && obj.mode <= 5) {
    prefs.preferredModeId = obj.mode;
  }
  return prefs;
}

export function formatTimer(secondsRemaining: number): string {
  const s = Math.max(0, Math.ceil(secondsRemaining));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
