import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { FaArrowRight, FaCheckCircle, FaClock, FaUserTie } from 'react-icons/fa';
import '@fontsource-variable/manrope';
import './MentorApplication.css';

const EXPERTISE = ['DSA', 'System Design', 'Frontend', 'Backend', 'ML/AI', 'DevOps', 'Mobile'];
const TOPICS = [
    'DSA Problem Solving', 'System Design', 'Resume Review', 'Mock Interview',
    'Career Guidance', 'Frontend Development', 'Backend Development', 'ML/AI Guidance'
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIMEZONES = ['Asia/Kolkata', 'UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London'];

interface ApplicationStatus {
    status: 'pending' | 'approved' | 'rejected';
    applicationNote?: string;
    headline?: string;
}

interface FormState {
    headline: string;
    bio: string;
    expertise: string[];
    topics: string[];
    languages: string;
    years: string;
    currentCompany: string;
    currentRole: string;
    days: number[];
    start: string;
    end: string;
    thirtyMin: string;
    sixtyMin: string;
    currency: string;
    timezone: string;
    linkedinUrl: string;
}

const initialForm: FormState = {
    headline: '', bio: '', expertise: [], topics: [], languages: '', years: '',
    currentCompany: '', currentRole: '', days: [], start: '09:00', end: '17:00',
    thirtyMin: '', sixtyMin: '', currency: 'INR', timezone: 'Asia/Kolkata', linkedinUrl: ''
};

export default function MentorApplication() {
    const navigate = useNavigate();
    const token = localStorage.getItem('token');
    const [form, setForm] = useState(initialForm);
    const [application, setApplication] = useState<ApplicationStatus | null>(null);
    const [hasApplication, setHasApplication] = useState(false);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!token) return;
        const controller = new AbortController();
        axios.get('/api/mentors/application-status', {
            headers: { Authorization: `Bearer ${token}` }, signal: controller.signal
        }).then(({ data }) => {
            const current = data.data.application as ApplicationStatus | null;
            setApplication(current);
            setHasApplication(Boolean(current));
        }).catch(err => {
            if (controller.signal.aborted) return;
            if (axios.isAxiosError(err) && err.response?.status === 401) {
                navigate(`/login?returnTo=${encodeURIComponent('/mentor/apply')}`, { replace: true });
            } else {
                setError('Could not load your application status. Please try again.');
            }
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [navigate, token]);

    const toggleChoice = (field: 'expertise' | 'topics', value: string, max: number) => {
        setForm(current => {
            const selected = current[field];
            if (selected.includes(value)) return { ...current, [field]: selected.filter(item => item !== value) };
            if (selected.length >= max) return current;
            return { ...current, [field]: [...selected, value] };
        });
    };

    const toggleDay = (day: number) => setForm(current => ({
        ...current, days: current.days.includes(day)
            ? current.days.filter(value => value !== day)
            : [...current.days, day].sort((a, b) => a - b)
    }));

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError('');
        const languages = form.languages.split(',').map(value => value.trim()).filter(Boolean);
        if (!form.expertise.length || !form.topics.length || !languages.length || !form.days.length) {
            setError('Choose expertise, session topics, languages, and at least one available day.');
            return;
        }
        if (!form.thirtyMin && !form.sixtyMin) {
            setError('Enter a price for at least one session length.');
            return;
        }
        if (form.end <= form.start) {
            setError('Your availability end time must be later than the start time.');
            return;
        }

        const payload = {
            headline: form.headline.trim(), bio: form.bio.trim(), expertise: form.expertise,
            sessionTopics: form.topics, languages,
            experience: {
                ...(form.years && { years: Number(form.years) }),
                ...(form.currentCompany.trim() && { currentCompany: form.currentCompany.trim() }),
                ...(form.currentRole.trim() && { currentRole: form.currentRole.trim() }), pastCompanies: []
            },
            availability: form.days.map(dayOfWeek => ({
                dayOfWeek, slots: [{ start: form.start, end: form.end }]
            })),
            timezone: form.timezone,
            pricing: {
                ...(form.thirtyMin && { thirtyMin: Number(form.thirtyMin) }),
                ...(form.sixtyMin && { sixtyMin: Number(form.sixtyMin) }), currency: form.currency
            },
            ...(form.linkedinUrl.trim() && { linkedinUrl: form.linkedinUrl.trim() })
        };

        setSubmitting(true);
        try {
            await axios.post('/api/mentors/apply', payload, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setApplication({ status: 'pending', headline: form.headline.trim() });
            setHasApplication(true);
        } catch (err: unknown) {
            if (axios.isAxiosError(err) && err.response?.status === 401) {
                navigate(`/login?returnTo=${encodeURIComponent('/mentor/apply')}`, { replace: true });
                return;
            }
            setError(axios.isAxiosError(err)
                ? err.response?.data?.message || 'Could not submit your application.'
                : 'Could not submit your application.');
        } finally {
            setSubmitting(false);
        }
    };

    if (!token) return <Navigate replace to={`/login?returnTo=${encodeURIComponent('/mentor/apply')}`} />;
    if (loading) return <main className="mentor-application" id="mentor-application-main" tabIndex={-1}><div className="ma-state" role="status">Loading your mentor application…</div></main>;

    if (hasApplication && application) {
        const approved = application.status === 'approved';
        const rejected = application.status === 'rejected';
        return (
            <main className="mentor-application" id="mentor-application-main" tabIndex={-1}>
                <section className="ma-state-card">
                    <div className={`ma-state-icon ${approved ? 'approved' : rejected ? 'rejected' : ''}`}>
                        {approved ? <FaCheckCircle aria-hidden="true" /> : rejected ? <FaUserTie aria-hidden="true" /> : <FaClock aria-hidden="true" />}
                    </div>
                    <h1>{approved ? 'You’re approved' : rejected ? 'Application update' : 'Your application is under review'}</h1>
                    <p>{approved
                        ? 'Your mentor profile is active. Open your dashboard to manage your sessions.'
                        : rejected
                            ? application.applicationNote || 'Your application was not approved. Contact the Graphora team if you need help.'
                            : 'Thanks for applying. We’ll review your profile and update you when a decision is made.'}</p>
                    <div className="ma-state-actions">
                        {approved && <Link className="ma-primary" to="/mentor/dashboard">Open mentor dashboard <FaArrowRight aria-hidden="true" /></Link>}
                        {!approved && <Link className="ma-secondary" to="/mentors">Browse mentors</Link>}
                    </div>
                </section>
            </main>
        );
    }

    return (
        <main className="mentor-application" id="mentor-application-main" tabIndex={-1}>
            <header className="ma-hero">
                <h1>Become a mentor</h1>
                <p>Tell learners what you can help with. Applications are reviewed before a profile can accept bookings.</p>
                <div className="ma-account-note">Use your existing Graphora account to apply and manage sessions.</div>
            </header>

            <form className="ma-form" onSubmit={submit}>
                <section className="ma-section">
                    <div className="ma-section-heading"><div><h2>Your profile</h2><p>Give learners a clear reason to book a session with you.</p></div></div>
                    <div className="ma-section-body">
                    <label className="ma-field">Profile headline
                        <input name="headline" autoComplete="off" value={form.headline} minLength={10} maxLength={150} required placeholder="Senior backend engineer helping you prepare for system design interviews" onChange={event => setForm({ ...form, headline: event.target.value })} />
                        <small>{form.headline.length}/150 characters</small>
                    </label>
                    <label className="ma-field">About your experience
                        <textarea name="bio" autoComplete="off" value={form.bio} minLength={50} maxLength={2000} required rows={6} placeholder="Describe your experience, the teams or products you have worked on, and what learners can expect from a session." onChange={event => setForm({ ...form, bio: event.target.value })} />
                        <small>{form.bio.length}/2000 characters</small>
                    </label>
                    <div className="ma-field"><span className="ma-label">Expertise <small>Choose up to 5</small></span><div className="ma-options">{EXPERTISE.map(option => <label key={option} className={form.expertise.includes(option) ? 'selected' : ''}><input name="expertise" value={option} type="checkbox" checked={form.expertise.includes(option)} onChange={() => toggleChoice('expertise', option, 5)} />{option}</label>)}</div></div>
                    <div className="ma-field"><span className="ma-label">Session topics <small>Choose at least 1</small></span><div className="ma-options">{TOPICS.map(option => <label key={option} className={form.topics.includes(option) ? 'selected' : ''}><input name="topics" value={option} type="checkbox" checked={form.topics.includes(option)} onChange={() => toggleChoice('topics', option, 8)} />{option}</label>)}</div></div>
                    <label className="ma-field">Languages
                        <input name="languages" autoComplete="off" value={form.languages} required placeholder="English, Hindi" onChange={event => setForm({ ...form, languages: event.target.value })} />
                        <small>Separate languages with commas.</small>
                    </label>
                    </div>
                </section>

                <section className="ma-section">
                    <div className="ma-section-heading"><div><h2>Experience</h2><p>These details help learners understand your background.</p></div></div>
                    <div className="ma-section-body">
                    <div className="ma-fields-grid">
                        <label className="ma-field">Years of experience<input name="years" autoComplete="off" type="number" min="0" max="50" value={form.years} onChange={event => setForm({ ...form, years: event.target.value })} /></label>
                        <label className="ma-field">Current role<input name="currentRole" autoComplete="organization-title" maxLength={100} value={form.currentRole} placeholder="Staff Software Engineer" onChange={event => setForm({ ...form, currentRole: event.target.value })} /></label>
                        <label className="ma-field">Company<input name="currentCompany" autoComplete="organization" maxLength={100} value={form.currentCompany} placeholder="Company name" onChange={event => setForm({ ...form, currentCompany: event.target.value })} /></label>
                        <label className="ma-field">LinkedIn profile<input name="linkedinUrl" autoComplete="url" type="url" value={form.linkedinUrl} placeholder="https://www.linkedin.com/in/…" onChange={event => setForm({ ...form, linkedinUrl: event.target.value })} /></label>
                    </div>
                </div>
                </section>

                <section className="ma-section">
                    <div className="ma-section-heading"><div><h2>Availability and pricing</h2><p>Set the weekly times and session prices you can offer.</p></div></div>
                    <div className="ma-section-body">
                    <div className="ma-field"><span className="ma-label">Available days <small>Select at least one</small></span><div className="ma-options ma-days">{DAYS.map((day, index) => <label key={day} className={form.days.includes(index) ? 'selected' : ''}><input name="days" value={index} type="checkbox" checked={form.days.includes(index)} onChange={() => toggleDay(index)} />{day}</label>)}</div></div>
                    <div className="ma-fields-grid">
                        <label className="ma-field">From<input name="start" autoComplete="off" type="time" value={form.start} onChange={event => setForm({ ...form, start: event.target.value })} /></label>
                        <label className="ma-field">Until<input name="end" autoComplete="off" type="time" value={form.end} onChange={event => setForm({ ...form, end: event.target.value })} /></label>
                        <label className="ma-field">Timezone<select className="minimal-select" name="timezone" autoComplete="off" value={form.timezone} onChange={event => setForm({ ...form, timezone: event.target.value })}>{TIMEZONES.map(zone => <option key={zone}>{zone}</option>)}</select></label>
                        <label className="ma-field">Currency<select className="minimal-select" name="currency" autoComplete="off" value={form.currency} onChange={event => setForm({ ...form, currency: event.target.value })}><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option></select></label>
                        <label className="ma-field">30-minute session<input name="thirtyMin" autoComplete="off" type="number" min="100" max="50000" value={form.thirtyMin} placeholder="Optional" onChange={event => setForm({ ...form, thirtyMin: event.target.value })} /></label>
                        <label className="ma-field">60-minute session<input name="sixtyMin" autoComplete="off" type="number" min="200" max="100000" value={form.sixtyMin} placeholder="Optional" onChange={event => setForm({ ...form, sixtyMin: event.target.value })} /></label>
                    </div>
                </div>
                </section>

                {error && <p className="ma-error" role="alert">{error}</p>}
                <footer className="ma-submit-row"><p>You can update your profile after approval.</p><button type="submit" className="ma-primary" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit application'} <FaArrowRight aria-hidden="true" /></button></footer>
            </form>
        </main>
    );
}
