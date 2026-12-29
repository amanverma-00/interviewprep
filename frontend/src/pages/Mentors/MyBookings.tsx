import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { FaCalendarAlt, FaClock, FaVideo } from 'react-icons/fa';
import './MentorDashboard.css';
import './MyBookings.css';

const labels = {
    pending: 'Pending', confirmed: 'Confirmed', in_progress: 'In progress',
    completed: 'Completed', cancelled: 'Cancelled', no_show: 'No show'
};

interface Booking {
    _id: string;
    bookingId?: string;
    status: keyof typeof labels;
    mentor?: { user?: { name: string } };
    scheduledAt: string;
    duration: number;
    topic?: string;
    videoPath?: string;
    payment: { status: string; amount: number; currency: string };
}

interface Results {
    bookings: Booking[];
    pagination: { total: number; pages: number };
}

export default function MyBookings() {
    const [params, setParams] = useSearchParams();
    const filter = params.get('status') || '';
    const status = Object.hasOwn(labels, filter) ? filter : '';
    const requested = Number(params.get('page'));
    const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
    const [reload, setReload] = useState(0);
    const [result, setResult] = useState<Results | 'error' | 'login' | null>(null);
    const token = localStorage.getItem('token');

    useEffect(() => {
        if (!token) return;
        const controller = new AbortController();
        axios.get<{ data: Results }>('/api/bookings', {
            params: { role: 'student', status: status || undefined, page, limit: 10 },
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
            timeout: 15000
        }).then(({ data }) => {
            if (!controller.signal.aborted) setResult(data.data);
        }).catch(error => {
            if (!controller.signal.aborted) setResult(error.response?.status === 401 ? 'login' : 'error');
        });
        return () => controller.abort();
    }, [token, status, page, reload]);

    if (!token || result === 'login') return <Navigate to="/login" replace />;
    const changePage = (next: number, selected = status) => {
        setResult(null);
        setParams({ ...(selected && { status: selected }), page: String(next) });
    };

    return (
        <main className="md-page my-bookings">
            <div className="md-container">
                <header className="md-header">
                    <div>
                        <h1>My Bookings</h1>
                        <p>Sessions you’ve booked with mentors</p>
                    </div>
                    <Link className="md-btn primary" to="/mentors">Browse Mentors</Link>
                </header>
                <div className="mb-toolbar">
                    <select aria-label="Booking status" className="md-btn secondary" value={status}
                        onChange={event => changePage(1, event.target.value)}>
                        <option value="">All statuses</option>
                        {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                    {result && result !== 'error' && <span>{result.pagination.total} {result.pagination.total === 1 ? 'booking' : 'bookings'}</span>}
                </div>
                {!result ? <p role="status">Loading bookings…</p> : result === 'error' ? (
                    <div className="md-empty" role="alert">
                        <p>Couldn’t load your bookings.</p>
                        <button className="md-btn secondary" onClick={() => { setResult(null); setReload(n => n + 1); }}>Try again</button>
                    </div>
                ) : (
                    <>
                        {!result.bookings.length && <div className="md-empty">
                            {status || page > 1 ? <>
                                <p>No bookings match this view.</p>
                                <button className="md-btn secondary" onClick={() => changePage(1, '')}>Show all bookings</button>
                            </> : 'You haven’t booked a mentor session yet.'}
                        </div>}
                        <div className="md-list">
                            {result.bookings.map(b => (
                                <article key={b._id} className="md-booking-card">
                                    <div className="md-booking-info">
                                        <div className="md-booking-top">
                                            <h2>{b.mentor?.user?.name || 'Mentor'}</h2>
                                            <span className={`md-badge status-${b.status}`}>{labels[b.status]}</span>
                                        </div>
                                        <p className="md-booking-topic">{b.topic || 'Mentorship session'}</p>
                                        <div className="md-booking-meta">
                                            <span><FaCalendarAlt />{new Date(b.scheduledAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                                            <span><FaClock />{b.duration} min</span>
                                            <span>{b.bookingId}</span>
                                        </div>
                                    </div>
                                    <div className="mb-actions">
                                        <span className="mb-payment">
                                            {new Intl.NumberFormat('en-IN', { style: 'currency', currency: b.payment.currency, minimumFractionDigits: 0 }).format(b.payment.amount)} · {b.payment.status}
                                        </span>
                                        <div className="md-booking-actions">
                                            {b.videoPath && <Link className="md-btn primary" to={b.videoPath}><FaVideo /> Join Call</Link>}
                                            <Link className="md-btn secondary" to={`/bookings/${b.bookingId || b._id}`}>View Booking</Link>
                                        </div>
                                    </div>
                                </article>
                            ))}
                        </div>
                        {result.pagination.pages > 1 && page <= result.pagination.pages &&
                            <nav className="mb-pagination" aria-label="Booking pages">
                                <button className="md-btn secondary" disabled={page === 1} onClick={() => changePage(page - 1)}>Previous</button>
                                <span>{page} / {result.pagination.pages}</span>
                                <button className="md-btn secondary" disabled={page === result.pagination.pages} onClick={() => changePage(page + 1)}>Next</button>
                            </nav>}
                    </>
                )}
            </div>
        </main>
    );
}
