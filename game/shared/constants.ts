export const WORLD_WIDTH = 4800;
export const WORLD_HEIGHT = 3200;
export const WORLD_CENTER_X = 2400;
export const WORLD_CENTER_Y = 1600;
export const PLAYER_RADIUS = 14;
export const PLAYER_BASE_SPEED = 170;
export const BOOST_COST = 3;
export const BOOST_DURATION = 4;
export const BOOST_MULTIPLIER = 1.6;
export const HIT_RANGE = 58;
export const HIT_COOLDOWN = 0.8;
export const HIT_STUN = 0.5;
export const HIT_INVULNERABLE = 1.5;
export const KNOCKBACK_SPEED = 460;
export const MAX_COINS_ON_MAP = 150;
export const MAX_ITEMS_ON_MAP = 8;
export const DEFAULT_SERVER_TICK_RATE = 25;
export const MIN_PLAYERS_RANKED = 2;
export const MIN_PLAYERS_TEAM = 2;
export const MAX_ROOM_PLAYERS = 8;

export const QUICK_CHAT_MESSAGES = ['Hi!', 'Nice!', 'Help!', 'GG'] as const;
export const EMOTE_KEYS = ['wave', 'dance', 'cheer', 'laugh'] as const;
export type EmoteKey = (typeof EMOTE_KEYS)[number];
export type PowerUpKey = 's' | 'h' | 'm' | 'd';

export interface PowerUpDef {
  color: string;
  name: string;
  duration: number;
}

export const POWER_UPS: Record<PowerUpKey, PowerUpDef> = {
  s: { color: '#f5b82e', name: 'Speed', duration: 6 },
  h: { color: '#4aa3c7', name: 'Shield', duration: 6 },
  m: { color: '#8d6fd1', name: 'Magnet', duration: 8 },
  d: { color: '#3ddc97', name: 'Double', duration: 8 },
};

export interface SkinDef {
  id: number;
  n: string;
  c: string;
  h: string;
  hat: string;
  pat?: 'stripe' | 'dots';
  acc?: 'cape' | 'shades' | 'mask' | 'wings' | 'scarf' | 'patch' | 'visor';
  c2?: string;
  cost: number;
  g?: 1;
}

export const SKINS: SkinDef[] = [
  { id: 0, n: 'Meadow', c: '#6fbf73', h: '#f5b82e', hat: 'cap', cost: 0 },
  { id: 1, n: 'Ember', c: '#ef6f5e', h: '#fff2c9', hat: 'horn', cost: 30 },
  { id: 2, n: 'Tide', c: '#4aa3c7', h: '#1f4d3a', hat: 'beanie', pat: 'stripe', c2: '#8fd3ea', cost: 60 },
  { id: 3, n: 'Dusk', c: '#8d6fd1', h: '#f7c6e0', hat: 'wiz', acc: 'cape', c2: '#3b2a7a', cost: 100 },
  { id: 4, n: 'Solar', c: '#ffb703', h: '#fb5607', hat: 'crown', cost: 6, g: 1 },
  { id: 5, n: 'Neon', c: '#2ec4b6', h: '#ff006e', hat: 'ant', acc: 'shades', cost: 12, g: 1 },
  { id: 6, n: 'Bunny', c: '#f4e3ee', h: '#ff9ec4', hat: 'ears', cost: 80 },
  { id: 7, n: 'Ninja', c: '#2b2f45', h: '#ef6f5e', hat: 'band', acc: 'mask', cost: 120 },
  { id: 8, n: 'Angel', c: '#fffaf0', h: '#ffd25a', hat: 'halo', acc: 'wings', c2: '#dbe9ff', cost: 8, g: 1 },
  { id: 9, n: 'Kitty', c: '#ffb870', h: '#7a4b2a', hat: 'cat', pat: 'stripe', c2: '#d98a3a', cost: 150 },
  { id: 10, n: 'Hero', c: '#4c6fff', h: '#ef4d4d', hat: 'cap', acc: 'cape', c2: '#ef4d4d', cost: 10, g: 1 },
  { id: 11, n: 'Dino', c: '#6dd47e', h: '#ffd25a', hat: 'spike', pat: 'dots', c2: '#3fa352', cost: 200 },
  { id: 12, n: 'Galaxy', c: '#2a1b5e', h: '#7b5cff', hat: 'wiz', pat: 'dots', c2: '#ffe9a8', acc: 'scarf', cost: 15, g: 1 },
  { id: 13, n: 'Pirate', c: '#c98f5a', h: '#2a2a2a', hat: 'pirate', acc: 'patch', cost: 180 },
  { id: 14, n: 'Robot', c: '#aab4c8', h: '#4cc9f0', hat: 'ant', acc: 'visor', pat: 'dots', c2: '#8d98b0', cost: 14, g: 1 },
  { id: 15, n: 'Pumpkin', c: '#ff8a2a', h: '#3f8f3a', hat: 'stem', pat: 'stripe', c2: '#e56d12', cost: 160 },
  { id: 16, n: 'Frog', c: '#7be07b', h: '#4fb04f', hat: 'eyes', cost: 140 },
  { id: 17, n: 'Pharaoh', c: '#e8c27a', h: '#ffd25a', hat: 'pharaoh', pat: 'stripe', c2: '#2b6cb0', cost: 20, g: 1 },
  { id: 18, n: 'Unicorn', c: '#fdf1ff', h: '#ffd25a', hat: 'uni', pat: 'dots', c2: '#ffc2f0', cost: 240 },
];

