import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import axios from 'axios';
import '@fontsource-variable/manrope';
import './Dashboard.css';

const levels = ['easy', 'medium', 'hard'] as const;
type Level = typeof levels[number];
type Profile = {
    name: string;
    username: string;
    level: string;
    languages: string[];
    completedMocks: number;
    totalMocksAttempted: number;
};
type Progress = { level: Level; solved: number; total: number };
const format = new Intl.NumberFormat();

function ProgressPanel() {
    const [rows, setRows] = useState<Progress[] | null>();
    useEffect(() => {
        const controller = new AbortController();
        const config = {
            signal: controller.signal,
            headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
        };
        // The solved endpoint counts distinct accepted problems for each difficulty.
        Promise.all([
            axios.get('/api/problems/stats', config),
            ...levels.map(difficulty => axios.get('/api/problems/user/solved', {
                ...config, params: { difficulty, limit: 1 },
            })),
        ]).then(([catalog, ...results]) => {
            setRows(levels.map((level, i) => ({
                level, total: catalog.data.data[level], solved: results[i].data.data.pagination.total,
            })));
        }).catch(() => { if (!controller.signal.aborted) setRows(null); });
        return () => controller.abort();
    }, []);
    const solved = rows?.reduce((sum, row) => sum + row.solved, 0) ?? 0;
    const total = rows?.reduce((sum, row) => sum + row.total, 0) ?? 0;

    return <section className="db-progress" aria-label="Practice progress">
        {rows ? <>
            <div className="db-count">
                <svg viewBox="0 0 140 140" aria-hidden="true">
                    <circle cx="70" cy="70" r="66" />
                    <circle cx="70" cy="70" r="66" pathLength="100"
                        strokeDasharray={`${total ? 100 * solved / total : 0} 100`} />
                </svg>
                <strong>{format.format(solved)}</strong>
                <span>of {format.format(total)} solved</span>
            </div>
            <div><h2>Practice progress</h2>
            {rows.map(row => <div className="db-level" key={row.level}>
                <div><span className={row.level}>{row.level}</span>
                    <span>{format.format(row.solved)} / {format.format(row.total)}</span></div>
                <div className="db-track" aria-hidden="true">
                    <span className={row.level} style={{ width: row.total ? Math.min(100, 100 * row.solved / row.total) + '%' : 0 }} />
                </div>
            </div>)}</div>
        </> : <p role="status">{rows === null ? 'Progress is unavailable. Reload to try again.' : 'Loading progress…'}</p>}
    </section>;
}

type ActivityDay = { date: string; count: number };
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function ActivityCalendar() {
    const [activity, setActivity] = useState<ActivityDay[] | null>();
    const calendarRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const controller = new AbortController();
        axios.get('/api/submit/activity', {
            signal: controller.signal,
            headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
            params: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
        }).then(({ data }) => setActivity(data.data.days)).catch(() => {
            if (!controller.signal.aborted) setActivity(null);
        });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        if (activity && calendarRef.current) calendarRef.current.scrollLeft = calendarRef.current.scrollWidth;
    }, [activity]);

    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const first = new Date(today);
    first.setDate(first.getDate() - 364);
    const gridStart = new Date(first);
    gridStart.setDate(gridStart.getDate() - gridStart.getDay());
    const counts = new Map(activity?.map(day => [day.date, day.count]) || []);
    const dates: Date[] = [];
    for (let day = new Date(gridStart); day <= today; day.setDate(day.getDate() + 1)) dates.push(new Date(day));
    const weeks = Math.ceil(dates.length / 7);
    const total = dates.reduce((sum, date) => sum + (date >= first ? counts.get(dayKey(date)) || 0 : 0), 0);
    const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
    const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'short' });

    return <section className="db-activity" aria-labelledby="activity-heading">
        <div className="db-row"><div><h2 id="activity-heading">Activity</h2>
            <p>{activity ? `${format.format(total)} accepted ${total === 1 ? 'submission' : 'submissions'} in the past year` : 'Accepted submissions in the past year'}</p></div>
            <Link to="/problems">Practice problems <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>
        {activity ? <>
            <div className="db-activity-scroll" ref={calendarRef} role="region" aria-label="Activity calendar" tabIndex={0}>
                <div className="db-calendar" style={{ '--activity-weeks': weeks } as CSSProperties}>
                    <div className="db-calendar-months" aria-hidden="true">
                        {dates.flatMap((date, index) => date.getDate() <= 7 && date >= first && date.getDay() === 0
                            ? [<span key={dayKey(date)} style={{ gridColumn: Math.floor(index / 7) + 1 }}>{monthLabel.format(date)}</span>] : [])}
                    </div>
                    <div className="db-calendar-body">
                        <div className="db-calendar-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
                        <div className="db-calendar-days" role="img" aria-label={`Calendar of ${format.format(total)} accepted submissions over the past year. Darker squares mean more submissions.`}>
                            {dates.map(date => {
                                const inRange = date >= first;
                                const count = inRange ? counts.get(dayKey(date)) || 0 : 0;
                                const level = count >= 7 ? 4 : count >= 4 ? 3 : count >= 2 ? 2 : count >= 1 ? 1 : 0;
                                return <span key={dayKey(date)} className={`db-activity-day level-${level}${inRange ? '' : ' outside'}`}
                                    aria-hidden="true" title={inRange ? `${dateLabel.format(date)}: ${count} accepted ${count === 1 ? 'submission' : 'submissions'}` : undefined} />;
                            })}
                        </div>
                    </div>
                </div>
            </div>
            <ul className="db-activity-details" aria-label="Days with accepted submissions">
                {dates.filter(date => date >= first && (counts.get(dayKey(date)) || 0) > 0).map(date => {
                    const count = counts.get(dayKey(date)) || 0;
                    return <li key={dayKey(date)}>{dateLabel.format(date)}: {count} accepted {count === 1 ? 'submission' : 'submissions'}</li>;
                })}
            </ul>
            <div className="db-activity-foot"><span>Each square is one day. Scroll for earlier months.</span>
                <div className="db-activity-key" aria-label="Activity scale from no submissions to seven or more"><span>Less</span>{[0,1,2,3,4].map(level => <i key={level} className={`level-${level}`} aria-hidden="true" />)}<span>More</span></div>
            </div>
        </> : <p role="status" className="db-activity-state">{activity === null ? 'Activity is unavailable. Reload to try again.' : 'Loading activity?'}</p>}
    </section>;
}

