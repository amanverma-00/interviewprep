import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import Booking from '../models/booking';
import Mentor from '../models/mentor';
import Notification from '../models/notification';
import User from '../models/user';
import { Conversation } from '../models/message';
import polarService, { webhooks } from '../services/polarService';
import streamVideoService from '../services/streamVideoService';
import mentorEmailService from '../services/mentorEmailService';
import { IBooking } from '../types/type';

const sendSuccess = (res: Response, data: unknown, message = 'Success', statusCode = 200) => {
    res.status(statusCode).json({ success: true, message, data });
};

const sendError = (res: Response, message: string, statusCode = 400, error?: unknown) => {
    if (error) {
        console.error('[paymentController] Internal error:', error);
    }
    res.status(statusCode).json({
        success: false,
        message
    });
};

const freeCheckoutFields = {
    'payment.amount': 0,
    platformFee: 0,
    'mentorPayout.amount': 0
};

const ensureSessionAccess = async (booking: InstanceType<typeof Booking>) => {
    const [student, mentor] = await Promise.all([
        User.findById(booking.student).select('name email'),
        Mentor.findById(booking.mentor).select('+email').populate('user', 'name email _id')
    ]);

    const mentorUser = mentor?.user as { name: string; email: string; _id: string } | undefined;

    // Ensure a direct mentor chat conversation exists between student and mentor
    if (student && mentorUser) {
        try {
            const existingConversation = await Conversation.findOne({
                participants: { $all: [student._id, mentorUser._id], $size: 2 },
                type: 'mentor'
            });
            if (!existingConversation) {
                await Conversation.create({
                    participants: [student._id, mentorUser._id],
                    type: 'mentor',
                    booking: booking._id
                });
            }
        } catch (convErr) {
            console.error('[confirmBookingPayment] Conversation creation failed:', convErr);
        }
    }

    return { student, mentorUser, mentorEmail: mentor?.email || mentorUser?.email, mentorTimezone: mentor?.timezone };
};

const deliverConfirmation = async (
    booking: InstanceType<typeof Booking>,
    role: 'student' | 'mentor',
    recipientEmail: string,
    studentName: string,
    mentorName: string,
    timezone: string
) => {
    const sentAt = `emailDelivery.${role}SentAt`;
    const leaseUntil = `emailDelivery.${role}LeaseUntil`;
    const errorField = `emailDelivery.${role}Error`;
    const claimed = await Booking.findOneAndUpdate({
        _id: booking._id,
        status: 'confirmed',
        [sentAt]: { $exists: false },
        $or: [{ [leaseUntil]: { $exists: false } }, { [leaseUntil]: { $lt: new Date() } }]
    }, {
        $set: { [leaseUntil]: new Date(Date.now() + 2 * 60 * 1000) }
    }, { returnDocument: 'after' });
    if (!claimed) return;

    try {
        await mentorEmailService.sendBookingConfirmed({
            recipientRole: role,
            recipientEmail,
            studentName,
            mentorName,
            scheduledAt: booking.scheduledAt,
            duration: booking.duration,
            topic: booking.topic,
            agenda: booking.agenda,
            meetingLink: `${(process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')}${streamVideoService.callPath(booking)}`,
            bookingId: booking.bookingId,
            timezone
        });
        await Booking.updateOne({ _id: booking._id }, {
            $set: { [sentAt]: new Date() },
            $unset: { [leaseUntil]: '', [errorField]: '' }
        });
        console.log(`[booking email] ${role} confirmation sent for ${booking.bookingId}`);
    } catch (error) {
        await Booking.updateOne({ _id: booking._id }, {
            $set: { [errorField]: error instanceof Error ? error.message : 'Delivery failed' },
            $unset: { [leaseUntil]: '' }
        });
        console.error(`[booking email] ${role} confirmation failed for ${booking.bookingId}`, error);
    }
};

const deliverBookingConfirmations = async (booking: InstanceType<typeof Booking>) => {
    const { student, mentorUser, mentorEmail, mentorTimezone } = await ensureSessionAccess(booking);
    await Promise.all([
        student?.email && deliverConfirmation(booking, 'student', student.email, student.name,
            mentorUser?.name || 'Mentor', booking.timezone || 'Asia/Kolkata'),
        mentorEmail && deliverConfirmation(booking, 'mentor', mentorEmail, student?.name || 'Student',
            mentorUser?.name || 'Mentor', mentorTimezone || booking.timezone || 'Asia/Kolkata')
    ]);
};

