import prisma from "../config/database.js";
import { ApiError } from "../utils/api-error.js";

const safeUser = { id: true, name: true, email: true };
const safeMessage = {
  id: true,
  conversationId: true,
  senderId: true,
  content: true,
  createdAt: true,
  readAt: true,
};

const conversationInclude = {
  participantA: { select: safeUser },
  participantB: { select: safeUser },
  messages: {
    orderBy: { createdAt: "desc" },
    take: 1,
    select: safeMessage,
  },
};

const membershipWhere = (userId) => ({
  OR: [{ participantAId: userId }, { participantBId: userId }],
});

const presentConversation = (conversation, userId) => ({
  id: conversation.id,
  participant: conversation.participantAId === userId
    ? conversation.participantB
    : conversation.participantA,
  lastMessage: conversation.messages[0] ?? null,
  updatedAt: conversation.updatedAt,
});

export const searchChatUsers = async (userId, query = "") =>
  prisma.user.findMany({
    where: {
      id: { not: userId },
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: 30,
    select: safeUser,
  });

export const createOrFindConversation = async (userId, participantId) => {
  if (userId === participantId) {
    throw new ApiError(400, "You cannot start a conversation with yourself");
  }

  const participant = await prisma.user.findUnique({
    where: { id: participantId },
    select: safeUser,
  });
  if (!participant) throw new ApiError(404, "User not found");

  const [participantAId, participantBId] = [userId, participantId].sort();
  const uniquePair = { participantAId, participantBId };
  const existing = await prisma.conversation.findUnique({
    where: { participantAId_participantBId: uniquePair },
    include: conversationInclude,
  });
  if (existing) return presentConversation(existing, userId);

  try {
    const conversation = await prisma.conversation.create({
      data: uniquePair,
      include: conversationInclude,
    });
    return presentConversation(conversation, userId);
  } catch (error) {
    // A concurrent request may have created the same normalized participant pair.
    if (error?.code !== "P2002") throw error;
    const conversation = await prisma.conversation.findUnique({
      where: { participantAId_participantBId: uniquePair },
      include: conversationInclude,
    });
    if (!conversation) throw error;
    return presentConversation(conversation, userId);
  }
};

export const listConversations = async (userId) => {
  const conversations = await prisma.conversation.findMany({
    where: membershipWhere(userId),
    include: conversationInclude,
    orderBy: { updatedAt: "desc" },
  });
  return conversations.map((conversation) => presentConversation(conversation, userId));
};

export const requireConversationMember = async (userId, conversationId) => {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, ...membershipWhere(userId) },
    select: { id: true },
  });
  if (!conversation) throw new ApiError(404, "Conversation not found");
  return conversation;
};

export const getConversationMessages = async (
  userId,
  conversationId,
  { before, limit = 50 } = {},
) => {
  await requireConversationMember(userId, conversationId);
  const pageSize = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const messages = await prisma.message.findMany({
    where: {
      conversationId,
      ...(before ? { createdAt: { lt: before } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: pageSize,
    select: safeMessage,
  });
  const ordered = messages.reverse();
  return {
    messages: ordered,
    nextBefore: messages.length === pageSize ? messages.at(-1).createdAt : null,
  };
};

export const createConversationMessage = async (userId, { conversationId, content }) => {
  await requireConversationMember(userId, conversationId);
  return prisma.$transaction(async (tx) => {
    const message = await tx.message.create({
      data: { conversationId, senderId: userId, content },
      select: safeMessage,
    });
    await tx.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: message.createdAt },
    });
    return message;
  });
};

export const markConversationRead = async (userId, conversationId) => {
  await requireConversationMember(userId, conversationId);
  const readAt = new Date();
  const result = await prisma.message.updateMany({
    where: { conversationId, senderId: { not: userId }, readAt: null },
    data: { readAt },
  });
  return { count: result.count, readAt };
};