export interface MapDef {
  id: number;
  n: string;
  s: number;
  gr: [string, string];
  e: string;
  c: string;
  w: [string, string];
  t: [string, string, string];
  k: number;
  lv: number;
  pt?: string;
}

export const MAPS: MapDef[] = [
  { id: 0, n: 'Meadow', s: 7, gr: ['#8fcf74', '#86c86c'], e: '#1f4d3a', c: '#f2d9a0', w: ['#4aa3c7', '#d9ecf2'], t: ['#2f7d5b', '#3d9a70', '#7a4b2a'], k: 48, lv: 1 },
  { id: 1, n: 'Dune Oasis', s: 21, gr: ['#ecd596', '#e4cb88'], e: '#8a6a35', c: '#f6e7b8', w: ['#3fb8af', '#d6f0ec'], t: ['#a99d85', '#c4b9a2', '#8a7f6a'], k: 34, lv: 5 },
  { id: 2, n: 'Frost Lake', s: 43, gr: ['#eaf4fb', '#dcecf6'], e: '#35566b', c: '#ffffff', w: ['#8cc9e8', '#f3fbff'], t: ['#2d5f4a', '#f4faff', '#5b4636'], k: 55, lv: 10, pt: '#ffffff' },
  { id: 3, n: 'Autumn Grove', s: 61, gr: ['#c9a35e', '#c19a55'], e: '#5b3a1e', c: '#e8cf9a', w: ['#5aa6b8', '#d9eef2'], t: ['#d9622b', '#f2a33a', '#6b4226'], k: 48, lv: 3, pt: '#f2a33a' },
  { id: 4, n: 'Candy Land', s: 77, gr: ['#ffd6e8', '#ffcfe3'], e: '#7a3d6b', c: '#fff2f8', w: ['#9be7ff', '#e6fbff'], t: ['#ff7eb6', '#ffc2de', '#a86a52'], k: 42, lv: 7, pt: '#ffffff' },
  { id: 5, n: 'Volcano Rim', s: 89, gr: ['#5a4a4a', '#52434a'], e: '#2a1a1a', c: '#7a6a5a', w: ['#ff7a1a', '#ffd27a'], t: ['#3b3436', '#585053', '#2a2426'], k: 36, lv: 13, pt: '#ff8a3a' },
  { id: 6, n: 'Moonlit Woods', s: 97, gr: ['#1f3b4d', '#1b3445'], e: '#0b1620', c: '#2f566b', w: ['#2b6cb0', '#7fb8ff'], t: ['#14304a', '#2e5f8a', '#0d1c2b'], k: 60, lv: 16, pt: '#bff6ff' },
];

export type ModeId = 0 | 1 | 2 | 3 | 4 | 5;
export type ModeKey = 'coin-rush' | 'race-60' | 'free-roam' | 'ranked' | 'team-battle' | 'storm';

export interface ModeDef {
  id: ModeId;
  key: ModeKey;
  n: string;
  d: string;
  durationSec: number | null;
  goalCoins: number | null;
  minPlayers: number;
  maxPlayers: number;
  isRanked: boolean;
  isTeam: boolean;
  isStorm: boolean;
  isCasual: boolean;
}

