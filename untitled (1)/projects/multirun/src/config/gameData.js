'use strict';

const WORLD_WIDTH = 4800;
const WORLD_HEIGHT = 3200;
const WORLD_CENTER_X = 2400;
const WORLD_CENTER_Y = 1600;
const PLAYER_RADIUS = 14;
const PLAYER_BASE_SPEED = 170;
const BOOST_COST = 3;
const BOOST_DURATION = 4;
const BOOST_MULTIPLIER = 1.6;
const HIT_RANGE = 58;
const HIT_COOLDOWN = 0.8;
const HIT_STUN = 0.5;
const HIT_INVULNERABLE = 1.5;
const KNOCKBACK_SPEED = 460;
const MAX_COINS = 150;
const MAX_ITEMS = 8;

const POWER_UPS = {
  s: { name: 'Speed', duration: 6 },
  h: { name: 'Shield', duration: 6 },
  m: { name: 'Magnet', duration: 8 },
  d: { name: 'Double', duration: 8 },
};

const QUICK_CHAT_MESSAGES = new Set(['Hi!', 'Nice!', 'Help!', 'GG']);
const EMOTE_KEYS = new Set(['wave', 'dance', 'cheer', 'laugh']);

const SKINS = [
  { id: 0, n: 'Meadow', cost: 0 },
  { id: 1, n: 'Ember', cost: 30 },
  { id: 2, n: 'Tide', cost: 60 },
  { id: 3, n: 'Dusk', cost: 100 },
  { id: 4, n: 'Solar', cost: 6, g: 1 },
  { id: 5, n: 'Neon', cost: 12, g: 1 },
  { id: 6, n: 'Bunny', cost: 80 },
  { id: 7, n: 'Ninja', cost: 120 },
  { id: 8, n: 'Angel', cost: 8, g: 1 },
  { id: 9, n: 'Kitty', cost: 150 },
  { id: 10, n: 'Hero', cost: 10, g: 1 },
  { id: 11, n: 'Dino', cost: 200 },
  { id: 12, n: 'Galaxy', cost: 15, g: 1 },
  { id: 13, n: 'Pirate', cost: 180 },
  { id: 14, n: 'Robot', cost: 14, g: 1 },
  { id: 15, n: 'Pumpkin', cost: 160 },
  { id: 16, n: 'Frog', cost: 140 },
  { id: 17, n: 'Pharaoh', cost: 20, g: 1 },
  { id: 18, n: 'Unicorn', cost: 240 },
];

const MAPS = [
  { id: 0, n: 'Meadow', s: 7, k: 48, lv: 1 },
  { id: 1, n: 'Dune Oasis', s: 21, k: 34, lv: 5 },
  { id: 2, n: 'Frost Lake', s: 43, k: 55, lv: 10 },
  { id: 3, n: 'Autumn Grove', s: 61, k: 48, lv: 3 },
  { id: 4, n: 'Candy Land', s: 77, k: 42, lv: 7 },
  { id: 5, n: 'Volcano Rim', s: 89, k: 36, lv: 13 },
  { id: 6, n: 'Moonlit Woods', s: 97, k: 60, lv: 16 },
];

const MODES = [
  { id: 0, key: 'coin-rush', n: 'Coin Rush', durationSec: 90, goalCoins: null, minPlayers: 2, maxPlayers: 8, isRanked: false, isTeam: false, isStorm: false, isCasual: false },
  { id: 1, key: 'race-60', n: 'Race to 60', durationSec: null, goalCoins: 60, minPlayers: 2, maxPlayers: 8, isRanked: false, isTeam: false, isStorm: false, isCasual: false },
  { id: 2, key: 'free-roam', n: 'Free Roam', durationSec: null, goalCoins: null, minPlayers: 1, maxPlayers: 12, isRanked: false, isTeam: false, isStorm: false, isCasual: true },
  { id: 3, key: 'ranked', n: 'Ranked', durationSec: 120, goalCoins: null, minPlayers: 2, maxPlayers: 6, isRanked: true, isTeam: false, isStorm: false, isCasual: false },
  { id: 4, key: 'team-battle', n: 'Team Battle', durationSec: 120, goalCoins: null, minPlayers: 2, maxPlayers: 8, isRanked: false, isTeam: true, isStorm: false, isCasual: false },
  { id: 5, key: 'storm', n: 'Storm', durationSec: 120, goalCoins: null, minPlayers: 2, maxPlayers: 8, isRanked: false, isTeam: false, isStorm: true, isCasual: false },
];

