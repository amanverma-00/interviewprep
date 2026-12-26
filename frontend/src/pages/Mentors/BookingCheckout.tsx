import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import { FaCalendarAlt, FaClock, FaVideo, FaCheckCircle, FaSpinner, FaExclamationCircle } from 'react-icons/fa';
import './BookingCheckout.css';

const API = import.meta.env.VITE_API_URL || '';

interface LocationState {
    mentor: {
        _id: string;
        slug: string;
        headline: string;
        pricing: { thirtyMin: number; sixtyMin: number; currency?: string };
        user: { name: string; avatar?: string };
    };
    duration: 30 | 60;
}

const formatPrice = (amount: number, currency = 'INR') => {
    const code = currency.toUpperCase();
    const symbol = code === 'USD' ? '$' : code === 'EUR' ? '€' : code === 'GBP' ? '£' : code === 'INR' ? '₹' : `${code} `;
    return `${symbol}${amount}`;
};

const BookingCheckout: React.FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const state = location.state as LocationState | undefined;

    const checkoutIdParam = searchParams.get('checkout_id');
    const bookingIdParam = searchParams.get('booking_id');

    const [step, setStep] = useState<'details' | 'verifying' | 'success' | 'error'>(
        checkoutIdParam ? 'verifying' : 'details'
    );
    const [verifyError, setVerifyError] = useState<string | null>(null);
    const [scheduledAt, setScheduledAt] = useState('');
    const [topic, setTopic] = useState('');
    const [agenda, setAgenda] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [bookingResult, setBookingResult] = useState<{
        bookingId: string;
        mentorName?: string;
    } | null>(null);

    const verifyStartedRef = useRef(false);

    // Handle redirect back from Polar Hosted Checkout
    useEffect(() => {
        if (!checkoutIdParam || verifyStartedRef.current) return;
        verifyStartedRef.current = true;

        let cancelled = false;

        const verifyCheckout = async (attempt = 1): Promise<void> => {
            try {
                const token = localStorage.getItem('token');
                const { data, status } = await axios.post(
                    `${API}/api/payments/verify`,
                    {
                        checkoutId: checkoutIdParam,
                        bookingId: bookingIdParam || undefined,
                    },
                    {
                        headers: { Authorization: `Bearer ${token}` },
                        validateStatus: (s) => s >= 200 && s < 300,
                    }
                );

                if (cancelled) return;

                if (status === 200 && data?.data?.confirmed) {
                    setBookingResult({
                        bookingId: data.data.booking.bookingId,
                        mentorName: state?.mentor?.user?.name,
                    });
                    setStep('success');
                    toast.success('Payment verified! Booking confirmed.');
                    return;
                }

                // Payment is still finalizing ('open' / 'confirmed') — retry a few times
                if (attempt < 6) {
                    setTimeout(() => {
                        if (!cancelled) verifyCheckout(attempt + 1);
                    }, 2000);
                    return;
                }

                setVerifyError('Your payment is still processing. Please check your dashboard shortly.');
                setStep('error');
            } catch (err: unknown) {
                if (cancelled) return;
                const msg = axios.isAxiosError(err)
                    ? err.response?.data?.message || 'Payment verification failed.'
                    : 'Payment verification failed.';
                setVerifyError(msg);
                setStep('error');
                toast.error(msg);
            }
        };

        verifyCheckout();

        return () => {
            cancelled = true;
        };
    }, [checkoutIdParam, bookingIdParam, state?.mentor?.user?.name]);

    // Verifying state after returning from Polar
    if (step === 'verifying') {
        return (
            <div className="checkout-page">
                <div className="checkout-success">
                    <div className="success-icon">
                        <FaSpinner style={{ animation: 'spin 1s linear infinite' }} />
                    </div>
                    <h2>Confirming your payment...</h2>
                    <p>Please wait while we verify your Polar checkout session.</p>
                </div>
            </div>
        );
    }

    // Error state after returning from Polar
    if (step === 'error') {
        return (
            <div className="checkout-page">
                <div className="checkout-success">
                    <div className="success-icon" style={{ color: '#ef4444' }}>
                        <FaExclamationCircle />
                    </div>
                    <h2>Payment Verification Issue</h2>
                    <p>{verifyError || 'We could not confirm your payment.'}</p>
                    <div className="success-actions">
                        <button className="primary" onClick={() => navigate('/dashboard')}>
                            Go to Dashboard
                        </button>
                        <button className="secondary" onClick={() => navigate('/mentors')}>
                            Browse Mentors
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // Success screen
    if (step === 'success' && bookingResult) {
        return (
            <div className="checkout-page">
                <div className="checkout-success">
                    <div className="success-icon"><FaCheckCircle /></div>
                    <h2>Booking Confirmed!</h2>
                    <p>
                        Your session with <strong>{bookingResult.mentorName || 'your mentor'}</strong> has been booked.
                    </p>
                    <div className="success-details">
                        <span>Booking ID: {bookingResult.bookingId}</span>
                    </div>
                    <div className="success-actions">
                        <button className="primary" onClick={() => navigate('/dashboard')}>
                            Go to Dashboard
                        </button>
                        <button className="secondary" onClick={() => navigate('/mentors')}>
                            Browse More Mentors
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (!state?.mentor) {
        return (
            <div className="checkout-page">
                <div className="checkout-empty">
                    <h2>No booking details</h2>
                    <p>Please select a mentor first.</p>
                    <button onClick={() => navigate('/mentors')}>Browse Mentors</button>
                </div>
            </div>
        );
    }

    const { mentor, duration } = state;
    const currency = mentor.pricing.currency || 'INR';
    const price = duration === 30 ? mentor.pricing.thirtyMin : mentor.pricing.sixtyMin;

    const handleBooking = async () => {
        if (!scheduledAt) {
            toast.error('Please select a date and time');
            return;
        }

        setSubmitting(true);
        try {
            const token = localStorage.getItem('token');
            const headers = { Authorization: `Bearer ${token}` };

            // Step 1: Create booking and Polar Checkout session
            const { data } = await axios.post(`${API}/api/bookings`, {
                mentorId: mentor._id,
                scheduledAt: new Date(scheduledAt).toISOString(),
                duration,
                type: 'video',
                topic: topic || undefined,
                agenda: agenda || undefined,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
            }, { headers });

            if (!data.success) {
                toast.error(data.message || 'Failed to create booking');
                return;
            }

            const checkoutUrl = data.data?.checkout?.url;
            if (!checkoutUrl) {
                toast.error('Payment checkout URL was not returned. Please try again.');
                return;
            }

            // Step 2: Redirect to Polar Hosted Checkout
            window.location.href = checkoutUrl;
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err) ? err.response?.data?.message : 'Booking failed';
            toast.error((msg as string) || 'Booking failed');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="checkout-page">
            <div className="checkout-container">
                {/* Left: Form */}
                <div className="checkout-form">
                    <h1>Book Session</h1>

                    <div className="checkout-mentor-card">
                        <div className="cmc-avatar">
                            {mentor.user?.avatar ? (
                                <img src={mentor.user.avatar} alt={mentor.user.name} />
                            ) : (
                                <div className="avatar-placeholder">{mentor.user.name?.charAt(0)}</div>
                            )}
                        </div>
                        <div>
                            <h3>{mentor.user.name}</h3>
                            <p>{mentor.headline}</p>
                        </div>
                    </div>

                    <div className="form-group">
                        <label><FaCalendarAlt /> Date & Time</label>
                        <input
                            type="datetime-local"
                            value={scheduledAt}
                            onChange={(e) => setScheduledAt(e.target.value)}
                            min={new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16)}
                        />
                    </div>

                    <div className="form-group">
                        <label>Topic (optional)</label>
                        <input
                            type="text"
                            placeholder="e.g., System Design, Mock Interview"
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                        />
                    </div>

                    <div className="form-group">
                        <label>Agenda (optional)</label>
                        <textarea
                            placeholder="What would you like to cover in this session?"
                            value={agenda}
                            onChange={(e) => setAgenda(e.target.value)}
                            rows={4}
                        />
                    </div>
                </div>

                {/* Right: Summary */}
                <div className="checkout-summary">
                    <h3>Summary</h3>
                    <div className="summary-item">
                        <FaClock />
                        <span>{duration} minutes</span>
                    </div>
                    <div className="summary-item">
                        <FaVideo />
                        <span>Video Call (Jitsi)</span>
                    </div>
                    {scheduledAt && (
                        <div className="summary-item">
                            <FaCalendarAlt />
                            <span>{new Date(scheduledAt).toLocaleString()}</span>
                        </div>
                    )}

                    <div className="summary-divider" />

                    <div className="summary-price">
                        <span>Session fee</span>
                        <span>{formatPrice(price, currency)}</span>
                    </div>
                    <div className="summary-total">
                        <span>Total</span>
                        <span>{formatPrice(price, currency)}</span>
                    </div>

                    <button
                        className="pay-btn"
                        onClick={handleBooking}
                        disabled={submitting || !scheduledAt}
                    >
                        {submitting ? 'Redirecting to Polar...' : `Pay ${formatPrice(price, currency)}`}
                    </button>

                    <p className="checkout-policy">
                        Payments are securely processed by Polar. Free cancellation up to 24h before session. 50% refund for 2–24h. No refund within 2h.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default BookingCheckout;
