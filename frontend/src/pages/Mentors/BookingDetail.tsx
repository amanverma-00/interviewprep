import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import {
    FaCalendarAlt,
    FaClock,
    FaVideo,
    FaCommentDots,
    FaArrowLeft,
    FaStar,
    FaTimesCircle,
    FaStickyNote
} from 'react-icons/fa';
import './BookingDetail.css';

interface BookingData {
    _id: string;
    bookingId: string;
    scheduledAt: string;
    duration: 30 | 60;
    timezone?: string;
    topic?: string;
    agenda?: string;
    status: 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
    videoPath?: string;
    payment: {
        amount: number;
        currency: string;
        status: 'pending' | 'paid' | 'refunded' | 'failed';
        paidAt?: string;
    };
    mentor: {
        _id: string;
        slug: string;
        headline?: string;
        avatar?: string;
        user?: { _id: string; name: string; email?: string; avatar?: string };
    };
    student: {
        _id: string;
        name: string;
        email?: string;
        avatar?: string;
    };
    sessionNotes?: { content?: string; updatedAt?: string };
    studentFeedback?: { rating?: number; review?: string; submittedAt?: string };
}

const formatPrice = (amount: number, currency = 'INR') => {
    const code = currency.toUpperCase();
    const symbol = code === 'USD' ? '$' : code === 'EUR' ? '€' : code === 'GBP' ? '£' : '₹';
    return `${symbol}${amount}`;
};

