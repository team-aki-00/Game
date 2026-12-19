'use strict';

const { getPrisma } = require('./prisma');
const {
  SKINS,
  DECO,
  ACHIEVEMENTS,
  computeLevel,
  computeTierName,
  getDailyReward,
  utcDayKey,
} = require('../config/gameData');

function formatCosmetics(profile) {
  return {
    f: profile?.frameId ?? 0,
    t: profile?.titleId ?? 0,
    c: profile?.nameColorId ?? 0,
    b: profile?.badgeId ?? 0,
    p: profile?.petId ?? 0,
  };
}

function formatOwnership(inventoryRows) {
  const ownedSkins = new Set([0]);
  const ownedCosmetics = {
    f: new Set([0]),
    t: new Set([0]),
    c: new Set([0]),
    b: new Set([0]),
    p: new Set([0]),
  };
  for (const row of inventoryRows || []) {
    if (row.category === 'skin') ownedSkins.add(row.itemId);
    else if (ownedCosmetics[row.category]) ownedCosmetics[row.category].add(row.itemId);
  }
  return {
    ownedSkins: Array.from(ownedSkins).sort((a, b) => a - b),
    ownedCosmetics: {
      f: Array.from(ownedCosmetics.f).sort((a, b) => a - b),
      t: Array.from(ownedCosmetics.t).sort((a, b) => a - b),
      c: Array.from(ownedCosmetics.c).sort((a, b) => a - b),
      b: Array.from(ownedCosmetics.b).sort((a, b) => a - b),
      p: Array.from(ownedCosmetics.p).sort((a, b) => a - b),
    },
  };
}

function serializeFullUser(user) {
  const prog = user.progression || {};
  const cur = user.currency || {};
  const prof = user.profile || {};
  const pres = user.presence || {};
  const ownership = formatOwnership(user.inventory);
  const today = utcDayKey();
  const rp = prog.rp ?? 0;
  const xp = prog.xp ?? 0;
  const level = computeLevel(xp);

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    bankCoins: cur.bankCoins ?? 0,
    gems: cur.gems ?? 0,
    xp,
    level,
    rp,
    tier: computeTierName(rp),
    wins: prog.wins ?? 0,
    matchesPlayed: prog.matchesPlayed ?? 0,
    bestRoundCoins: prog.bestRoundCoins ?? 0,
    totalCoinsCollected: prog.totalCoinsCollected ?? 0,
    stormWins: prog.stormWins ?? 0,
    equippedSkin: prof.equippedSkin ?? 0,
    ownedSkins: ownership.ownedSkins,
    equippedCosmetics: formatCosmetics(prof),
    ownedCosmetics: ownership.ownedCosmetics,
    claimedAchievements: (user.achievements || []).map((a) => a.achievementId),
    dailyStreak: prog.dailyStreak ?? 0,
    dailyClaimedToday: prog.lastDailyClaimDate === today,
    soundEnabled: prof.soundEnabled ?? true,
    preferredMapId: prof.preferredMapId ?? 0,
    preferredModeId: prof.preferredModeId ?? 0,
    presence: pres.status || 'offline',
    currentRoomId: pres.currentRoomId || null,
    createdAt: user.createdAt ? user.createdAt.toISOString() : new Date().toISOString(),
  };
}

// Public summary NEVER exposes email, tokens, or private account fields.
function serializePublicSummary(user, friendshipStatus) {
  const prog = user.progression || {};
  const prof = user.profile || {};
  const pres = user.presence || {};
  const rp = prog.rp ?? 0;
  return {
    id: user.id,
    username: user.username,
    level: computeLevel(prog.xp ?? 0),
    rp,
    tier: computeTierName(rp),
    wins: prog.wins ?? 0,
    matchesPlayed: prog.matchesPlayed ?? 0,
    bestRoundCoins: prog.bestRoundCoins ?? 0,
    totalCoinsCollected: prog.totalCoinsCollected ?? 0,
    equippedSkin: prof.equippedSkin ?? 0,
    equippedCosmetics: formatCosmetics(prof),
    presence: pres.status || 'offline',
    friendshipStatus,
  };
}

const fullUserInclude = {
  profile: true,
  currency: true,
  progression: true,
  presence: true,
  inventory: true,
  achievements: true,
};

const publicUserInclude = {
  profile: true,
  progression: true,
  presence: true,
};

async function getFullUserById(userId) {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: fullUserInclude,
  });
  return user ? serializeFullUser(user) : null;
}

async function getPublicUserById(userId) {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: publicUserInclude,
  });
  return user ? serializePublicSummary(user) : null;
}

