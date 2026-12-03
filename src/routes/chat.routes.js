import express from "express";

import {
  getChatUsers,
  getConversations,
  getMessages,
  startConversation,
} from "../controllers/chat.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(requireAuth);
router.get("/users", getChatUsers);
router.get("/conversations", getConversations);
router.post("/conversations", startConversation);
router.get("/conversations/:conversationId/messages", getMessages);

export default router;
