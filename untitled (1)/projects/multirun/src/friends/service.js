'use strict';

const { getPrisma } = require('../database/prisma');
const { publicUserInclude, serializePublicSummary } = require('../database/userMapper');

function orderedPair(a, b) {
  return a < b ? [a, b] : [b, a];
}

async function isBlockedBetween(userA, userB) {
  const prisma = getPrisma();
  const row = await prisma.blockedUser.findFirst({
    where: {
      OR: [
        { blockerId: userA, blockedId: userB },
        { blockerId: userB, blockedId: userA },
      ],
    },
  });
  return Boolean(row);
}

async function searchPlayers(currentUserId, query) {
  const prisma = getPrisma();
  const clean = String(query || '').trim().toLowerCase();
  if (clean.length < 2) return [];

  const users = await prisma.user.findMany({
    where: {
      usernameLower: { contains: clean },
      id: { not: currentUserId },
    },
    take: 20,
    include: publicUserInclude,
  });

  const blocks = await prisma.blockedUser.findMany({
    where: {
      OR: [{ blockerId: currentUserId }, { blockedId: currentUserId }],
    },
  });
  const blockedIds = new Set(
    blocks.map((b) => (b.blockerId === currentUserId ? b.blockedId : b.blockerId)),
  );

  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [{ userAId: currentUserId }, { userBId: currentUserId }],
    },
  });
  const friendIds = new Set(
    friendships.map((f) => (f.userAId === currentUserId ? f.userBId : f.userAId)),
  );

  const requests = await prisma.friendRequest.findMany({
    where: {
      status: 'pending',
      OR: [{ senderId: currentUserId }, { receiverId: currentUserId }],
    },
  });
  const outgoingIds = new Set(
    requests.filter((r) => r.senderId === currentUserId).map((r) => r.receiverId),
  );
  const incomingIds = new Set(
    requests.filter((r) => r.receiverId === currentUserId).map((r) => r.senderId),
  );

  return users
    .filter((u) => !blockedIds.has(u.id))
    .map((u) => {
      let status = 'none';
      if (friendIds.has(u.id)) status = 'friends';
      else if (outgoingIds.has(u.id)) status = 'outgoing';
      else if (incomingIds.has(u.id)) status = 'incoming';
      return serializePublicSummary(u, status);
    });
}

