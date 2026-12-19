'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { GameRoomEngine } = require('./engine');
const {
  WORLD_CENTER_X,
  WORLD_CENTER_Y,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  buildMapObstacles,
  computeLevel,
  calculateRankedRpDelta,
} = require('../config/gameData');

function createTestPlayers(count = 2) {
  return Array.from({ length: count }, (_, i) => ({
    id: `00000000-0000-0000-0000-00000000000${i + 1}`,
    username: `Player${i + 1}`,
    equippedSkin: i,
    equippedCosmetics: { f: 0, t: 0, c: 0, b: 0, p: 0 },
  }));
}

test('server-authoritative map generation is deterministic', () => {
  const a = buildMapObstacles(0);
  const b = buildMapObstacles(0);
  assert.deepEqual(a, b);
  assert.ok(a.length > 50);
});

test('players spawn cleanly with no bots and bounded movement', () => {
  const players = createTestPlayers(2);
  const engine = new GameRoomEngine({
    roomId: 'room-1',
    roomCode: 'TEST01',
    modeId: 0,
    mapId: 0,
    players,
  });

  assert.equal(engine.players.size, 2);
  const p1 = engine.players.get(players[0].id);
  const startX = p1.x;
  engine.setPlayerInput(p1.id, 1, 1, 0);
  // Reject stale sequence numbers
  assert.equal(engine.setPlayerInput(p1.id, 0, -1, 0), false);
  for (let i = 0; i < 20; i += 1) engine.step(0.04);
  assert.ok(p1.x > startX);
  assert.ok(p1.x <= WORLD_WIDTH && p1.y <= WORLD_HEIGHT);
});

test('attack steals half victim coins, enforces cooldown, and respects shields', () => {
  const players = createTestPlayers(2);
  const engine = new GameRoomEngine({
    roomId: 'room-2',
    roomCode: 'TEST02',
    modeId: 0,
    mapId: 0,
    players,
  });
  const a = engine.players.get(players[0].id);
  const b = engine.players.get(players[1].id);
  a.x = WORLD_CENTER_X;
  a.y = WORLD_CENTER_Y;
  b.x = WORLD_CENTER_X + 30;
  b.y = WORLD_CENTER_Y;
  b.coins = 11;

  const hitRes = engine.performAction(a.id, 'hit');
  assert.equal(hitRes.ok, true);
  assert.equal(hitRes.hit, true);
  assert.equal(hitRes.stolen, 6);
  assert.equal(b.coins, 5);
  assert.equal(a.coins, 6);

  // Cooldown prevents immediate second hit
  const cdRes = engine.performAction(a.id, 'hit');
  assert.equal(cdRes.ok, false);
  assert.equal(cdRes.reason, 'cooldown');

  // Advance past cooldown and test shield block
  for (let i = 0; i < 25; i += 1) engine.step(0.04);
  b.pw.h = engine.simTime + 5;
  b.x = a.x + 25;
  b.y = a.y;
  const blockRes = engine.performAction(a.id, 'hit');
  assert.equal(blockRes.blocked, true);
});

test('team battle prevents friendly fire between teammates', () => {
  const players = createTestPlayers(2).map((p, idx) => ({ ...p, team: 0 }));
  const engine = new GameRoomEngine({
    roomId: 'room-team',
    roomCode: 'TEAM01',
    modeId: 4,
    mapId: 0,
    players,
  });
  const a = engine.players.get(players[0].id);
  const b = engine.players.get(players[1].id);
  a.team = 0;
  b.team = 0;
  a.x = WORLD_CENTER_X;
  a.y = WORLD_CENTER_Y;
  b.x = WORLD_CENTER_X + 20;
  b.y = WORLD_CENTER_Y;
  b.coins = 10;

  const res = engine.performAction(a.id, 'hit');
  assert.equal(res.hit, false);
  assert.equal(b.coins, 10);
});

test('ranked match completes and computes valid RP and XP', () => {
  let summary = null;
  const players = createTestPlayers(2);
  const engine = new GameRoomEngine({
    roomId: 'room-ranked',
    roomCode: 'RANK01',
    modeId: 3,
    mapId: 0,
    players,
    onEnd: (s) => {
      summary = s;
    },
  });
  engine.players.get(players[0].id).coins = 25;
  engine.players.get(players[1].id).coins = 10;
  engine.finishMatch();
  assert.ok(summary);
  assert.equal(summary.rankings[0].position, 1);
  assert.equal(summary.rankings[0].rpDelta, calculateRankedRpDelta(1, 2, false));
  assert.equal(summary.rankings[1].rpDelta, calculateRankedRpDelta(2, 2, false));
  assert.ok(computeLevel(500) >= 3);
});