const TIERS = [
  { n: 'Bronze', rp: 0 },
  { n: 'Silver', rp: 100 },
  { n: 'Gold', rp: 250 },
  { n: 'Platinum', rp: 450 },
  { n: 'Diamond', rp: 700 },
  { n: 'Legend', rp: 1000 },
];

const DECO = {
  f: [
    { id: 0, cost: 0 }, { id: 1, cost: 40 }, { id: 2, cost: 60 }, { id: 3, cost: 100 },
    { id: 4, cost: 100 }, { id: 5, cost: 5, g: 1 }, { id: 6, cost: 8, g: 1 }, { id: 7, cost: 120 },
    { id: 8, cost: 120 }, { id: 9, cost: 6, g: 1 }, { id: 10, cost: 10, g: 1 }, { id: 11, cost: 15, g: 1 },
  ],
  t: [
    { id: 0, cost: 0 }, { id: 1, cost: 50 }, { id: 2, cost: 80, lv: 3 }, { id: 3, cost: 120, lv: 5 },
    { id: 4, cost: 6, g: 1, lv: 8 }, { id: 5, cost: 15, g: 1, lv: 12 }, { id: 6, cost: 100, lv: 4 },
    { id: 7, cost: 150, lv: 6 }, { id: 8, cost: 10, g: 1, lv: 10 }, { id: 9, cost: 25, g: 1, lv: 18 },
  ],
  c: [
    { id: 0, cost: 0 }, { id: 1, cost: 30 }, { id: 2, cost: 30 }, { id: 3, cost: 30 },
    { id: 4, cost: 30 }, { id: 5, cost: 4, g: 1 }, { id: 6, cost: 30 }, { id: 7, cost: 30 },
    { id: 8, cost: 5, g: 1 }, { id: 9, cost: 4, g: 1 },
  ],
  b: [
    { id: 0, cost: 0 }, { id: 1, cost: 40 }, { id: 2, cost: 60 }, { id: 3, cost: 80 },
    { id: 4, cost: 80 }, { id: 5, cost: 100 }, { id: 6, cost: 100 }, { id: 7, cost: 100 },
    { id: 8, cost: 60 }, { id: 9, cost: 100 }, { id: 10, cost: 80 }, { id: 11, cost: 120 },
  ],
  p: [
    { id: 0, cost: 0 }, { id: 1, cost: 60 }, { id: 2, cost: 80 }, { id: 3, cost: 150 },
    { id: 4, cost: 8, g: 1 }, { id: 5, cost: 12, g: 1 }, { id: 6, cost: 120 }, { id: 7, cost: 15, g: 1 },
  ],
};

const ACHIEVEMENTS = [
  { id: 'a1', coins: 20, gems: 0, check: (p) => p.matchesPlayed >= 1 },
  { id: 'a2', coins: 40, gems: 0, check: (p) => p.wins >= 1 },
  { id: 'a3', coins: 60, gems: 0, check: (p) => p.totalCoinsCollected >= 300 },
  { id: 'a4', coins: 50, gems: 0, check: (p) => p.bestRoundCoins >= 40 },
  { id: 'a5', coins: 100, gems: 1, check: (p) => p.level >= 5 },
  { id: 'a6', coins: 150, gems: 3, check: (p) => p.stormWins >= 1 },
];

