import { Router } from 'express';
import { protect } from '../middleware/authMiddleware';
import { validate } from '../middleware/validation';
import { paymentVerifyLimiter } from '../middleware/security';
import { verifyPaymentSchema, paymentStatusParamSchema } from '../validator/commonValidator';
import { verifyPayment, getPaymentStatus } from '../controller/paymentController';

const paymentRouter = Router();

// NOTE: POST /api/payments/webhook is mounted directly in app.ts with
// express.raw({ type: 'application/json' }) BEFORE express.json() and sanitizeData
// so Polar's webhook signature can be verified against the exact raw payload.

// Verify payment after Polar checkout redirect
paymentRouter.post('/verify', protect, paymentVerifyLimiter, validate(verifyPaymentSchema), verifyPayment);

// Get payment status for a booking
paymentRouter.get('/status/:bookingId', protect, validate(paymentStatusParamSchema), getPaymentStatus);

export default paymentRouter;
