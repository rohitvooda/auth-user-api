import { Server } from "socket.io";
import { verifyAccessToken } from "../utils/jwt.js";

import { findPublicUserById } from "../services/auth.service.js";
import {
  createConversationMessage,
  markConversationRead,
  requireConversationMember,
} from "../services/chat.service.js";
import {
  conversationIdSchema,
  sendMessageSchema,
  typingSchema,
} from "../validators/chat.validator.js";

const conversationRoom = (conversationId) => `conversation:${conversationId}`;
const userRoom = (userId) => `user:${userId}`;
const onlineUsers = new Map();

const acknowledge = (callback, result) => {
  if (typeof callback === "function") callback(result);
};

export const initializeRealtime = (httpServer, { allowedOrigins }) => {
  const io = new Server(httpServer, {
    cors: { origin: allowedOrigins },
    maxHttpBufferSize: 1e6,
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string" || !token) {
      return next(new Error("Authentication required"));
    }

    try {
      const payload = verifyAccessToken(token);
      if (typeof payload !== "object" || typeof payload.sub !== "string" || payload.typ !== "access") {
        return next(new Error("Invalid or expired token"));
      }

      const user = await findPublicUserById(payload.sub);
      if (!user) return next(new Error("Invalid or expired token"));

      socket.data.user = user;
      socket.data.expiresAt = payload.exp ? payload.exp * 1000 : null;
      return next();
    } catch {
      return next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    const userSockets = onlineUsers.get(user.id) ?? new Set();
    const becameOnline = userSockets.size === 0;
    userSockets.add(socket.id);
    onlineUsers.set(user.id, userSockets);
    socket.join(userRoom(user.id));

    socket.emit("presence:snapshot", [...onlineUsers.keys()]);
    if (becameOnline) {
      socket.broadcast.emit("presence:online", { userId: user.id });
    }

    let expiryTimer;
    if (socket.data.expiresAt) {
      const remaining = socket.data.expiresAt - Date.now();
      expiryTimer = setTimeout(() => {
        socket.emit("auth:expired");
        socket.disconnect(true);
      }, Math.max(remaining, 0));
    }

    socket.on("conversation:join", async (input, callback) => {
      try {
        const parsed = conversationIdSchema.safeParse(input);
        if (!parsed.success) {
          return acknowledge(callback, { success: false, message: "Invalid conversation" });
        }
        await requireConversationMember(user.id, parsed.data.conversationId);
        socket.join(conversationRoom(parsed.data.conversationId));
        return acknowledge(callback, { success: true });
      } catch {
        return acknowledge(callback, { success: false, message: "Conversation not found" });
      }
    });

    socket.on("message:send", async (input, callback) => {
      try {
        const parsed = sendMessageSchema.safeParse(input);
        if (!parsed.success) {
          return acknowledge(callback, { success: false, message: "Invalid message" });
        }

        const room = conversationRoom(parsed.data.conversationId);
        if (!socket.rooms.has(room)) {
          return acknowledge(callback, { success: false, message: "Join the conversation first" });
        }

        const message = await createConversationMessage(user.id, parsed.data);
        io.to(room).emit("message:new", message);
        return acknowledge(callback, { success: true, data: { message } });
      } catch {
        return acknowledge(callback, { success: false, message: "Message could not be sent" });
      }
    });

    socket.on("typing:set", async (input) => {
      const parsed = typingSchema.safeParse(input);
      if (!parsed.success) return;
      const room = conversationRoom(parsed.data.conversationId);
      if (!socket.rooms.has(room)) return;
      socket.to(room).emit("typing:update", {
        conversationId: parsed.data.conversationId,
        userId: user.id,
        isTyping: parsed.data.isTyping,
      });
    });

    socket.on("message:read", async (input, callback) => {
      try {
        const parsed = conversationIdSchema.safeParse(input);
        if (!parsed.success) {
          return acknowledge(callback, { success: false, message: "Invalid conversation" });
        }
        const room = conversationRoom(parsed.data.conversationId);
        if (!socket.rooms.has(room)) {
          return acknowledge(callback, { success: false, message: "Join the conversation first" });
        }

        const result = await markConversationRead(user.id, parsed.data.conversationId);
        if (result.count > 0) {
          io.to(room).emit("message:read", {
            conversationId: parsed.data.conversationId,
            readerId: user.id,
            readAt: result.readAt,
          });
        }
        return acknowledge(callback, { success: true, data: result });
      } catch {
        return acknowledge(callback, { success: false, message: "Read receipt could not be saved" });
      }
    });

    socket.on("disconnect", () => {
      clearTimeout(expiryTimer);
      const activeSockets = onlineUsers.get(user.id);
      activeSockets?.delete(socket.id);
      if (activeSockets?.size === 0) {
        onlineUsers.delete(user.id);
        socket.broadcast.emit("presence:offline", { userId: user.id });
      }
    });
  });

  return io;
};
