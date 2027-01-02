import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { FaCalendarAlt, FaClock, FaVideo } from 'react-icons/fa';
import '@fontsource-variable/manrope';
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
        <main className="booking-page my-bookings" id="bookings-main" tabIndex={-1}>
            <div className="booking-container">
                <header className="booking-header">
                    <div>
                        <h1>My bookings</h1>
                        <p>Sessions you’ve booked with mentors</p>
                    </div>
                    <Link className="booking-btn primary" to="/mentors">Find a mentor</Link>
                </header>
                <div className="mb-toolbar">
                    <select name="status" aria-label="Booking status" className="booking-btn secondary minimal-select" value={status}
                        onChange={event => changePage(1, event.target.value)}>
                        <option value="">All statuses</option>
                        {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                    {result && result !== 'error' && <span role="status">{result.pagination.total} {result.pagination.total === 1 ? 'booking' : 'bookings'}</span>}
                </div>
                {!result ? <p role="status">Loading bookings…</p> : result === 'error' ? (
                    <div className="booking-empty" role="alert">
                        <p>Couldn’t load your bookings.</p>
                        <button className="booking-btn secondary" onClick={() => { setResult(null); setReload(n => n + 1); }}>Try again</button>
                    </div>
                ) : (
                    <>
                        {!result.bookings.length && <div className="booking-empty">
                            {status || page > 1 ? <>
                                <p>No bookings match this view.</p>
                                <button className="booking-btn secondary" onClick={() => changePage(1, '')}>Show all bookings</button>
                            </> : 'You haven’t booked a mentor session yet.'}
                        </div>}
                        <div className="booking-list">
                            {result.bookings.map(b => (
                                <article key={b._id} className="booking-booking-card">
                                    <div className="booking-booking-info">
                                        <div className="booking-booking-top">
                                            <h2>{b.mentor?.user?.name || 'Mentor'}</h2>
                                            <span className={`booking-badge status-${b.status}`}>{labels[b.status]}</span>
                                        </div>
                                        <p className="booking-booking-topic">{b.topic || 'Mentorship session'}</p>
                                        <div className="booking-booking-meta">
                                            <span><FaCalendarAlt aria-hidden="true" />{new Date(b.scheduledAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                                            <span><FaClock aria-hidden="true" />{b.duration} min</span>
                                            <span className="mb-reference" translate="no">{b.bookingId}</span>
                                        </div>
                                    </div>
                                    <div className="mb-actions">
                                        <span className="mb-payment">
                                            {new Intl.NumberFormat('en-IN', { style: 'currency', currency: b.payment.currency, minimumFractionDigits: 0 }).format(b.payment.amount)} · {b.payment.status}
                                        </span>
                                        <div className="booking-booking-actions">
                                            {b.videoPath && <Link className="booking-btn primary" to={b.videoPath}><FaVideo aria-hidden="true" /> Join call</Link>}
                                            <Link className="booking-btn secondary" to={`/bookings/${b.bookingId || b._id}`}>View booking</Link>
                                        </div>
                                    </div>
                                </article>
                            ))}
                        </div>
                        {result.pagination.pages > 1 && page <= result.pagination.pages &&
                            <nav className="mb-pagination" aria-label="Booking pages">
                                <button className="booking-btn secondary" disabled={page === 1} onClick={() => changePage(page - 1)}>Previous</button>
                                <span>{page} / {result.pagination.pages}</span>
                                <button className="booking-btn secondary" disabled={page === result.pagination.pages} onClick={() => changePage(page + 1)}>Next</button>
                            </nav>}
                    </>
                )}
            </div>
        </main>
    );
}
