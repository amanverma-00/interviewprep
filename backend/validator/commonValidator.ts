import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const bookingIdOrObjectIdSchema = z.string().trim().min(1).max(64).regex(
    /^(BK-[A-Z0-9]{8}|[0-9a-fA-F]{24})$/,
    'Must be a valid booking ID or ObjectId'
);
const objectIdSchema = z.string().trim().regex(objectIdRegex, 'Invalid ObjectId format');
const paginationQuerySchema = z.object({
    page: z.string().regex(/^\d+$/, 'page must be a positive integer').optional(),
    limit: z.string().regex(/^\d+$/, 'limit must be a positive integer').optional()
});

// ==================== PAYMENT VALIDATORS ====================

export const verifyPaymentSchema = z.object({
    body: z.object({
        checkoutId: z.string().trim().min(1, 'checkoutId is required').max(128),
        bookingId: bookingIdOrObjectIdSchema.optional()
    }).strict()
});

export const paymentStatusParamSchema = z.object({
    params: z.object({
        bookingId: bookingIdOrObjectIdSchema
    })
});

// ==================== CHAT VALIDATORS ====================

export const listConversationsSchema = z.object({
    query: paginationQuerySchema.optional()
});

export const createConversationSchema = z.object({
    body: z.object({
        participantId: objectIdSchema,
        bookingId: objectIdSchema.optional(),
        type: z.enum(['direct', 'group', 'mentor']).default('mentor')
    }).strict()
});

export const conversationIdParamSchema = z.object({
    params: z.object({
        conversationId: objectIdSchema
    })
});

export const getMessagesSchema = z.object({
    params: z.object({
        conversationId: objectIdSchema
    }),
    query: paginationQuerySchema.optional()
});

export const sendMessageSchema = z.object({
    params: z.object({
        conversationId: objectIdSchema
    }),
    body: z.object({
        content: z.string().trim().min(1, 'Message content cannot be empty').max(5000).optional(),
        type: z.enum(['text', 'code', 'file', 'image']).default('text'),
        codeBlock: z.object({
            language: z.string().trim().min(1).max(50).optional(),
            code: z.string().min(1).max(20000).optional()
        }).strict().optional(),
        attachment: z.object({
            url: z.string().url().max(2048).refine(
                (val) => /^https?:\/\//i.test(val),
                'Attachment URL must use http or https protocol'
            ),
            name: z.string().trim().min(1).max(255).optional(),
            size: z.number().int().min(0).max(25 * 1024 * 1024).optional(),
            mimeType: z.string().trim().max(128).regex(
                /^(image\/(png|jpeg|jpg|gif|webp)|application\/pdf|text\/plain)$/i,
                'Unsupported attachment MIME type'
            ).optional()
        }).strict().optional()
    }).strict().refine(
        (data) => Boolean(data.content || data.codeBlock?.code || data.attachment?.url),
        { message: 'Message must include content, codeBlock, or attachment' }
    )
});

// ==================== NOTIFICATION VALIDATORS ====================

export const listNotificationsSchema = z.object({
    query: paginationQuerySchema.extend({
        unread: z.enum(['true', 'false']).optional()
    }).optional()
});

export const notificationIdParamSchema = z.object({
    params: z.object({
        id: objectIdSchema
    })
});

// ==================== CODING STATS VALIDATORS ====================

export const codingStatsParamSchema = z.object({
    params: z.object({
        platform: z.enum(['leetcode', 'codeforces', 'codechef', 'github']),
        username: z.string().trim().min(1, 'Username is required').max(64).regex(
            /^[a-zA-Z0-9._-]+$/,
            'Username contains invalid characters'
        )
    })
});

// ==================== BOOKING & MENTOR PARAM VALIDATORS ====================

export const bookingIdParamSchema = z.object({
    params: z.object({
        id: bookingIdOrObjectIdSchema
    })
});

export const mentorSlugParamSchema = z.object({
    params: z.object({
        slug: z.string().trim().min(1).max(120).regex(
            /^[a-zA-Z0-9_-]+$/,
            'Invalid mentor slug or ID'
        )
    })
});

export const adminMentorApplicationsQuerySchema = z.object({
    query: paginationQuerySchema.extend({
        status: z.enum(['pending', 'approved', 'rejected']).optional()
    }).optional()
});
