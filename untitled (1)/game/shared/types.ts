import type { CosmeticSlot, EmoteKey, ModeId, PowerUpKey } from './constants';

export type PresenceStatus = 'offline' | 'online' | 'in_lobby' | 'in_match';

export interface PlayerCosmetics {
  f: number;
  t: number;
  c: number;
  b: number;
  p: number;
}

export interface PlayerCosmeticOwnership {
  f: number[];
  t: number[];
  c: number[];
  b: number[];
  p: number[];
}

export interface UserProfile {
  id: string;
  username: string;
  email?: string;
  emailVerified?: boolean;
  bankCoins: number;
  gems: number;
  xp: number;
  level: number;
  rp: number;
  tier: string;
  wins: number;
  matchesPlayed: number;
  bestRoundCoins: number;
  totalCoinsCollected: number;
  stormWins: number;
  equippedSkin: number;
  ownedSkins: number[];
  equippedCosmetics: PlayerCosmetics;
  ownedCosmetics: PlayerCosmeticOwnership;
  claimedAchievements: string[];
  dailyStreak: number;
  dailyClaimedToday: boolean;
  soundEnabled: boolean;
  presence: PresenceStatus;
  currentRoomId?: string | null;
  createdAt: string;
}

export interface PublicPlayerSummary {
  id: string;
  username: string;
  level: number;
  rp: number;
  tier: string;
  wins: number;
  matchesPlayed: number;
  bestRoundCoins: number;
  totalCoinsCollected: number;
  equippedSkin: number;
  equippedCosmetics: PlayerCosmetics;
  presence: PresenceStatus;
  currentRoomCode?: string | null;
  friendshipStatus?: 'none' | 'friends' | 'outgoing' | 'incoming' | 'blocked';
}

export interface FriendRecord {
  id: string;
  friend: PublicPlayerSummary;
  since: string;
}

export interface FriendRequestRecord {
  id: string;
  direction: 'incoming' | 'outgoing';
  player: PublicPlayerSummary;
  createdAt: string;
}

export interface GameInvitation {
  id: string;
  roomId: string;
  roomCode: string;
  modeId: ModeId;
  mapId: number;
  inviter: PublicPlayerSummary;
  expiresAt: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
}

export interface RoomMember {
  id: string;
  username: string;
  equippedSkin: number;
  equippedCosmetics: PlayerCosmetics;
  level: number;
  rp: number;
  tier: string;
  isOwner: boolean;
  ready: boolean;
  connected: boolean;
  team: -1 | 0 | 1;
}

export interface RoomState {
  id: string;
  code: string;
  isPrivate: boolean;
  ownerId: string;
  modeId: ModeId;
  mapId: number;
  maxPlayers: number;
  status: 'waiting' | 'starting' | 'playing' | 'ended';
  players: RoomMember[];
  createdAt: string;
}

export interface SnapshotPlayer {
  id: string;
  n: string;
  x: number;
  y: number;
  f: number;
  mv: boolean;
  coins: number;
  sk: number;
  pet: number;
  team: -1 | 0 | 1;
  pw: Partial<Record<PowerUpKey, number>>;
  cd: number;
  sw: number;
  st: number;
  inv: number;
  em?: { k: EmoteKey; u: number } | null;
  b?: { s: string; u: number } | null;
}

export interface SnapshotCoin {
  id: number;
  x: number;
  y: number;
  v: 1 | 5;
  ph: number;
}

export interface SnapshotItem {
  id: number;
  x: number;
  y: number;
  k: PowerUpKey;
  ph: number;
}

export interface SnapshotLightning {
  id: number;
  x: number;
  y: number;
  strikeAt: number;
  done: boolean;
}

export interface SnapshotFloatText {
  id: number;
  x: number;
  y: number;
  s: string;
  expiresAt: number;
}

export interface GameSnapshot {
  tick: number;
  serverTime: number;
  roomId: string;
  roomCode: string;
  modeId: ModeId;
  mapId: number;
  timeRemaining: number;
  players: SnapshotPlayer[];
  coins: SnapshotCoin[];
  items: SnapshotItem[];
  chest: { x: number; y: number; found: boolean };
  storm: { centerX: number; centerY: number; radius: number; lightnings: SnapshotLightning[] } | null;
  floatTexts: SnapshotFloatText[];
  missionsByPlayer?: Record<string, { coins15: boolean; chest: boolean }>;
  lastSeqByPlayer?: Record<string, number>;
  teamScores?: [number, number] | null;
}

export interface MatchResultSummary {
  matchId: string;
  modeId: ModeId;
  mapId: number;
  endedAt: string;
  rankings: Array<{
    userId: string;
    username: string;
    position: number;
    coins: number;
    team: -1 | 0 | 1;
    skin: number;
    xpGained: number;
    rpDelta: number;
    coinsAwarded: number;
    gemsAwarded: number;
  }>;
  teamScores?: [number, number] | null;
  winningTeam?: -1 | 0 | 1;
}

export interface ChatMessage {
  id: string;
  scope: 'lobby' | 'room' | 'dm' | 'match';
  senderId: string;
  senderUsername: string;
  recipientId?: string;
  roomId?: string;
  body: string;
  createdAt: string;
  delivered?: boolean;
}

export type LeaderboardCategory = 'rp' | 'wins' | 'level' | 'coins';

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  level: number;
  rp: number;
  tier: string;
  wins: number;
  totalCoinsCollected: number;
  equippedSkin: number;
  equippedCosmetics: PlayerCosmetics;
  presence: PresenceStatus;
}

export interface ShopPurchaseRequest {
  category: 'skin' | CosmeticSlot;
  itemId: number;
}
