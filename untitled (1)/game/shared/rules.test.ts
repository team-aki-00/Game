import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMapObstacles,
  calculateCoinStealAmount,
  calculateMatchRewards,
  computeLevel,
  computeTierIndex,
  formatTimer,
  getDailyReward,
  getStormRadius,
  resolveEntityCollisions,
  sanitizeLegacySavePreferences,
} from './rules.ts';

test('computeLevel scales XP accurately across thresholds', () => {
  const lv1 = computeLevel(0);
  assert.equal(lv1.level, 1);
  assert.equal(lv1.currentXp, 0);
  assert.equal(lv1.neededXp, 120);

  const lv2 = computeLevel(120);
  assert.equal(lv2.level, 2);
  assert.equal(lv2.currentXp, 0);
  assert.equal(lv2.neededXp, 160);
});

test('computeTierIndex maps RP to exact Trailmates tiers', () => {
  assert.equal(computeTierIndex(0), 0); // Bronze
  assert.equal(computeTierIndex(100), 1); // Silver
  assert.equal(computeTierIndex(250), 2); // Gold
  assert.equal(computeTierIndex(450), 3); // Platinum
  assert.equal(computeTierIndex(700), 4); // Diamond
  assert.equal(computeTierIndex(1200), 5); // Legend
});

test('getDailyReward matches 7-day coin and gem cadence', () => {
  assert.deepEqual(getDailyReward(1), { coins: 20, gems: 0 });
  assert.deepEqual(getDailyReward(3), { coins: 40, gems: 1 });
  assert.deepEqual(getDailyReward(7), { coins: 80, gems: 3 });
});

test('getStormRadius shrinks over time down to safe minimum', () => {
  assert.equal(getStormRadius(120, 120), 2300);
  assert.ok(getStormRadius(60, 120) < 2300);
  assert.equal(getStormRadius(0, 120), 260);
});

test('buildMapObstacles is deterministic and keeps central clearing open', () => {
  const obsA = buildMapObstacles(0);
  const obsB = buildMapObstacles(0);
  assert.deepEqual(obsA, obsB);
  assert.ok(obsA.length > 100);
  const blockedCenter = obsA.some((o) => Math.hypot(o.x - 2400, o.y - 1600) < o.r + 100);
  assert.equal(blockedCenter, false);
});

test('resolveEntityCollisions pushes player outside obstacles and clamps bounds', () => {
  const clamped = resolveEntityCollisions({ x: -50, y: 4000, r: 14 }, []);
  assert.equal(clamped.x, 14);
  assert.equal(clamped.y, 3200 - 14);

  const pushed = resolveEntityCollisions({ x: 500, y: 500, r: 14 }, [
    { x: 500, y: 500, r: 40, t: 'p' },
  ]);
  assert.ok(Math.hypot(pushed.x - 500, pushed.y - 500) >= 40 + 14 * 0.8 - 0.1);
});

test('calculateMatchRewards and coin steal follow original formulas', () => {
  assert.equal(calculateCoinStealAmount(11), 6);
  assert.equal(calculateCoinStealAmount(0), 0);

  const winReward = calculateMatchRewards({
    coinsCollected: 30,
    position: 1,
    totalPlayers: 4,
    foundChest: true,
    isCasual: false,
    isRanked: true,
    isTeamMatch: false,
    playerTeamWon: false,
    quitEarly: false,
  });
  assert.equal(winReward.bankCoins, 40);
  assert.equal(winReward.gems, 4);
  assert.equal(winReward.xp, 85);
  assert.equal(winReward.rpDelta, 25);

  const quitReward = calculateMatchRewards({
    coinsCollected: 12,
    position: 4,
    totalPlayers: 4,
    foundChest: false,
    isCasual: false,
    isRanked: true,
    isTeamMatch: false,
    playerTeamWon: false,
    quitEarly: true,
  });
  assert.equal(quitReward.rpDelta, -10);
});

test('sanitizeLegacySavePreferences strips all untrusted currency and ownership fields', () => {
  const prefs = sanitizeLegacySavePreferences({
    bank: 999999,
    gems: 50000,
    xp: 999999,
    owned: [0, 1, 2, 3, 4],
    snd: 0,
    map: 2,
    mode: 5,
  });
  assert.deepEqual(prefs, {
    soundEnabled: false,
    preferredMapId: 2,
    preferredModeId: 5,
  });
  assert.equal('bank' in prefs, false);
  assert.equal('gems' in prefs, false);
});

test('formatTimer pads seconds cleanly', () => {
  assert.equal(formatTimer(90), '1:30');
  assert.equal(formatTimer(5), '0:05');
  assert.equal(formatTimer(-3), '0:00');
});