export default function Dashboard() {
    const navigate = useNavigate();
    const [user, setUser] = useState<Profile | null>();
    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token) { navigate('/login'); return; }
        const controller = new AbortController();
        axios.get('/api/auth/profile', {
            signal: controller.signal, headers: { Authorization: 'Bearer ' + token },
        }).then(({ data }) => {
            const profile = data.data?.user;
            setUser(profile ?? null);
            if (profile?.name) {
                localStorage.setItem('userName', profile.name);
                window.dispatchEvent(new Event('authChange'));
            }
        }).catch(err => {
            if (controller.signal.aborted) return;
            if (err.response?.status === 401) {
                localStorage.removeItem('token');
                navigate('/login');
            } else setUser(null);
        });
        return () => controller.abort();
    }, [navigate]);

    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    return <main id="dashboard-main" className="db-page" tabIndex={-1}>
        <div className="db-wrap">
            {!user ? <div role="status">{user === null ? <>Could not load your dashboard. <a href="/dashboard">Try again</a></> : 'Loading dashboard…'}</div> : <>
                <header className="db-heading">
                    <div>
                        <h1>{greeting}, <em>{user.name?.trim().split(' ')[0] || user.username}.</em></h1>
                        <p>{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now)}</p>
                    </div>
                    <Link className="db-primary" to="/mock-test">Take a mock test <ArrowRight size={17} aria-hidden="true" /></Link>
                </header>
                <div className="db-overview">
                    <ProgressPanel />
                    <section className="db-account">
                        <div className="db-row"><h2>Account</h2><Link to="/profile">@{user.username}</Link></div>
                        <dl>
                            <div><dt>Level</dt><dd>{user.level || 'Unspecified'}</dd></div>
                            <div><dt>Languages</dt><dd>{user.languages?.join(', ') || 'None selected'}</dd></div>
                            <div><dt>Mock tests completed</dt><dd><Link to="/mock-test/history">
                                {format.format(user.completedMocks ?? 0)} of {format.format(user.totalMocksAttempted ?? 0)}
                                <ArrowUpRight size={16} aria-hidden="true" />
                            </Link></dd></div>
                        </dl>
                    </section>
                </div>
                <ActivityCalendar />
                <section className="db-links" aria-labelledby="db-links-heading">
                    <h2 id="db-links-heading">Interview prep</h2>
                    <div className="db-link-list">
                        <Link to="/roadmaps">Learning roadmaps <ArrowUpRight aria-hidden="true" /></Link>
                        <Link to="/companies">Company guides <ArrowUpRight aria-hidden="true" /></Link>
                        <Link to="/mentors">Find a mentor <ArrowUpRight aria-hidden="true" /></Link>
                        <Link to="/bookings">My bookings <ArrowUpRight aria-hidden="true" /></Link>
                    </div>
                </section>
                <footer>
                    <Link to="/profile">Coding profile <ArrowUpRight aria-hidden="true" /></Link>
                    <Link to="/settings">Profile and social links <ArrowUpRight aria-hidden="true" /></Link>
                </footer>
            </>}
        </div>
    </main>;
}