export const MODES: ModeDef[] = [
  { id: 0, key: 'coin-rush', n: 'Coin Rush', d: '90 seconds. Most coins wins.', durationSec: 90, goalCoins: null, minPlayers: 2, maxPlayers: 8, isRanked: false, isTeam: false, isStorm: false, isCasual: false },
  { id: 1, key: 'race-60', n: 'Race to 60', d: 'First player to 60 coins wins.', durationSec: null, goalCoins: 60, minPlayers: 2, maxPlayers: 8, isRanked: false, isTeam: false, isStorm: false, isCasual: false },
  { id: 2, key: 'free-roam', n: 'Free Roam', d: 'No timer, no goal. Explore together.', durationSec: null, goalCoins: null, minPlayers: 1, maxPlayers: 12, isRanked: false, isTeam: false, isStorm: false, isCasual: true },
  { id: 3, key: 'ranked', n: 'Ranked', d: '120 seconds. Win RP against real players.', durationSec: 120, goalCoins: null, minPlayers: 2, maxPlayers: 6, isRanked: true, isTeam: false, isStorm: false, isCasual: false },
  { id: 4, key: 'team-battle', n: 'Team Battle', d: 'Red vs Blue online players. 2 minutes.', durationSec: 120, goalCoins: null, minPlayers: 2, maxPlayers: 8, isRanked: false, isTeam: true, isStorm: false, isCasual: false },
  { id: 5, key: 'storm', n: 'Storm', d: 'Shrinking safe zone and live lightning.', durationSec: 120, goalCoins: null, minPlayers: 2, maxPlayers: 8, isRanked: false, isTeam: false, isStorm: true, isCasual: false },
];

export const MODE_DISPLAY_ORDER: ModeId[] = [3, 0, 4, 5, 1, 2];

export interface TierDef {
  n: string;
  rp: number;
  c: string;
}

export const TIERS: TierDef[] = [
  { n: 'Bronze', rp: 0, c: '#cd7f32' },
  { n: 'Silver', rp: 100, c: '#c0c8d4' },
  { n: 'Gold', rp: 250, c: '#ffc928' },
  { n: 'Platinum', rp: 450, c: '#5ee0d0' },
  { n: 'Diamond', rp: 700, c: '#6cb6ff' },
  { n: 'Legend', rp: 1000, c: '#ff6bd6' },
];

export type CosmeticSlot = 'f' | 't' | 'c' | 'b' | 'p';

export interface CosmeticItem {
  id: number;
  n: string;
  css?: string;
  c?: string;
  k?: string;
  cost?: number;
  g?: 1;
  lv?: number;
}