const BookingDetail: React.FC = () => {
    const { bookingId } = useParams<{ bookingId: string }>();
    const navigate = useNavigate();

    const [details, setDetails] = useState<{
        booking: BookingData;
        viewerRole: 'student' | 'mentor' | 'admin';
    } | null>(null);
    const booking = details?.booking;
    const isStudent = details?.viewerRole === 'student';
    const isMentor = details?.viewerRole === 'mentor';
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [openingChat, setOpeningChat] = useState(false);

    // Cancel state
    const [showCancel, setShowCancel] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [cancelling, setCancelling] = useState(false);

    // Review state
    const [rating, setRating] = useState(5);
    const [reviewText, setReviewText] = useState('');
    const [submittingReview, setSubmittingReview] = useState(false);

    const fetchBooking = useCallback(async () => {
        if (!bookingId) return;
        try {
            const token = localStorage.getItem('token');
            const { data } = await axios.get(`/api/bookings/${bookingId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setDetails(data.data);
            setError(null);
        } catch (err: unknown) {
            if (axios.isAxiosError(err) && err.response?.status === 401) {
                navigate(`/login?returnTo=${encodeURIComponent(`/bookings/${bookingId}`)}`, { replace: true });
                return;
            }
            const msg = axios.isAxiosError(err)
                ? err.response?.data?.message || 'Failed to load booking'
                : 'Failed to load booking';
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, [bookingId, navigate]);

    useEffect(() => {
        fetchBooking();
    }, [fetchBooking]);

    const handleMessage = async () => {
        if (!booking) return;
        const participantId = isMentor ? booking.student?._id : booking.mentor?.user?._id;
        if (!participantId) {
            toast.error('Unable to start chat right now.');
            return;
        }
        setOpeningChat(true);
        try {
            const token = localStorage.getItem('token');
            const { data } = await axios.post(
                '/api/chat/conversations',
                { participantId, bookingId: booking._id, type: 'mentor' },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            const convId = data.data?.conversation?._id || data.data?._id;
            navigate(convId ? `/messages/${convId}` : '/messages');
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err)
                ? err.response?.data?.message || 'Could not open chat'
                : 'Could not open chat';
            toast.error(msg);
        } finally {
            setOpeningChat(false);
        }
    };

    const handleCancel = async () => {
        if (!booking || cancelReason.trim().length < 5) {
            toast.error('Please enter a reason (at least 5 characters).');
            return;
        }
        setCancelling(true);
        try {
            const token = localStorage.getItem('token');
            const { data } = await axios.put(
                `/api/bookings/${booking.bookingId}/cancel`,
                { reason: cancelReason.trim() },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            toast.success(data.message || 'Booking cancelled');
            setShowCancel(false);
            setCancelReason('');
            fetchBooking();
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err)
                ? err.response?.data?.message || 'Cancellation failed'
                : 'Cancellation failed';
            toast.error(msg);
        } finally {
            setCancelling(false);
        }
    };

    const handleReview = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!booking) return;
        setSubmittingReview(true);
        try {
            const token = localStorage.getItem('token');
            await axios.post(
                `/api/bookings/${booking.bookingId}/review`,
                { rating, review: reviewText.trim() || undefined },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            toast.success('Thanks for your review!');
            fetchBooking();
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err)
                ? err.response?.data?.message || 'Failed to submit review'
                : 'Failed to submit review';
            toast.error(msg);
        } finally {
            setSubmittingReview(false);
        }
    };

    if (loading) {
        return <div className="bd-page"><div className="bd-state">Loading booking details...</div></div>;
    }

    if (error || !booking) {
        return (
            <div className="bd-page">
                <div className="bd-state">
                    <h2>Booking not found</h2>
                    <p>{error || 'We could not find that booking.'}</p>
                    <button className="bd-btn secondary" onClick={() => navigate('/dashboard')}>
                        Back to Dashboard
                    </button>
                </div>
            </div>
        );
    }

    const mentorName = booking.mentor?.user?.name || 'Mentor';
    const studentName = booking.student?.name || 'Student';
    const canCancel = booking.status === 'pending' || booking.status === 'confirmed';
    const canReview = isStudent && booking.status === 'completed' && !booking.studentFeedback?.rating;

    return (
        <div className="bd-page">
            <div className="bd-container">
                <button className="bd-back" onClick={() => navigate(-1)}>
                    <FaArrowLeft /> Back
                </button>

                <div className="bd-header">
                    <div>
                        <span className="bd-id">{booking.bookingId}</span>
                        <h1>Session with {isMentor ? studentName : mentorName}</h1>
                        {!isMentor && booking.mentor?.headline && <p className="bd-subtitle">{booking.mentor.headline}</p>}
                    </div>
                    <span className={`bd-badge status-${booking.status}`}>
                        {booking.status.replace('_', ' ')}
                    </span>
                </div>

                <div className="bd-grid">
                    <div className="bd-card">
                        <h3>Session Details</h3>
                        <div className="bd-meta">
                            <div><FaCalendarAlt /> <span>{new Date(booking.scheduledAt).toLocaleString()}</span></div>
                            <div><FaClock /> <span>{booking.duration} minutes</span></div>
                            <div><FaVideo /> <span>Video call</span></div>
                        </div>

                        {booking.topic && (
                            <div className="bd-field">
                                <label>Topic</label>
                                <p>{booking.topic}</p>
                            </div>
                        )}
                        {booking.agenda && (
                            <div className="bd-field">
                                <label>Agenda</label>
                                <p>{booking.agenda}</p>
                            </div>
                        )}

                        <div className="bd-actions">
                            {booking.videoPath && (isStudent || isMentor) && (
                                <button className="bd-btn primary" onClick={() => navigate(booking.videoPath!)}>
                                    <FaVideo /> Join Video Call
                                </button>
                            )}
                            {!booking.videoPath && (booking.status === 'confirmed' || booking.status === 'in_progress') && (
                                <p role="status">Video meetings are temporarily unavailable. Refresh this page to check again.</p>
                            )}
                            {(isStudent || isMentor) && (
                                <button
                                    className="bd-btn secondary"
                                    onClick={handleMessage}
                                    disabled={openingChat}
                                >
                                    <FaCommentDots /> {openingChat ? 'Opening...' : isMentor ? 'Message Student' : 'Message Mentor'}
                                </button>
                            )}
                            {canCancel && (
                                <button
                                    className="bd-btn danger"
                                    onClick={() => setShowCancel(!showCancel)}
                                >
                                    <FaTimesCircle /> Cancel Booking
                                </button>
                            )}
                        </div>

                        {showCancel && (
                            <div className="bd-cancel-box">
                                <label>Reason for cancellation</label>
                                <textarea
                                    rows={3}
                                    placeholder="Briefly explain why you're cancelling..."
                                    value={cancelReason}
                                    onChange={(e) => setCancelReason(e.target.value)}
                                />
                                <div className="bd-cancel-actions">
                                    <button className="bd-btn secondary" onClick={() => setShowCancel(false)}>
                                        Keep Booking
                                    </button>
                                    <button className="bd-btn danger" onClick={handleCancel} disabled={cancelling}>
                                        {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="bd-card">
                        <h3>Payment Summary</h3>
                        <div className="bd-summary-row">
                            <span>Amount</span>
                            <strong>{formatPrice(booking.payment.amount, booking.payment.currency)}</strong>
                        </div>
                        <div className="bd-summary-row">
                            <span>Status</span>
                            <span className={`bd-pay-status pay-${booking.payment.status}`}>
                                {booking.payment.status}
                            </span>
                        </div>
                        {booking.payment.paidAt && (
                            <div className="bd-summary-row">
                                <span>Paid On</span>
                                <span>{new Date(booking.payment.paidAt).toLocaleDateString()}</span>
                            </div>
                        )}

                        {booking.sessionNotes?.content && (
                            <div className="bd-notes">
                                <h4><FaStickyNote /> Mentor Session Notes</h4>
                                <p>{booking.sessionNotes.content}</p>
                            </div>
                        )}
                    </div>
                </div>

                {canReview && (
                    <form className="bd-card bd-review-form" onSubmit={handleReview}>
                        <h3>Leave a Review</h3>
                        <div className="bd-stars">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                    key={star}
                                    type="button"
                                    className={star <= rating ? 'star active' : 'star'}
                                    onClick={() => setRating(star)}
                                >
                                    <FaStar />
                                </button>
                            ))}
                        </div>
                        <textarea
                            rows={3}
                            placeholder="Share how your session went (optional, min 10 characters)..."
                            value={reviewText}
                            onChange={(e) => setReviewText(e.target.value)}
                        />
                        <button type="submit" className="bd-btn primary" disabled={submittingReview}>
                            {submittingReview ? 'Submitting...' : 'Submit Review'}
                        </button>
                    </form>
                )}

                {booking.studentFeedback?.rating && (
                    <div className="bd-card">
                        <h3>{isStudent ? 'Your Review' : 'Student Review'}</h3>
                        <div className="bd-stars readonly">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <span key={star} className={star <= (booking.studentFeedback?.rating || 0) ? 'star active' : 'star'}>
                                    <FaStar />
                                </span>
                            ))}
                        </div>
                        {booking.studentFeedback.review && <p>{booking.studentFeedback.review}</p>}
                    </div>
                )}
            </div>
        </div>
    );
};

export default BookingDetail;
