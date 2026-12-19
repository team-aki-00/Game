'use strict';

const crypto = require('crypto');
const {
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
  MODES,
  buildMapObstacles,
  getStormRadius,
  calculateMatchRewards,
} = require('../config/gameData');

/**
 * Pure server-authoritative simulation for a single Trailmates Online match room.
 * Zero bots. Clients send only movement intent (`ix`, `iy`, `seq`) and action requests (`hit`, `boost`).
 */
class GameRoomEngine {
  constructor({ roomId, roomCode, modeId, mapId, players, onEnd, rng = Math.random }) {
    this.roomId = roomId;
    this.roomCode = roomCode;
    this.modeId = modeId;
    this.mode = MODES[modeId] || MODES[0];
    this.mapId = mapId;
    this.rng = rng;
    this.onEnd = onEnd;

    this.obstacles = buildMapObstacles(mapId);
    this.players = new Map();
    this.coins = [];
    this.items = [];
    this.lightnings = [];
    this.floatTexts = [];
    this.nextCoinId = 1;
    this.nextItemId = 1;
    this.nextLightningId = 1;
    this.nextFloatId = 1;

    this.tickCount = 0;
    this.simTime = 0;
    this.timeRemaining = this.mode.durationSec ?? 0;
    this.nextItemSpawn = 2.0;
    this.nextLightningSpawn = 1.2;
    this.ended = false;
    this.startedAt = Date.now();

    this.stormCenter = {
      x: WORLD_CENTER_X + (this.rng() - 0.5) * 900,
      y: WORLD_CENTER_Y + (this.rng() - 0.5) * 600,
    };

    // Spawn players in a balanced ring around the central clearing
    const sorted = [...players];
    sorted.forEach((p, idx) => {
      const angle = (idx / Math.max(1, sorted.length)) * Math.PI * 2;
      const dist = sorted.length === 1 ? 0 : 120;
      const spawn = this.fixPosition({
        x: WORLD_CENTER_X + Math.cos(angle) * dist,
        y: WORLD_CENTER_Y + Math.sin(angle) * dist,
        r: PLAYER_RADIUS,
      });
      const team = this.mode.isTeam ? (p.team === 0 || p.team === 1 ? p.team : idx % 2) : -1;
      this.players.set(p.id, {
        id: p.id,
        n: p.username,
        x: spawn.x,
        y: spawn.y,
        r: PLAYER_RADIUS,
        f: 1,
        mv: false,
        coins: 0,
        sk: p.equippedSkin ?? 0,
        pet: p.equippedCosmetics?.p ?? 0,
        team,
        pw: {},
        cd: 0,
        sw: 0,
        st: 0,
        inv: 0,
        kx: 0,
        ky: 0,
        dr: 0,
        em: null,
        b: null,
        ix: 0,
        iy: 0,
        lastSeq: 0,
        connected: true,
        foundChest: false,
        mission15: false,
        quitEarly: false,
      });
    });

    for (let i = 0; i < MAX_COINS; i += 1) {
      this.spawnCoin();
    }

    let chestPos;
    do {
      chestPos = this.randomOpenPosition();
    } while (Math.hypot(chestPos.x - WORLD_CENTER_X, chestPos.y - WORLD_CENTER_Y) < 350);
    this.chest = { x: chestPos.x, y: chestPos.y, found: false };
  }