/**
 * Atomically transitions a pending booking to confirmed/paid and dispatches
 * confirmation email, receipt email, and mentor notification exactly once.
 */
const confirmBookingPayment = async (
    bookingIdOrMongoId: string,
    polarOrderId?: string,
    fullyDiscounted = false
): Promise<IBooking | null> => {
    const query: Record<string, unknown> = mongoose.Types.ObjectId.isValid(bookingIdOrMongoId)
        ? { _id: bookingIdOrMongoId, status: 'pending' }
        : { bookingId: bookingIdOrMongoId, status: 'pending' };

    const updateFields: Record<string, unknown> = {
        status: 'confirmed',
        'payment.status': 'paid',
        'payment.paidAt': new Date(),
        ...(fullyDiscounted ? freeCheckoutFields : {})
    };
    if (polarOrderId) {
        updateFields['payment.polarOrderId'] = polarOrderId;
    }

    const booking = await Booking.findOneAndUpdate(
        query,
        { $set: updateFields },
        { returnDocument: 'after' }
    );

    if (!booking) {
        return null;
    }

    const { student, mentorUser } = await ensureSessionAccess(booking);
    await deliverBookingConfirmations(booking);
    if (student?.email) {
        try {
            await mentorEmailService.sendPaymentReceipt({
            studentEmail: student.email, studentName: student.name,
            mentorName: mentorUser?.name || 'Mentor',
            amount: booking.payment.amount,
            currency: booking.payment.currency,
            bookingId: booking.bookingId,
            scheduledAt: booking.scheduledAt,
            polarOrderId: polarOrderId || booking.payment.polarCheckoutId || booking.bookingId
            });
        } catch (error) {
            console.error('[booking email] Payment receipt failed', error);
        }
    }

    if (mentorUser) {
        try {
            await Notification.create({
                user: mentorUser._id,
                type: 'booking_confirmed',
                title: 'New Session Booked!',
                message: `${student?.name || 'A student'} has booked a ${booking.duration}-min session with you on ${booking.scheduledAt.toLocaleDateString()}.`,
                data: { bookingId: booking.bookingId },
                actionUrl: '/mentor/dashboard'
            });
        } catch (notifErr) {
            console.error('[confirmBookingPayment] Notification failed:', notifErr);
        }
    }

    return booking as unknown as IBooking;
};

// ==================== VERIFY PAYMENT ====================

/**
 * POST /api/payments/verify
 * Called after Polar redirects the user back from hosted checkout.
 * Verifies checkout status directly against Polar's API and confirms the booking.
 */
