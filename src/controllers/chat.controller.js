import { ApiError } from "../utils/api-error.js";
import {
  createOrFindConversation,
  getConversationMessages,
  listConversations,
  searchChatUsers,
} from "../services/chat.service.js";
import {
  createConversationSchema,
  searchUsersSchema,
} from "../validators/chat.validator.js";

export const getChatUsers = async (req, res, next) => {
  try {
    const parsed = searchUsersSchema.safeParse(req.query);
    if (!parsed.success) throw new ApiError(400, "Invalid search query");
    const users = await searchChatUsers(req.auth.userId, parsed.data.q);
    return res.status(200).json({ success: true, data: { users } });
  } catch (error) {
    return next(error);
  }
};

export const getConversations = async (req, res, next) => {
  try {
    const conversations = await listConversations(req.auth.userId);
    return res.status(200).json({ success: true, data: { conversations } });
  } catch (error) {
    return next(error);
  }
};

export const startConversation = async (req, res, next) => {
  try {
    const parsed = createConversationSchema.safeParse(req.body);
    if (!parsed.success) throw new ApiError(400, "A valid participantId is required");
    const conversation = await createOrFindConversation(
      req.auth.userId,
      parsed.data.participantId,
    );
    return res.status(200).json({ success: true, data: { conversation } });
  } catch (error) {
    return next(error);
  }
};

export const getMessages = async (req, res, next) => {
  try {
    const before = req.query.before ? new Date(req.query.before) : undefined;
    if (before && Number.isNaN(before.getTime())) {
      throw new ApiError(400, "before must be a valid date");
    }
    const result = await getConversationMessages(
      req.auth.userId,
      req.params.conversationId,
      { before, limit: req.query.limit },
    );
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
};