  randomOpenPosition() {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const x = 40 + this.rng() * (WORLD_WIDTH - 80);
      const y = 40 + this.rng() * (WORLD_HEIGHT - 80);
      if (!this.obstacles.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + 24)) {
        return { x, y };
      }
    }
    return { x: WORLD_CENTER_X, y: WORLD_CENTER_Y };
  }

  fixPosition(e) {
    let x = e.x;
    let y = e.y;
    for (let i = 0; i < this.obstacles.length; i += 1) {
      const o = this.obstacles[i];
      const dx = x - o.x;
      const dy = y - o.y;
      const d = Math.hypot(dx, dy);
      const m = o.r + e.r * 0.8;
      if (d < m) {
        if (d === 0) {
          x = o.x + m;
        } else {
          x = o.x + (dx / d) * m;
          y = o.y + (dy / d) * m;
        }
      }
    }
    x = Math.max(e.r, Math.min(WORLD_WIDTH - e.r, x));
    y = Math.max(e.r, Math.min(WORLD_HEIGHT - e.r, y));
    return { x, y };
  }

  spawnCoin() {
    const p = this.randomOpenPosition();
    this.coins.push({
      id: this.nextCoinId++,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      v: this.rng() < 0.12 ? 5 : 1,
      ph: Math.round(this.rng() * 628) / 100,
    });
  }

  addFloatText(x, y, text, duration = 0.9) {
    this.floatTexts.push({
      id: this.nextFloatId++,
      x: Math.round(x),
      y: Math.round(y),
      s: text,
      expiresAt: this.simTime + duration,
    });
    if (this.floatTexts.length > 40) this.floatTexts.shift();
  }

  isPowerUpActive(player, key) {
    return (player.pw[key] || 0) > this.simTime;
  }

  setPlayerInput(userId, seq, ix, iy) {
    const p = this.players.get(userId);
    if (!p || this.ended) return false;
    if (seq < p.lastSeq) return false; // ignore out-of-order stale packets
    let dx = Number(ix) || 0;
    let dy = Number(iy) || 0;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    p.ix = dx;
    p.iy = dy;
    p.lastSeq = seq;
    return true;
  }

  performAction(userId, action) {
    const p = this.players.get(userId);
    if (!p || this.ended || !p.connected) return { ok: false, reason: 'unavailable' };

    if (action === 'hit') {
      return this.performHit(p);
    }
    if (action === 'boost') {
      return this.performBoost(p);
    }
    return { ok: false, reason: 'invalid_action' };
  }

  performHit(attacker) {
    if (this.simTime < attacker.cd || this.simTime < attacker.st) {
      return { ok: false, reason: 'cooldown' };
    }
    attacker.cd = this.simTime + HIT_COOLDOWN;
    attacker.sw = this.simTime + 0.25;

    let victim = null;
    let bestDist = HIT_RANGE;
    for (const candidate of this.players.values()) {
      if (candidate.id === attacker.id || !candidate.connected) continue;
      if (attacker.team >= 0 && candidate.team === attacker.team) continue; // friendly fire off
      const d = Math.hypot(candidate.x - attacker.x, candidate.y - attacker.y);
      if (d < bestDist) {
        bestDist = d;
        victim = candidate;
      }
    }

    if (!victim) return { ok: true, hit: false };

    if (this.isPowerUpActive(victim, 'h')) {
      victim.pw.h = 0;
      this.addFloatText(victim.x, victim.y, 'BLOCK!', 0.9);
      return { ok: true, hit: true, blocked: true, victimId: victim.id };
    }

    if (this.simTime < victim.inv) {
      return { ok: true, hit: false, reason: 'invulnerable' };
    }

    const stolen = Math.ceil(victim.coins / 2);
    const dx = victim.x - attacker.x;
    const dy = victim.y - attacker.y;
    const d = Math.hypot(dx, dy) || 1;
    victim.coins -= stolen;
    attacker.coins += stolen;
    victim.st = this.simTime + HIT_STUN;
    victim.inv = this.simTime + HIT_INVULNERABLE;
    victim.kx = (dx / d) * KNOCKBACK_SPEED;
    victim.ky = (dy / d) * KNOCKBACK_SPEED;

    if (stolen > 0) {
      this.addFloatText(victim.x, victim.y, `-${stolen}`, 0.9);
      this.addFloatText(attacker.x, attacker.y, `+${stolen}`, 0.9);
    }

    return { ok: true, hit: true, stolen, victimId: victim.id, victimName: victim.n, attackerName: attacker.n };
  }

  performBoost(player) {
    if (this.isPowerUpActive(player, 's')) return { ok: false, reason: 'already_boosted' };
    if (player.coins < BOOST_COST) return { ok: false, reason: 'insufficient_coins' };
    player.coins -= BOOST_COST;
    player.pw.s = this.simTime + BOOST_DURATION;
    this.addFloatText(player.x, player.y, `-${BOOST_COST}`, 0.9);
    return { ok: true };
  }

  setQuickChat(userId, message) {
    const p = this.players.get(userId);
    if (!p) return false;
    p.b = { s: message, u: this.simTime + 3.0 };
    return true;
  }

  setEmote(userId, emoteKey) {
    const p = this.players.get(userId);
    if (!p) return false;
    p.em = { k: emoteKey, u: this.simTime + 2.2 };
    if (emoteKey === 'laugh') p.b = { s: 'ha ha!', u: this.simTime + 2.5 };
    return true;
  }

  setPlayerConnected(userId, connected) {
    const p = this.players.get(userId);
    if (!p) return;
    p.connected = connected;
    if (!connected) {
      p.ix = 0;
      p.iy = 0;
    }
  }

  markPlayerQuitEarly(userId) {
    const p = this.players.get(userId);
    if (!p) return;
    p.connected = false;
    p.quitEarly = true;
    p.ix = 0;
    p.iy = 0;
  }

  getStormRadius() {
    if (!this.mode.isStorm) return 9999;
    return getStormRadius(this.timeRemaining, this.mode.durationSec || 120);
  }

  step(rawDt) {
    if (this.ended) return null;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.simTime += dt;
    this.tickCount += 1;

    if (this.mode.durationSec !== null) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    }

    const stormRadius = this.getStormRadius();

    // Update players
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      const len = Math.hypot(p.ix, p.iy);
      p.mv = len > 0.1;
      if (p.ix) p.f = p.ix > 0 ? 1 : -1;

      const speed =
        PLAYER_BASE_SPEED *
        (this.isPowerUpActive(p, 's') ? BOOST_MULTIPLIER : 1) *
        (this.simTime < p.st ? 0 : 1);
      p.x += p.ix * speed * dt;
      p.y += p.iy * speed * dt;

      // Knockback decay
      p.x += p.kx * dt;
      p.y += p.ky * dt;
      const kbDecay = Math.max(0, 1 - dt * 9);
      p.kx *= kbDecay;
      p.ky *= kbDecay;

      const fixed = this.fixPosition(p);
      p.x = fixed.x;
      p.y = fixed.y;

      // Magnet power-up pulls nearby coins
      if (this.isPowerUpActive(p, 'm')) {
        for (const c of this.coins) {
          const dx = p.x - c.x;
          const dy = p.y - c.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 170) {
            c.x += (dx / d) * 260 * dt;
            c.y += (dy / d) * 260 * dt;
          }
        }
      }

      // Collect power-up orbs
      for (let i = this.items.length - 1; i >= 0; i -= 1) {
        const item = this.items[i];
        if (Math.hypot(item.x - p.x, item.y - p.y) < p.r + 14) {
          p.pw[item.k] = this.simTime + POWER_UPS[item.k].duration;
          this.addFloatText(item.x, item.y, POWER_UPS[item.k].name, 1.0);
          this.items.splice(i, 1);
        }
      }

      // Collect coins
      for (let i = this.coins.length - 1; i >= 0; i -= 1) {
        const coin = this.coins[i];
        if (Math.hypot(coin.x - p.x, coin.y - p.y) < p.r + 9) {
          const amount = coin.v * (this.isPowerUpActive(p, 'd') ? 2 : 1);
          p.coins += amount;
          this.addFloatText(coin.x, coin.y, `+${amount}`, 0.8);
          this.coins.splice(i, 1);
          this.spawnCoin();
        }
      }

      // First mission: 15 coins (+5 bonus)
      if (!p.mission15 && p.coins >= 15) {
        p.mission15 = true;
        p.coins += 5;
        this.addFloatText(p.x, p.y - 12, 'MISSION +5', 1.2);
      }

      // Treasure chest
      if (!this.chest.found && Math.hypot(this.chest.x - p.x, this.chest.y - p.y) < 30) {
        this.chest.found = true;
        p.foundChest = true;
        p.coins += 15;
        this.addFloatText(this.chest.x, this.chest.y, 'CHEST +15', 1.3);
      }

      // Storm damage outside safe zone
      if (this.mode.isStorm && Math.hypot(p.x - this.stormCenter.x, p.y - this.stormCenter.y) > stormRadius) {
        p.dr += dt;
        if (p.dr >= 1) {
          p.dr = 0;
          if (p.coins > 0) {
            p.coins = Math.max(0, p.coins - 2);
            this.addFloatText(p.x, p.y, '-2', 0.8);
          }
        }
      }
    }

    // Spawn power-up orbs
    this.nextItemSpawn -= dt;
    if (this.nextItemSpawn <= 0) {
      this.nextItemSpawn = 3 + this.rng() * 3;
      if (this.items.length < MAX_ITEMS) {
        const pos = this.randomOpenPosition();
        const keys = ['s', 'h', 'm', 'd'];
        this.items.push({
          id: this.nextItemId++,
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          k: keys[Math.floor(this.rng() * 4)],
          ph: Math.round(this.rng() * 628) / 100,
        });
      }
    }

    // Storm lightning strikes
    if (this.mode.isStorm) {
      this.nextLightningSpawn -= dt;
      if (this.nextLightningSpawn <= 0) {
        this.nextLightningSpawn = 0.7 + this.rng() * 1.1;
        // Strike near a random player outside the safe zone if possible
        const playersArr = Array.from(this.players.values()).filter((p) => p.connected);
        if (playersArr.length > 0) {
          const target = playersArr[Math.floor(this.rng() * playersArr.length)];
          const angle = this.rng() * Math.PI * 2;
          const dist = 30 + this.rng() * 140;
          const lx = Math.max(60, Math.min(WORLD_WIDTH - 60, target.x + Math.cos(angle) * dist));
          const ly = Math.max(60, Math.min(WORLD_HEIGHT - 60, target.y + Math.sin(angle) * dist));
          if (Math.hypot(lx - this.stormCenter.x, ly - this.stormCenter.y) > stormRadius + 20) {
            this.lightnings.push({
              id: this.nextLightningId++,
              x: Math.round(lx),
              y: Math.round(ly),
              strikeAt: this.simTime + 0.8,
              done: false,
            });
          }
        }
      }
      for (let i = this.lightnings.length - 1; i >= 0; i -= 1) {
        const bolt = this.lightnings[i];
        if (!bolt.done && this.simTime >= bolt.strikeAt) {
          bolt.done = true;
          for (const p of this.players.values()) {
            if (p.connected && Math.hypot(p.x - bolt.x, p.y - bolt.y) < 46) {
              p.coins = Math.max(0, p.coins - 3);
              p.st = this.simTime + 0.6;
              this.addFloatText(p.x, p.y, '-3', 0.9);
            }
          }
        }
        if (this.simTime - bolt.strikeAt > 0.35) {
          this.lightnings.splice(i, 1);
        }
      }
    }

    // Expire float texts
    this.floatTexts = this.floatTexts.filter((f) => f.expiresAt > this.simTime);

    // Check end conditions
    const timerEnded = this.mode.durationSec !== null && this.timeRemaining <= 0;
    const goalReached =
      this.mode.goalCoins !== null &&
      Array.from(this.players.values()).some((p) => p.coins >= this.mode.goalCoins);

    if (timerEnded || goalReached) {
      return this.finishMatch();
    }
    return null;
  }

  finishMatch() {
    if (this.ended) return null;
    this.ended = true;

    const sorted = Array.from(this.players.values()).sort((a, b) => b.coins - a.coins);
    const teamScores = this.mode.isTeam ? [0, 0] : null;
    if (teamScores) {
      for (const p of sorted) {
        if (p.team === 0 || p.team === 1) teamScores[p.team] += p.coins;
      }
    }
    const winningTeam =
      teamScores === null
        ? -1
        : teamScores[0] === teamScores[1]
          ? -1
          : teamScores[1] > teamScores[0]
            ? 1
            : 0;

    const rankings = sorted.map((p, idx) => {
      const position = idx + 1;
      const rewards = calculateMatchRewards({
        coinsCollected: p.coins,
        position,
        totalPlayers: sorted.length,
        foundChest: p.foundChest,
        isCasual: this.mode.isCasual,
        isRanked: this.mode.isRanked,
        isTeamMatch: this.mode.isTeam,
        playerTeamWon: winningTeam >= 0 && p.team === winningTeam,
        quitEarly: p.quitEarly,
      });
      return {
        userId: p.id,
        username: p.n,
        position,
        coins: p.coins,
        team: p.team,
        skin: p.sk,
        foundChest: p.foundChest,
        quitEarly: p.quitEarly,
        xpGained: rewards.xp,
        rpDelta: rewards.rpDelta,
        coinsAwarded: rewards.bankCoins,
        gemsAwarded: rewards.gems,
      };
    });

    const summary = {
      matchId: crypto.randomUUID(),
      roomId: this.roomId,
      roomCode: this.roomCode,
      modeId: this.modeId,
      mapId: this.mapId,
      endedAt: new Date().toISOString(),
      rankings,
      teamScores,
      winningTeam,
    };

    if (typeof this.onEnd === 'function') {
      this.onEnd(summary);
    }
    return summary;
  }

  getSnapshot() {
    const players = [];
    const missionsByPlayer = {};
    const lastSeqByPlayer = {};
    const teamScores = this.mode.isTeam ? [0, 0] : null;

    for (const p of this.players.values()) {
      const activePw = {};
      for (const k of ['s', 'h', 'm', 'd']) {
        if ((p.pw[k] || 0) > this.simTime) {
          activePw[k] = Math.round((p.pw[k] - this.simTime) * 10) / 10;
        }
      }
      if (teamScores && (p.team === 0 || p.team === 1)) {
        teamScores[p.team] += p.coins;
      }
      players.push({
        id: p.id,
        n: p.n,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        f: p.f,
        mv: p.mv,
        coins: p.coins,
        sk: p.sk,
        pet: p.pet,
        team: p.team,
        pw: activePw,
        cd: Math.max(0, Math.round((p.cd - this.simTime) * 100) / 100),
        sw: Math.max(0, Math.round((p.sw - this.simTime) * 100) / 100),
        st: Math.max(0, Math.round((p.st - this.simTime) * 100) / 100),
        inv: Math.max(0, Math.round((p.inv - this.simTime) * 100) / 100),
        em: p.em && p.em.u > this.simTime ? { k: p.em.k, u: p.em.u - this.simTime } : null,
        b: p.b && p.b.u > this.simTime ? { s: p.b.s, u: p.b.u - this.simTime } : null,
      });
      missionsByPlayer[p.id] = { coins15: p.mission15, chest: p.foundChest };
      lastSeqByPlayer[p.id] = p.lastSeq;
    }

    return {
      tick: this.tickCount,
      serverTime: Math.round(this.simTime * 1000),
      roomId: this.roomId,
      roomCode: this.roomCode,
      modeId: this.modeId,
      mapId: this.mapId,
      timeRemaining: Math.round(this.timeRemaining * 10) / 10,
      players,
      coins: this.coins,
      items: this.items,
      chest: this.chest,
      storm: this.mode.isStorm
        ? {
            centerX: Math.round(this.stormCenter.x),
            centerY: Math.round(this.stormCenter.y),
            radius: Math.round(this.getStormRadius()),
            lightnings: this.lightnings.map((l) => ({
              id: l.id,
              x: l.x,
              y: l.y,
              strikeAt: Math.round((l.strikeAt - this.simTime) * 100) / 100,
              done: l.done,
            })),
          }
        : null,
      floatTexts: this.floatTexts.map((f) => ({
        id: f.id,
        x: f.x,
        y: f.y,
        s: f.s,
        expiresAt: Math.round((f.expiresAt - this.simTime) * 100) / 100,
      })),
      missionsByPlayer,
      lastSeqByPlayer,
      teamScores,
    };
  }
}

module.exports = { GameRoomEngine };