export const verifyPayment = async (
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
): Promise<void> => {
    try {
        const user = req.user!;
        const { checkoutId, bookingId } = req.body as { checkoutId?: string; bookingId?: string };

        if (!checkoutId) {
            sendError(res, 'Missing checkoutId parameter', 400);
            return;
        }

        const bookingFilter: Record<string, unknown> = {
            student: user._id,
            'payment.polarCheckoutId': checkoutId
        };
        if (bookingId) {
            bookingFilter.bookingId = bookingId;
        }

        let booking = await Booking.findOne(bookingFilter);
        if (!booking) {
            sendError(res, 'Booking not found for this checkout session', 404);
            return;
        }

        // Older webhook handlers could mark a booking paid without provisioning the session.
        if (booking.status === 'confirmed' && booking.payment.status === 'paid') {
            const checkout = await polarService.getCheckout(checkoutId);
            if (checkout.status === 'succeeded' && checkout.total_amount === 0 && checkout.discount_amount > 0) {
                const corrected = await Booking.findOneAndUpdate({
                    _id: booking._id, status: 'confirmed', 'payment.status': 'paid',
                    'mentorPayout.status': 'pending', payoutProcessed: { $ne: true }
                }, { $set: freeCheckoutFields }, { returnDocument: 'after' });
                if (corrected) booking = corrected;
            }
            await ensureSessionAccess(booking);
        }

        // Idempotent: already confirmed via webhook or prior verify call
        if (booking.payment.status === 'paid' && booking.status !== 'pending') {
            if (booking.status === 'confirmed') await deliverBookingConfirmations(booking);
            sendSuccess(res, {
                confirmed: true,
                status: 'succeeded',
                booking: {
                    _id: booking._id,
                    bookingId: booking.bookingId,
                    status: booking.status,
                    scheduledAt: booking.scheduledAt,
                    duration: booking.duration,
                    payment: {
                        amount: booking.payment.amount,
                        currency: booking.payment.currency,
                        status: booking.payment.status,
                        paidAt: booking.payment.paidAt
                    }
                }
            }, 'Payment verified. Booking confirmed!');
            return;
        }

        const checkout = await polarService.getCheckout(checkoutId);

        if (checkout.status === 'succeeded') {
            const order = await polarService.getOrderByCheckoutId(checkoutId);
            const confirmedBooking = await confirmBookingPayment(booking._id.toString(), order?.id,
                checkout.total_amount === 0 && checkout.discount_amount > 0);
            const finalBooking = confirmedBooking || await Booking.findById(booking._id);

            if (!finalBooking) {
                sendError(res, 'Booking not found', 404);
                return;
            }

            sendSuccess(res, {
                confirmed: true,
                status: checkout.status,
                booking: {
                    _id: finalBooking._id,
                    bookingId: finalBooking.bookingId,
                    status: finalBooking.status,
                    scheduledAt: finalBooking.scheduledAt,
                    duration: finalBooking.duration,
                    payment: {
                        amount: finalBooking.payment.amount,
                        currency: finalBooking.payment.currency,
                        status: finalBooking.payment.status,
                        paidAt: finalBooking.payment.paidAt
                    }
                }
            }, 'Payment verified. Booking confirmed!');
            return;
        }

        if (checkout.status === 'failed' || checkout.status === 'expired') {
            await Booking.findOneAndUpdate(
                { _id: booking._id, status: 'pending' },
                {
                    $set: {
                        'payment.status': 'failed',
                        status: 'cancelled',
                        cancelledBy: 'system',
                        cancellationReason: checkout.status === 'expired' ? 'Checkout expired' : 'Payment failed',
                        cancelledAt: new Date()
                    }
                }
            );
            sendError(res, `Payment ${checkout.status}. Please try booking again.`, 400);
            return;
        }

        // Checkout is still 'open' or 'confirmed' (awaiting settlement)
        sendSuccess(res, {
            confirmed: false,
            status: checkout.status,
            booking: {
                _id: booking._id,
                bookingId: booking.bookingId,
                status: booking.status
            }
        }, 'Payment is still processing.', 202);
    } catch (error) {
        console.error('[verifyPayment]', error);
        sendError(res, 'Payment verification failed', 500, error);
    }
};

// ==================== POLAR WEBHOOK ====================

/**
 * POST /api/payments/webhook
 * Handles Polar webhook events (order.paid, order.refunded, refund.updated, checkout.expired, etc.)
 * MUST be registered with express.raw({ type: 'application/json' }) BEFORE express.json().
 */