async function listFriendsAndRequests(currentUserId, roomManager) {
  const prisma = getPrisma();

  const [friendships, requests, blocks] = await Promise.all([
    prisma.friendship.findMany({
      where: {
        OR: [{ userAId: currentUserId }, { userBId: currentUserId }],
      },
      include: {
        userA: { include: publicUserInclude },
        userB: { include: publicUserInclude },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.friendRequest.findMany({
      where: {
        status: 'pending',
        OR: [{ senderId: currentUserId }, { receiverId: currentUserId }],
      },
      include: {
        sender: { include: publicUserInclude },
        receiver: { include: publicUserInclude },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.blockedUser.findMany({
      where: { blockerId: currentUserId },
      include: { blocked: { include: publicUserInclude } },
    }),
  ]);

  const friends = friendships.map((f) => {
    const other = f.userAId === currentUserId ? f.userB : f.userA;
    const summary = serializePublicSummary(other, 'friends');
    const activeRoom = roomManager ? roomManager.getRoomForUser(other.id) : null;
    summary.currentRoomCode = activeRoom && !activeRoom.isPrivate ? activeRoom.code : null;
    return { id: f.id, friend: summary, since: f.createdAt.toISOString() };
  });

  const incoming = [];
  const outgoing = [];
  for (const r of requests) {
    if (r.receiverId === currentUserId) {
      incoming.push({
        id: r.id,
        direction: 'incoming',
        player: serializePublicSummary(r.sender, 'incoming'),
        createdAt: r.createdAt.toISOString(),
      });
    } else {
      outgoing.push({
        id: r.id,
        direction: 'outgoing',
        player: serializePublicSummary(r.receiver, 'outgoing'),
        createdAt: r.createdAt.toISOString(),
      });
    }
  }

  return {
    friends,
    incoming,
    outgoing,
    blocked: blocks.map((b) => serializePublicSummary(b.blocked, 'blocked')),
  };
}

async function getFriendUserIds(userId) {
  const prisma = getPrisma();
  const rows = await prisma.friendship.findMany({
    where: { OR: [{ userAId: userId }, { userBId: userId }] },
    select: { userAId: true, userBId: true },
  });
  return rows.map((r) => (r.userAId === userId ? r.userBId : r.userAId));
}

async function sendFriendRequest(senderId, receiverId) {
  if (senderId === receiverId) {
    throw Object.assign(new Error('You cannot send a friend request to yourself.'), { status: 400 });
  }
  const prisma = getPrisma();

  const receiver = await prisma.user.findUnique({ where: { id: receiverId } });
  if (!receiver) throw Object.assign(new Error('Player not found.'), { status: 404 });

  if (await isBlockedBetween(senderId, receiverId)) {
    throw Object.assign(new Error('Cannot send a request to this player.'), { status: 403 });
  }

  const [a, b] = orderedPair(senderId, receiverId);
  const existingFriendship = await prisma.friendship.findUnique({
    where: { userAId_userBId: { userAId: a, userBId: b } },
  });
  if (existingFriendship) {
    throw Object.assign(new Error('You are already friends.'), { status: 409 });
  }

  const pending = await prisma.friendRequest.findFirst({
    where: {
      status: 'pending',
      OR: [
        { senderId, receiverId },
        { senderId: receiverId, receiverId: senderId },
      ],
    },
  });
  if (pending) {
    throw Object.assign(new Error('A pending friend request already exists.'), { status: 409 });
  }

  return prisma.friendRequest.create({
    data: { senderId, receiverId, status: 'pending' },
    include: {
      sender: { include: publicUserInclude },
      receiver: { include: publicUserInclude },
    },
  });
}

async function respondFriendRequest(userId, requestId, action) {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const req = await tx.friendRequest.findUnique({
      where: { id: requestId },
      include: { sender: { include: publicUserInclude }, receiver: { include: publicUserInclude } },
    });
    if (!req || req.status !== 'pending') {
      throw Object.assign(new Error('Friend request not found.'), { status: 404 });
    }

    if (action === 'cancel') {
      if (req.senderId !== userId) throw Object.assign(new Error('Not allowed.'), { status: 403 });
      return tx.friendRequest.update({
        where: { id: requestId },
        data: { status: 'canceled' },
      });
    }

    if (req.receiverId !== userId) {
      throw Object.assign(new Error('Not allowed.'), { status: 403 });
    }

    if (action === 'reject') {
      return tx.friendRequest.update({
        where: { id: requestId },
        data: { status: 'rejected' },
      });
    }

    if (action === 'accept') {
      const [a, b] = orderedPair(req.senderId, req.receiverId);
      await tx.friendRequest.update({
        where: { id: requestId },
        data: { status: 'accepted' },
      });
      await tx.friendship.upsert({
        where: { userAId_userBId: { userAId: a, userBId: b } },
        create: { userAId: a, userBId: b },
        update: {},
      });
      return req;
    }

    throw Object.assign(new Error('Invalid action.'), { status: 400 });
  });
}

async function removeFriend(userId, friendUserId) {
  const prisma = getPrisma();
  const [a, b] = orderedPair(userId, friendUserId);
  await prisma.friendship.deleteMany({
    where: { userAId: a, userBId: b },
  });
}

async function blockPlayer(blockerId, blockedId) {
  if (blockerId === blockedId) {
    throw Object.assign(new Error('You cannot block yourself.'), { status: 400 });
  }
  const prisma = getPrisma();
  const [a, b] = orderedPair(blockerId, blockedId);
  await prisma.$transaction([
    prisma.blockedUser.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      create: { blockerId, blockedId },
      update: {},
    }),
    prisma.friendship.deleteMany({ where: { userAId: a, userBId: b } }),
    prisma.friendRequest.updateMany({
      where: {
        status: 'pending',
        OR: [
          { senderId: blockerId, receiverId: blockedId },
          { senderId: blockedId, receiverId: blockerId },
        ],
      },
      data: { status: 'canceled' },
    }),
  ]);
}

async function unblockPlayer(blockerId, blockedId) {
  const prisma = getPrisma();
  await prisma.blockedUser.deleteMany({ where: { blockerId, blockedId } });
}

module.exports = {
  isBlockedBetween,
  searchPlayers,
  listFriendsAndRequests,
  getFriendUserIds,
  sendFriendRequest,
  respondFriendRequest,
  removeFriend,
  blockPlayer,
  unblockPlayer,
};
