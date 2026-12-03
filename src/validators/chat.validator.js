import { z } from "zod";

export const createConversationSchema = z.object({
  participantId: z.string().uuid(),
});

export const sendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  content: z.string().trim().min(1).max(4000),
});

export const conversationIdSchema = z.object({
  conversationId: z.string().uuid(),
});

export const typingSchema = conversationIdSchema.extend({
  isTyping: z.boolean(),
});

export const searchUsersSchema = z.object({
  q: z.string().trim().max(80).optional().default(""),
});