async function purchaseOrEquipItem(userId, category, itemId) {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      include: fullUserInclude,
    });
    if (!user) throw Object.assign(new Error('Account not found.'), { status: 404 });

    let itemDef;
    if (category === 'skin') {
      itemDef = SKINS.find((s) => s.id === itemId);
    } else {
      itemDef = DECO[category]?.find((d) => d.id === itemId);
    }
    if (!itemDef) throw Object.assign(new Error('Item does not exist.'), { status: 400 });

    const level = computeLevel(user.progression?.xp ?? 0);
    const alreadyOwned =
      itemId === 0 ||
      user.inventory.some((i) => i.category === category && i.itemId === itemId);

    if (!alreadyOwned) {
      if (itemDef.lv && level < itemDef.lv) {
        throw Object.assign(
          new Error(`Reach LV ${itemDef.lv} to unlock this item.`),
          { status: 403 },
        );
      }
      const cost = itemDef.cost || 0;
      const isGems = Boolean(itemDef.g);
      const balance = isGems ? user.currency.gems : user.currency.bankCoins;
      if (balance < cost) {
        throw Object.assign(
          new Error(`Not enough ${isGems ? 'gems' : 'coins'}.`),
          { status: 400 },
        );
      }

      // Atomic conditional debit prevents double-spend races
      const updated = await tx.playerCurrency.updateMany({
        where: isGems
          ? { userId, gems: { gte: cost } }
          : { userId, bankCoins: { gte: cost } },
        data: isGems
          ? { gems: { decrement: cost } }
          : { bankCoins: { decrement: cost } },
      });
      if (updated.count !== 1) {
        throw Object.assign(new Error('Insufficient balance.'), { status: 409 });
      }

      await tx.playerInventoryItem.create({
        data: { userId, category, itemId },
      });
    }

    const profileFieldMap = {
      skin: 'equippedSkin',
      f: 'frameId',
      t: 'titleId',
      c: 'nameColorId',
      b: 'badgeId',
      p: 'petId',
    };

    await tx.userProfile.update({
      where: { userId },
      data: { [profileFieldMap[category]]: itemId },
    });

    const refreshed = await tx.user.findUnique({
      where: { id: userId },
      include: fullUserInclude,
    });
    return serializeFullUser(refreshed);
  });
}

async function claimDailyReward(userId) {
  const prisma = getPrisma();
  const now = new Date();
  const today = utcDayKey(now);
  const yesterday = utcDayKey(new Date(now.getTime() - 86_400_000));

  return prisma.$transaction(async (tx) => {
    const existing = await tx.dailyRewardClaim.findUnique({
      where: { userId_dayKey: { userId, dayKey: today } },
    });
    if (existing) {
      throw Object.assign(new Error('Daily reward already claimed today.'), { status: 409 });
    }

    const prog = await tx.playerProgression.findUnique({ where: { userId } });
    const nextStreak =
      prog?.lastDailyClaimDate === yesterday ? (prog.dailyStreak || 0) + 1 : 1;
    const reward = getDailyReward(nextStreak);

    await tx.dailyRewardClaim.create({
      data: {
        userId,
        dayKey: today,
        streakDay: nextStreak,
        coins: reward.coins,
        gems: reward.gems,
      },
    });

    await tx.playerProgression.update({
      where: { userId },
      data: { dailyStreak: nextStreak, lastDailyClaimDate: today },
    });

    await tx.playerCurrency.update({
      where: { userId },
      data: {
        bankCoins: { increment: reward.coins },
        gems: { increment: reward.gems },
      },
    });

    const refreshed = await tx.user.findUnique({
      where: { id: userId },
      include: fullUserInclude,
    });
    return {
      reward,
      streak: nextStreak,
      user: serializeFullUser(refreshed),
    };
  });
}

async function claimAchievement(userId, achievementId) {
  const def = ACHIEVEMENTS.find((a) => a.id === achievementId);
  if (!def) throw Object.assign(new Error('Achievement not found.'), { status: 404 });

  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.playerAchievement.findUnique({
      where: { userId_achievementId: { userId, achievementId } },
    });
    if (existing) {
      throw Object.assign(new Error('Achievement already claimed.'), { status: 409 });
    }

    const prog = await tx.playerProgression.findUnique({ where: { userId } });
    if (!prog) throw Object.assign(new Error('Player progression not found.'), { status: 404 });
    const stats = { ...prog, level: computeLevel(prog.xp) };
    if (!def.check(stats)) {
      throw Object.assign(new Error('Achievement requirements not met yet.'), { status: 400 });
    }

    await tx.playerAchievement.create({
      data: { userId, achievementId },
    });

    await tx.playerCurrency.update({
      where: { userId },
      data: {
        bankCoins: { increment: def.coins },
        gems: { increment: def.gems || 0 },
      },
    });

    const refreshed = await tx.user.findUnique({
      where: { id: userId },
      include: fullUserInclude,
    });
    return serializeFullUser(refreshed);
  });
}

