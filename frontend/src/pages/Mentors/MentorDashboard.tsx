import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import {
    FaCalendarAlt,
    FaClock,
    FaVideo,
    FaCheckCircle,
    FaCommentDots,
    FaRupeeSign,
    FaStar,
    FaUsers
} from 'react-icons/fa';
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

    const loadDashboard = useCallback(async () => {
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
                toast.error('Failed to load mentor dashboard');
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
            toast.success('Session started!');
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

    if (loading) {
        return <div className="md-page"><div className="md-state">Loading mentor dashboard...</div></div>;
    }

    if (notMentor) {
        return (
            <div className="md-page">
                <div className="md-state">
                    <h2>Mentor Access Required</h2>
                    <p>Sign in with your Graphora account and submit a mentor application to unlock this dashboard.</p>
                    <Link className="md-btn primary" to="/mentor/apply">Apply to become a mentor</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="md-page">
            <div className="md-container">
                <div className="md-header">
                    <div>
                        <h1>Mentor Dashboard</h1>
                        <p>Manage your upcoming mentorship sessions and connect with students.</p>
                    </div>
                </div>

                <div className="md-stats">
                    <div className="md-stat-card">
                        <FaUsers />
                        <div>
                            <span>Total Sessions</span>
                            <strong>{stats?.totalSessions ?? 0}</strong>
                        </div>
                    </div>
                    <div className="md-stat-card">
                        <FaRupeeSign />
                        <div>
                            <span>Total Earnings</span>
                            <strong>₹{stats?.totalEarnings ?? 0}</strong>
                        </div>
                    </div>
                    <div className="md-stat-card">
                        <FaCalendarAlt />
                        <div>
                            <span>Upcoming</span>
                            <strong>{stats?.upcomingCount ?? 0}</strong>
                        </div>
                    </div>
                    <div className="md-stat-card">
                        <FaStar />
                        <div>
                            <span>Rating</span>
                            <strong>{stats?.rating?.average ? stats.rating.average.toFixed(1) : 'New'}</strong>
                        </div>
                    </div>
                </div>

                <div className="md-section">
                    <h2>Bookings</h2>
                    {bookings.length === 0 ? (
                        <div className="md-empty">No bookings yet.</div>
                    ) : (
                        <div className="md-list">
                            {bookings.map((b) => (
                                <div key={b._id} className="md-booking-card">
                                    <div className="md-booking-info">
                                        <div className="md-booking-top">
                                            <h3>{b.student?.name || 'Student'}</h3>
                                            <span className={`md-badge status-${b.status}`}>
                                                {b.status.replace('_', ' ')}
                                            </span>
                                        </div>
                                        <p className="md-booking-topic">{b.topic || 'General Mentorship'}</p>
                                        <div className="md-booking-meta">
                                            <span><FaCalendarAlt /> {new Date(b.scheduledAt).toLocaleString()}</span>
                                            <span><FaClock /> {b.duration} min</span>
                                            <span className="md-booking-id">{b.bookingId}</span>
                                        </div>
                                    </div>

                                    <div className="md-booking-actions">
                                        {b.status === 'confirmed' && (
                                            <button
                                                className="md-btn primary"
                                                onClick={() => handleStartSession(b)}
                                                disabled={busyId === b.bookingId}
                                            >
                                                <FaVideo /> Start Session
                                            </button>
                                        )}
                                        {b.videoPath && b.status === 'in_progress' && (
                                            <Link className="md-btn secondary" to={b.videoPath}><FaVideo /> Join Call</Link>
                                        )}
                                        {b.status === 'in_progress' && (
                                            <button
                                                className="md-btn success"
                                                onClick={() => handleCompleteSession(b)}
                                                disabled={busyId === b.bookingId}
                                            >
                                                <FaCheckCircle /> Complete
                                            </button>
                                        )}
                                        <button
                                            className="md-btn secondary"
                                            onClick={() => handleMessageStudent(b)}
                                            disabled={busyId === b.bookingId}
                                        >
                                            <FaCommentDots /> Message
                                        </button>
                                        <button
                                            className="md-btn secondary"
                                            onClick={() => navigate(`/bookings/${b.bookingId}`)}
                                        >
                                            Details
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default MentorDashboard;
