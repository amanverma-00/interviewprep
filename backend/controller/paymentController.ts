import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import Booking from '../models/booking';
import Mentor from '../models/mentor';
import Notification from '../models/notification';
import User from '../models/user';
import polarService, { webhooks } from '../services/polarService';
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

/**
 * Atomically transitions a pending booking to confirmed/paid and dispatches
 * confirmation email, receipt email, and mentor notification exactly once.
 */
const confirmBookingPayment = async (
    bookingIdOrMongoId: string,
    polarOrderId?: string
): Promise<IBooking | null> => {
    const query: Record<string, unknown> = mongoose.Types.ObjectId.isValid(bookingIdOrMongoId)
        ? { _id: bookingIdOrMongoId, status: 'pending' }
        : { bookingId: bookingIdOrMongoId, status: 'pending' };

    const updateFields: Record<string, unknown> = {
        status: 'confirmed',
        'payment.status': 'paid',
        'payment.paidAt': new Date()
    };
    if (polarOrderId) {
        updateFields['payment.polarOrderId'] = polarOrderId;
    }

    const booking = await Booking.findOneAndUpdate(
        query,
        { $set: updateFields },
        { new: true }
    );

    if (!booking) {
        return null;
    }

    const [student, mentor] = await Promise.all([
        User.findById(booking.student).select('name email'),
        Mentor.findById(booking.mentor).populate('user', 'name email _id')
    ]);

    const mentorUser = mentor?.user as { name: string; email: string; _id: string } | undefined;

    if (student) {
        try {
            await mentorEmailService.sendBookingConfirmed({
                studentEmail: student.email,
                studentName: student.name,
                mentorName: mentorUser?.name || 'Your Mentor',
                scheduledAt: booking.scheduledAt,
                duration: booking.duration,
                topic: booking.topic,
                meetingLink: booking.meetingLink || `${process.env.FRONTEND_URL}/bookings/${booking.bookingId}`,
                bookingId: booking.bookingId,
                timezone: booking.timezone || 'Asia/Kolkata'
            });

            await mentorEmailService.sendPaymentReceipt({
                studentEmail: student.email,
                studentName: student.name,
                mentorName: mentorUser?.name || 'Your Mentor',
                amount: booking.payment.amount,
                currency: booking.payment.currency,
                bookingId: booking.bookingId,
                scheduledAt: booking.scheduledAt,
                polarOrderId: polarOrderId || booking.payment.polarCheckoutId || booking.bookingId
            });
        } catch (emailErr) {
            console.error('[confirmBookingPayment] Email send failed:', emailErr);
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

        const booking = await Booking.findOne(bookingFilter);
        if (!booking) {
            sendError(res, 'Booking not found for this checkout session', 404);
            return;
        }

        // Idempotent: already confirmed via webhook or prior verify call
        if (booking.payment.status === 'paid' && booking.status !== 'pending') {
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
            const confirmedBooking = await confirmBookingPayment(booking._id.toString(), order?.id);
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
                    const updated = await confirmBookingPayment(booking._id.toString(), order.id);
                    if (updated) {
                        console.log(`[Polar Webhook] Booking ${updated.bookingId} confirmed via order.paid`);
                    } else if (!booking.payment.polarOrderId) {
                        await Booking.findByIdAndUpdate(booking._id, {
                            $set: { 'payment.polarOrderId': order.id }
                        });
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