export const handleWebhook = async (
    req: Request,
    res: Response,
    _next: NextFunction
): Promise<void> => {
    try {
        const rawBody = Buffer.isBuffer(req.body)
            ? req.body
            : typeof req.body === 'string'
                ? req.body
                : null;

        if (!rawBody) {
            res.status(400).json({ success: false, message: 'Raw webhook body is required' });
            return;
        }

        const event = await polarService.verifyAndParseWebhook(rawBody, {
            'webhook-id': req.header('webhook-id') ?? '',
            'webhook-timestamp': req.header('webhook-timestamp') ?? '',
            'webhook-signature': req.header('webhook-signature') ?? ''
        });

        console.log(`[Polar Webhook] Event: ${event.type}`);

        switch (event.type) {
            case 'order.paid': {
                const order = event.data;
                const checkoutId = order.checkout_id;
                const metadataBookingId = typeof order.metadata?.bookingId === 'string'
                    ? order.metadata.bookingId
                    : undefined;

                const booking = await Booking.findOne({
                    $or: [
                        ...(checkoutId ? [{ 'payment.polarCheckoutId': checkoutId }] : []),
                        ...(metadataBookingId ? [{ bookingId: metadataBookingId }] : [])
                    ]
                });

                if (booking) {
                    const updated = await confirmBookingPayment(booking._id.toString(), order.id,
                        order.total_amount === 0 && order.discount_amount > 0);
                    if (updated) {
                        console.log(`[Polar Webhook] Booking ${updated.bookingId} confirmed via order.paid`);
                    } else if (!booking.payment.polarOrderId) {
                        await Booking.findByIdAndUpdate(booking._id, {
                            $set: { 'payment.polarOrderId': order.id }
                        });
                    }
                    if (!updated && booking.status === 'confirmed') {
                        await deliverBookingConfirmations(booking);
                    }
                }
                break;
            }

            case 'order.refunded': {
                const order = event.data;
                await Booking.findOneAndUpdate(
                    { 'payment.polarOrderId': order.id },
                    {
                        $set: {
                            'payment.status': 'refunded',
                            'refund.processedAt': new Date()
                        }
                    }
                );
                console.log(`[Polar Webhook] Refund recorded for order ${order.id}`);
                break;
            }

            case 'refund.created':
            case 'refund.updated': {
                const refund = event.data;
                const updateFields: Record<string, unknown> = {
                    'refund.polarRefundId': refund.id
                };
                if (refund.status === 'succeeded') {
                    updateFields['payment.status'] = 'refunded';
                    updateFields['refund.processedAt'] = new Date();
                }

                await Booking.findOneAndUpdate(
                    { 'payment.polarOrderId': refund.order_id },
                    { $set: updateFields }
                );
                console.log(`[Polar Webhook] Refund ${refund.id} (${refund.status}) for order ${refund.order_id}`);
                break;
            }

            case 'checkout.expired': {
                const checkout = event.data;
                await Booking.findOneAndUpdate(
                    { 'payment.polarCheckoutId': checkout.id, status: 'pending' },
                    {
                        $set: {
                            'payment.status': 'failed',
                            status: 'cancelled',
                            cancelledBy: 'system',
                            cancellationReason: 'Checkout expired',
                            cancelledAt: new Date()
                        }
                    }
                );
                console.log(`[Polar Webhook] Checkout expired: ${checkout.id}`);
                break;
            }

            default:
                console.log(`[Polar Webhook] Unhandled event: ${event.type}`);
        }

        res.status(200).json({ received: true });
    } catch (error) {
        if (error instanceof webhooks.PolarWebhookVerificationError) {
            console.warn('[Polar Webhook] Invalid signature:', (error as Error).message);
            res.status(403).json({ success: false, message: 'Invalid webhook signature' });
            return;
        }
        if (error instanceof webhooks.PolarWebhookUnknownTypeError) {
            res.status(200).json({ received: true, ignored: true });
            return;
        }
        if (error instanceof webhooks.PolarWebhookError) {
            res.status(400).json({ success: false, message: 'Invalid webhook payload' });
            return;
        }

        console.error('[handleWebhook]', error);
        res.status(500).json({ success: false, message: 'Webhook processing failed' });
    }
};

// ==================== GET PAYMENT STATUS ====================

/**
 * GET /api/payments/status/:bookingId
 * Returns the payment status for a booking.
 */
export const getPaymentStatus = async (
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
): Promise<void> => {
    try {
        const user = req.user!;
        const rawBookingId = req.params.bookingId;
        const bookingId = Array.isArray(rawBookingId) ? rawBookingId[0] : rawBookingId;

        if (!bookingId) {
            sendError(res, 'Booking ID is required', 400);
            return;
        }

        const orConditions: Record<string, unknown>[] = [{ bookingId }];
        if (mongoose.Types.ObjectId.isValid(bookingId)) {
            orConditions.push({ _id: bookingId });
        }

        const booking = await Booking.findOne({
            $or: orConditions,
            student: user._id
        }).select('bookingId status payment scheduledAt duration');

        if (!booking) {
            sendError(res, 'Booking not found', 404);
            return;
        }

        sendSuccess(res, {
            bookingId: booking.bookingId,
            status: booking.status,
            payment: {
                amount: booking.payment.amount,
                currency: booking.payment.currency,
                status: booking.payment.status,
                paidAt: booking.payment.paidAt,
                polarCheckoutId: booking.payment.polarCheckoutId,
                polarOrderId: booking.payment.polarOrderId
            }
        });
    } catch (error) {
        console.error('[getPaymentStatus]', error);
        sendError(res, 'Failed to fetch payment status', 500, error);
    }
};
