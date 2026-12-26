import { Router } from 'express';
import { protect } from '../middleware/authMiddleware';
import { validate } from '../middleware/validation';
import { listNotificationsSchema, notificationIdParamSchema } from '../validator/commonValidator';
import {
    getNotifications,
    getUnreadCount,
    markNotificationRead,
    markAllRead,
    deleteNotification
} from '../controller/notificationController';

const notificationRouter = Router();

// List notifications (with optional ?unread=true filter)
notificationRouter.get('/', protect, validate(listNotificationsSchema), getNotifications);

// Get unread count (lightweight polling endpoint)
notificationRouter.get('/unread-count', protect, getUnreadCount);

// Mark all notifications as read
notificationRouter.put('/read-all', protect, markAllRead);

// Mark a single notification as read
notificationRouter.put('/:id/read', protect, validate(notificationIdParamSchema), markNotificationRead);

// Delete a notification
notificationRouter.delete('/:id', protect, validate(notificationIdParamSchema), deleteNotification);

export default notificationRouter;