async function persistMatchResults(result) {
  const prisma = getPrisma();
  try {
    await prisma.$transaction(async (tx) => {
      const match = await tx.matchRecord.create({
        data: {
          roomId: result.isPersistentRoom ? result.roomId : null,
          modeId: result.modeId,
          mapId: result.mapId,
          winningTeam: result.winningTeam >= 0 ? result.winningTeam : null,
          endedAt: new Date(result.endedAt),
        },
      });

      for (const r of result.rankings) {
        const currentProg = await tx.playerProgression.findUnique({
          where: { userId: r.userId },
        });
        if (!currentProg) continue;

        const nextXp = currentProg.xp + r.xpGained;
        const nextLevel = computeLevel(nextXp);
        const nextRp = Math.max(0, currentProg.rp + r.rpDelta);
        const won = r.position === 1 && result.rankings.length > 1 && !r.quitEarly;
        const stormWin = won && result.modeId === 5;
        const nextWins = currentProg.wins + (won ? 1 : 0);
        const nextMatches = currentProg.matchesPlayed + 1;
        const nextBest = Math.max(currentProg.bestRoundCoins, r.coins);
        const nextTotalCoins = currentProg.totalCoinsCollected + r.coins;

        await tx.matchParticipant.create({
          data: {
            matchId: match.id,
            userId: r.userId,
            position: r.position,
            coins: r.coins,
            team: r.team,
            foundChest: Boolean(r.foundChest),
            quitEarly: Boolean(r.quitEarly),
            xpGained: r.xpGained,
            rpDelta: r.rpDelta,
            coinsAwarded: r.coinsAwarded,
            gemsAwarded: r.gemsAwarded,
          },
        });

        await tx.playerProgression.update({
          where: { userId: r.userId },
          data: {
            xp: nextXp,
            level: nextLevel,
            rp: nextRp,
            wins: nextWins,
            matchesPlayed: nextMatches,
            bestRoundCoins: nextBest,
            totalCoinsCollected: nextTotalCoins,
            stormWins: currentProg.stormWins + (stormWin ? 1 : 0),
          },
        });

        await tx.leaderboardStat.upsert({
          where: { userId: r.userId },
          create: {
            userId: r.userId,
            rp: nextRp,
            wins: nextWins,
            level: nextLevel,
            totalCoinsCollected: nextTotalCoins,
          },
          update: {
            rp: nextRp,
            wins: nextWins,
            level: nextLevel,
            totalCoinsCollected: nextTotalCoins,
          },
        });

        await tx.playerCurrency.update({
          where: { userId: r.userId },
          data: {
            bankCoins: { increment: r.coinsAwarded },
            gems: { increment: r.gemsAwarded },
          },
        });
      }
    });
  } catch (err) {
    console.error('[Trailmates DB] Failed to persist match results:', err.message);
  }
}

async function getLeaderboard(category = 'rp', limit = 50) {
  const prisma = getPrisma();
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const orderByMap = {
    rp: { rp: 'desc' },
    wins: { wins: 'desc' },
    level: { level: 'desc' },
    coins: { totalCoinsCollected: 'desc' },
  };
  const orderBy = orderByMap[category] || orderByMap.rp;

  const rows = await prisma.playerProgression.findMany({
    take: safeLimit,
    orderBy: [orderBy, { rp: 'desc' }],
    include: {
      user: {
        include: publicUserInclude,
      },
    },
  });

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row.userId,
    username: row.user.username,
    level: computeLevel(row.xp),
    rp: row.rp,
    tier: computeTierName(row.rp),
    wins: row.wins,
    totalCoinsCollected: row.totalCoinsCollected,
    equippedSkin: row.user.profile?.equippedSkin ?? 0,
    equippedCosmetics: formatCosmetics(row.user.profile),
    presence: row.user.presence?.status || 'offline',
  }));
}

module.exports = {
  fullUserInclude,
  publicUserInclude,
  serializeFullUser,
  serializePublicSummary,
  getFullUserById,
  getPublicUserById,
  purchaseOrEquipItem,
  claimDailyReward,
  claimAchievement,
  persistMatchResults,
  getLeaderboard,
};