function xpNeeded(level) {
  return 80 + 40 * Math.max(1, Math.floor(level));
}

function computeLevel(totalXp) {
  let rem = Math.max(0, Math.floor(totalXp || 0));
  let level = 1;
  while (rem >= xpNeeded(level)) {
    rem -= xpNeeded(level);
    level += 1;
  }
  return level;
}

function computeTierName(rp) {
  const safe = Math.max(0, Math.floor(rp || 0));
  let name = TIERS[0].n;
  for (const t of TIERS) {
    if (safe >= t.rp) name = t.n;
  }
  return name;
}

function getDailyReward(day) {
  const safe = Math.max(1, Math.floor(day || 1));
  return {
    coins: 20 + 10 * ((safe - 1) % 7),
    gems: safe % 7 === 0 ? 3 : safe % 3 === 0 ? 1 : 0,
  };
}

function utcDayKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createSeededRng(initialSeed) {
  let seed = initialSeed % 2147483647;
  if (seed <= 0) seed += 2147483646;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function buildMapObstacles(mapId) {
  const mapDef = MAPS[mapId] || MAPS[0];
  const rnd = createSeededRng(mapDef.s);
  const obstacles = [];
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

function getStormRadius(timeRemainingSec, totalDurationSec = 120) {
  const elapsed = Math.max(0, Math.min(totalDurationSec - 10, totalDurationSec - timeRemainingSec));
  return Math.max(260, 2300 - 2040 * Math.min(1, elapsed / 110));
}

function calculateRankedRpDelta(position, totalPlayers, quitEarly) {
  if (quitEarly) return -10;
  const table = [25, 15, 8, 0, -8, -15];
  if (totalPlayers <= 2) return position === 1 ? 25 : -12;
  const idx = Math.max(0, Math.min(table.length - 1, position - 1));
  return table[idx];
}

function calculateMatchRewards({
  coinsCollected,
  position,
  totalPlayers,
  foundChest,
  isCasual,
  isRanked,
  isTeamMatch,
  playerTeamWon,
  quitEarly,
}) {
  let bankCoins = Math.max(0, Math.floor(coinsCollected));
  let gems = foundChest ? 1 : 0;
  if (!isCasual && !quitEarly && position <= 3) {
    bankCoins += 10;
    gems += position === 1 ? 3 : 1;
  }
  if (isTeamMatch && !quitEarly && playerTeamWon) {
    bankCoins += 10;
  }
  const xp = Math.max(
    0,
    Math.floor(
      coinsCollected +
        (quitEarly ? 0 : 15) +
        (!isCasual && !quitEarly ? (position === 1 ? 30 : position <= 3 ? 15 : 0) : 0) +
        (foundChest ? 10 : 0),
    ),
  );
  const rpDelta = isRanked ? calculateRankedRpDelta(position, totalPlayers, quitEarly) : 0;
  return { bankCoins, gems, xp, rpDelta };
}

function generateRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

module.exports = {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  WORLD_CENTER_X,
  WORLD_CENTER_Y,
  PLAYER_RADIUS,
  PLAYER_BASE_SPEED,
  BOOST_COST,
  BOOST_DURATION,
  BOOST_MULTIPLIER,
  HIT_RANGE,
  HIT_COOLDOWN,
  HIT_STUN,
  HIT_INVULNERABLE,
  KNOCKBACK_SPEED,
  MAX_COINS,
  MAX_ITEMS,
  POWER_UPS,
  QUICK_CHAT_MESSAGES,
  EMOTE_KEYS,
  SKINS,
  MAPS,
  MODES,
  TIERS,
  DECO,
  ACHIEVEMENTS,
  computeLevel,
  computeTierName,
  getDailyReward,
  utcDayKey,
  buildMapObstacles,
  getStormRadius,
  calculateRankedRpDelta,
  calculateMatchRewards,
  generateRoomCode,
};