export const DECO: Record<CosmeticSlot, CosmeticItem[]> = {
  f: [
    { id: 0, n: 'Plain', css: '#c9cfe8' },
    { id: 1, n: 'Gold', css: 'linear-gradient(135deg,#ffe27a,#d99a12)', cost: 40 },
    { id: 2, n: 'Mint', css: 'linear-gradient(135deg,#8ff0c0,#2fae7c)', cost: 60 },
    { id: 3, n: 'Flame', css: 'linear-gradient(135deg,#ffb347,#ef4d3a)', cost: 100 },
    { id: 4, n: 'Frost', css: 'linear-gradient(135deg,#d8f4ff,#4cc9f0)', cost: 100 },
    { id: 5, n: 'Rainbow', css: 'conic-gradient(#ff6b57,#ffc928,#3ddc97,#4cc9f0,#7b5cff,#ff6b57)', cost: 5, g: 1 },
    { id: 6, n: 'Royal', css: 'linear-gradient(135deg,#7b5cff,#ff6bd6)', cost: 8, g: 1 },
    { id: 7, n: 'Sakura', css: 'linear-gradient(135deg,#ffd0e6,#ff7eb6)', cost: 120 },
    { id: 8, n: 'Ocean', css: 'linear-gradient(135deg,#7fd8ff,#1f6fb5)', cost: 120 },
    { id: 9, n: 'Toxic', css: 'linear-gradient(135deg,#d8ff5a,#2bd36b)', cost: 6, g: 1 },
    { id: 10, n: 'Galaxy', css: 'conic-gradient(#2a1b5e,#7b5cff,#4cc9f0,#2a1b5e)', cost: 10, g: 1 },
    { id: 11, n: 'Obsidian', css: 'linear-gradient(135deg,#3a3a4c,#ffc928,#3a3a4c)', cost: 15, g: 1 },
  ],
  t: [
    { id: 0, n: 'Rookie' },
    { id: 1, n: 'Coin Hunter', cost: 50 },
    { id: 2, n: 'Explorer', cost: 80, lv: 3 },
    { id: 3, n: 'Brawler', cost: 120, lv: 5 },
    { id: 4, n: 'Treasure King', cost: 6, g: 1, lv: 8 },
    { id: 5, n: 'Legend', cost: 15, g: 1, lv: 12 },
    { id: 6, n: 'Pet Lover', cost: 100, lv: 4 },
    { id: 7, n: 'Storm Rider', cost: 150, lv: 6 },
    { id: 8, n: 'Champion', cost: 10, g: 1, lv: 10 },
    { id: 9, n: 'Mythic', cost: 25, g: 1, lv: 18 },
  ],
  c: [
    { id: 0, n: 'Cream', css: '#fff6df' },
    { id: 1, n: 'Sun', css: '#ffc928', cost: 30 },
    { id: 2, n: 'Mint', css: '#3ddc97', cost: 30 },
    { id: 3, n: 'Sky', css: '#4cc9f0', cost: 30 },
    { id: 4, n: 'Coral', css: '#ff8a78', cost: 30 },
    { id: 5, n: 'Aurora', css: 'linear-gradient(90deg,#3ddc97,#4cc9f0,#c77dff)', cost: 4, g: 1 },
    { id: 6, n: 'Pink', css: '#ff9ec4', cost: 30 },
    { id: 7, n: 'Lavender', css: '#c9b8ff', cost: 30 },
    { id: 8, n: 'Lava', css: 'linear-gradient(90deg,#ffc928,#ff6b57,#ff2d6f)', cost: 5, g: 1 },
    { id: 9, n: 'Sea', css: 'linear-gradient(90deg,#4cc9f0,#3d7bff,#7b5cff)', cost: 4, g: 1 },
  ],
  b: [
    { id: 0, n: 'None' },
    { id: 1, n: 'Bolt', k: 's', cost: 40 },
    { id: 2, n: 'Shield', k: 'h', cost: 60 },
    { id: 3, n: 'Star', k: 't', cost: 80 },
    { id: 4, n: 'Heart', k: 'l', cost: 80 },
    { id: 5, n: 'Compass', k: 'o', cost: 100 },
    { id: 6, n: 'Flag', k: 'f', cost: 100 },
    { id: 7, n: 'Clock', k: 'c', cost: 100 },
    { id: 8, n: 'Chat', k: 'b', cost: 60 },
    { id: 9, n: 'Team', k: 'u', cost: 100 },
    { id: 10, n: 'Magnet', k: 'm', cost: 80 },
    { id: 11, n: 'Bonus', k: 'd', cost: 120 },
  ],
  p: [
    { id: 0, n: 'None' },
    { id: 1, n: 'Slime', c: '#6dd47e', cost: 60 },
    { id: 2, n: 'Chick', c: '#ffd25a', cost: 80 },
    { id: 3, n: 'Fox', c: '#ff9a4a', cost: 150 },
    { id: 4, n: 'Ghost', c: '#eef3ff', cost: 8, g: 1 },
    { id: 5, n: 'Dragon', c: '#ef4d4d', cost: 12, g: 1 },
    { id: 6, n: 'Bee', c: '#ffd25a', cost: 120 },
    { id: 7, n: 'Panda', c: '#f4f4f4', cost: 15, g: 1 },
  ],
};

export interface AchievementDef {
  id: string;
  n: string;
  d: string;
  coins: number;
  gems?: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'a1', n: 'First steps', d: 'Finish an online match', coins: 20 },
  { id: 'a2', n: 'Winner', d: 'Win an online match', coins: 40 },
  { id: 'a3', n: 'Collector', d: 'Collect 300 coins in total', coins: 60 },
  { id: 'a4', n: 'Rich round', d: 'Get 40 coins in one match', coins: 50 },
  { id: 'a5', n: 'Rising star', d: 'Reach level 5', coins: 100, gems: 1 },
  { id: 'a6', n: 'Storm survivor', d: 'Win an online Storm match', coins: 150, gems: 3 },
];

export const ORB_SVG_PATHS: Record<PowerUpKey, string> = {
  s: 'M13 2 4 14h6l-1 8 9-12h-6z',
  h: 'M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z',
  m: 'M5 3v8a7 7 0 0 0 14 0V3h-4v8a3 3 0 0 1-6 0V3z',
  d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1 4h-2v4H7v2h4v4h2v-4h4v-2h-4z',
};
