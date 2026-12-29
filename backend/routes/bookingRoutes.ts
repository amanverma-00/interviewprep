import { Router } from 'express';
import { protect } from '../middleware/authMiddleware';
import { mentorOnly } from '../middleware/mentorMiddleware';
import { validate } from '../middleware/validation';
import { bookingLimiter } from '../middleware/security';
import {
    createBooking,
    getUserBookings,
    getBooking,
    cancelBooking,
    startSession,
    joinVideoSession,
    completeSession,
    submitReview,
    addSessionNotes,
    getMentorUpcomingBookings
} from '../controller/bookingController';
import {
    createBookingSchema,
    cancelBookingSchema,
    submitReviewSchema,
    addSessionNotesSchema,
    getUserBookingsSchema
} from '../validator/bookingValidator';
import { bookingIdParamSchema } from '../validator/commonValidator';

const bookingRouter = Router();

// ==================== STUDENT ROUTES ====================

// Create a new booking (returns Polar checkout session)
bookingRouter.post('/', protect, bookingLimiter, validate(createBookingSchema), createBooking);

// List own bookings (as student or mentor)
bookingRouter.get('/', protect, validate(getUserBookingsSchema), getUserBookings);

// Get a single booking by ID or bookingId
bookingRouter.get('/:id', protect, validate(bookingIdParamSchema), getBooking);
bookingRouter.post('/:id/video/join', protect, validate(bookingIdParamSchema), joinVideoSession);

// Cancel a booking
bookingRouter.put('/:id/cancel', protect, bookingLimiter, validate(cancelBookingSchema), cancelBooking);

// Submit a review after session
bookingRouter.post('/:id/review', protect, bookingLimiter, validate(submitReviewSchema), submitReview);

// ==================== MENTOR ROUTES ====================

// Get upcoming bookings for mentor dashboard
bookingRouter.get('/mentor/upcoming', protect, mentorOnly, getMentorUpcomingBookings);

// Start a Stream video session
bookingRouter.put('/:id/start', protect, mentorOnly, validate(bookingIdParamSchema), startSession);

// Mark session as completed
bookingRouter.put('/:id/complete', protect, mentorOnly, validate(bookingIdParamSchema), completeSession);

// Add session notes
bookingRouter.put('/:id/notes', protect, mentorOnly, validate(addSessionNotesSchema), addSessionNotes);

export default bookingRouter;
