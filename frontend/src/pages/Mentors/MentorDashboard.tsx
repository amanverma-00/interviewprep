import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import {
    FaCalendarAlt,
    FaClock,
    FaVideo,
    FaCheckCircle,
    FaCommentDots
} from 'react-icons/fa';
import '@fontsource-variable/manrope';
import './MentorDashboard.css';

interface MentorBooking {
    _id: string;
    bookingId: string;
    scheduledAt: string;
    duration: 30 | 60;
    topic?: string;
    status: 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
    videoPath?: string;
    payment: { amount: number; currency: string; status: string };
    student?: { _id: string; name: string; avatar?: string };
}

interface DashboardStats {
    totalSessions?: number;
    totalEarnings?: number;
    upcomingCount?: number;
    rating?: { average: number; count: number };
}

const MentorDashboard: React.FC = () => {
    const navigate = useNavigate();
    const [stats, setStats] = useState<DashboardStats | null>(null);
    const [bookings, setBookings] = useState<MentorBooking[]>([]);
    const [loading, setLoading] = useState(true);
    const [notMentor, setNotMentor] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [loadError, setLoadError] = useState(false);

    const loadDashboard = useCallback(async () => {
        setLoadError(false);
        const token = localStorage.getItem('token');
        const headers = { Authorization: `Bearer ${token}` };
        try {
            const [statsRes, bookingsRes] = await Promise.all([
                axios.get('/api/mentors/dashboard/stats', { headers }),
                axios.get('/api/bookings?role=mentor&limit=25', { headers })
            ]);
            setStats(statsRes.data.data.stats);
            setBookings(bookingsRes.data?.data?.bookings || []);
            setNotMentor(false);
        } catch (err: unknown) {
            if (axios.isAxiosError(err) && (err.response?.status === 403 || err.response?.status === 404)) {
                setNotMentor(true);
            } else {
                setLoadError(true);
                toast.error('Could not load your mentor dashboard');
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    const handleStartSession = async (booking: MentorBooking) => {
        setBusyId(booking.bookingId);
        try {
            const token = localStorage.getItem('token');
            const { data } = await axios.put(
                `/api/bookings/${booking.bookingId}/start`,
                {},
                { headers: { Authorization: `Bearer ${token}` } }
            );
            toast.success('Session started');
            if (data.data.booking.videoPath) {
                navigate(data.data.booking.videoPath);
                return;
            }
            loadDashboard();
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err)
                ? err.response?.data?.message || 'Could not start session'
                : 'Could not start session';
            toast.error(msg);
        } finally {
            setBusyId(null);
        }
    };

    const handleCompleteSession = async (booking: MentorBooking) => {
        setBusyId(booking.bookingId);
        try {
            const token = localStorage.getItem('token');
            await axios.put(
                `/api/bookings/${booking.bookingId}/complete`,
                {},
                { headers: { Authorization: `Bearer ${token}` } }
            );
            toast.success('Session marked as completed');
            loadDashboard();
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err)
                ? err.response?.data?.message || 'Could not complete session'
                : 'Could not complete session';
            toast.error(msg);
        } finally {
            setBusyId(null);
        }
    };

    const handleMessageStudent = async (booking: MentorBooking) => {
        if (!booking.student?._id) return;
        setBusyId(booking.bookingId);
        try {
            const token = localStorage.getItem('token');
            const { data } = await axios.post(
                '/api/chat/conversations',
                { participantId: booking.student._id, bookingId: booking._id, type: 'mentor' },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            const convId = data.data?.conversation?._id || data.data?._id;
            navigate(convId ? `/messages/${convId}` : '/messages');
        } catch {
            toast.error('Could not open chat');
        } finally {
            setBusyId(null);
        }
    };

    const number = (value: number) => new Intl.NumberFormat().format(value);
    const labels: Record<MentorBooking['status'], string> = {
        pending: 'Pending', confirmed: 'Confirmed', in_progress: 'In progress',
        completed: 'Completed', cancelled: 'Cancelled', no_show: 'No show'
    };

    return (
        <main className="mentor-dashboard" id="mentor-dashboard-main" tabIndex={-1}>
            <div className="md-container">
                <header className="md-header">
                    <div><h1>Mentor dashboard</h1><p>Your sessions, earnings, and student bookings in one place.</p></div>
                    {!loading && !notMentor && !loadError && <button className="md-btn secondary" onClick={() => { setLoading(true); loadDashboard(); }}>Refresh</button>}
                </header>
                {loading ? <p className="md-state" role="status">Loading mentor dashboard…</p> : notMentor ? (
                    <section className="md-state">
                        <h2>Mentor access required</h2>
                        <p>Submit a mentor application to get started, or check the status of your existing application.</p>
                        <Link className="md-btn primary" to="/mentor/apply">View mentor application</Link>
                    </section>
                ) : loadError ? <section className="md-state" role="alert">
                    <h2>Could not load your dashboard</h2><p>Try again to see your session totals and bookings.</p>
                    <button className="md-btn secondary" onClick={() => { setLoading(true); loadDashboard(); }}>Try again</button>
                </section> : <>
                    <dl className="md-stats">
                        <div><dt>Completed sessions</dt><dd>{number(stats?.totalSessions ?? 0)}</dd></div>
                        <div><dt>Total earnings</dt><dd>{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(stats?.totalEarnings ?? 0)}</dd></div>
                        <div><dt>Upcoming sessions</dt><dd>{number(stats?.upcomingCount ?? 0)}</dd></div>
                        <div><dt>Student rating</dt><dd>{stats?.rating?.count ? <>{new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(stats.rating.average)}<span className="md-rating-total"> / 5</span></> : 'Not rated'} </dd>
                            <span className="md-review-count">{stats?.rating?.count ? `${number(stats.rating.count)} ${stats.rating.count === 1 ? 'review' : 'reviews'}` : 'No reviews yet'}</span>
                        </div>
                    </dl>
                    <section className="md-section" aria-labelledby="md-bookings-heading">
                        <div className="md-section-heading"><div><h2 id="md-bookings-heading">Recent bookings</h2><p>{bookings.length === 25 ? 'Showing your 25 most recently scheduled bookings.' : 'Session details and the actions you need for each student.'}</p></div>
                            <span className="md-list-count">{number(bookings.length)} {bookings.length === 1 ? 'booking' : 'bookings'}</span>
                        </div>
                        {bookings.length === 0 ? <div className="md-empty"><h3>No bookings yet</h3><p>Your student sessions will appear here when they are booked.</p></div> : <div className="md-list">
                            {bookings.map(b => <article key={b._id} className="md-booking">
                                <div className="md-booking-info">
                                    <div className="md-booking-top"><h3>{b.student?.name || 'Student'}</h3><span className={`md-badge status-${b.status}`}>{labels[b.status]}</span></div>
                                    <p className="md-booking-topic">{b.topic || 'General mentorship'}</p>
                                    <div className="md-booking-meta">
                                        <span><FaCalendarAlt aria-hidden="true" /><time dateTime={b.scheduledAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(b.scheduledAt))}</time></span>
                                        <span><FaClock aria-hidden="true" />{b.duration} min</span>
                                        <span className="md-booking-id" translate="no">{b.bookingId}</span>
                                    </div>
                                </div>
                                <div className="md-booking-actions">
                                    {b.status === 'confirmed' && <button className="md-btn primary" onClick={() => handleStartSession(b)} disabled={busyId !== null}><FaVideo aria-hidden="true" />{busyId === b.bookingId ? 'Please wait…' : 'Start session'}</button>}
                                    {b.videoPath && b.status === 'in_progress' && <Link className="md-btn primary" to={b.videoPath}><FaVideo aria-hidden="true" />Join call</Link>}
                                    {b.status === 'in_progress' && <button className="md-btn secondary" onClick={() => handleCompleteSession(b)} disabled={busyId !== null}><FaCheckCircle aria-hidden="true" />Complete</button>}
                                    <button className="md-btn secondary" onClick={() => handleMessageStudent(b)} disabled={busyId !== null || !b.student?._id}><FaCommentDots aria-hidden="true" />Message</button>
                                    <Link className="md-details" to={`/bookings/${b.bookingId}`}>Details<span className="md-sr-only"> for {b.student?.name || 'student'}, {b.bookingId}</span></Link>
                                </div>
                            </article>)}
                        </div>}
                    </section>
                </>}
            </div>
        </main>
    );
};

export default MentorDashboard;
