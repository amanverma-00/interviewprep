import { Router } from 'express';
import { protect } from '../middleware/authMiddleware';
import { validate } from '../middleware/validation';
import { chatLimiter } from '../middleware/security';
import {
    listConversationsSchema,
    createConversationSchema,
    getMessagesSchema,
    sendMessageSchema,
    conversationIdParamSchema
} from '../validator/commonValidator';
import {
    listConversations,
    getMessages,
    sendMessage,
    markRead,
    createOrGetConversation
} from '../controller/chatController';

const chatRouter = Router();

// List conversations for signed-in user
chatRouter.get('/conversations', protect, validate(listConversationsSchema), listConversations);

// Create or get an existing conversation
chatRouter.post('/conversations', protect, chatLimiter, validate(createConversationSchema), createOrGetConversation);

// Get paginated messages for a conversation
chatRouter.get('/conversations/:conversationId/messages', protect, validate(getMessagesSchema), getMessages);

// Send a message (REST fallback — prefer Socket.IO)
chatRouter.post('/conversations/:conversationId/messages', protect, chatLimiter, validate(sendMessageSchema), sendMessage);

// Mark all messages in a conversation as read
chatRouter.put('/conversations/:conversationId/read', protect, validate(conversationIdParamSchema), markRead);

export default chatRouter;
