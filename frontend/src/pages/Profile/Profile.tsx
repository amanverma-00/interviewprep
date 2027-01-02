import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import axios from 'axios';
import { SiLeetcode, SiCodeforces, SiCodechef, SiGithub } from 'react-icons/si';
import { FaLaptopCode, FaEdit } from 'react-icons/fa';
import '@fontsource-variable/manrope';
import './Profile.css';

interface LeetCodeStat {
    difficulty: string;
    count: number;
}

interface CodeforcesStats {
    rank?: string;
    rating?: number;
    maxRating?: number;
}

interface CodeChefStats {
    "Questions Solved"?: number;
    "Contests"?: number;
    [key: string]: unknown;
}

interface GitHubStats {
    public_repos: number;
    followers: number;
    html_url: string;
    message?: string;
}

interface GfgStats {
    "Problems Solved"?: number;
    "Coding Score"?: number;
    [key: string]: unknown;
}

interface CodingData {
    leetcode?: LeetCodeStat[];
    gfg?: GfgStats;
    codeforces?: CodeforcesStats;
    codechef?: CodeChefStats;
    github?: GitHubStats;
}

interface UserData {
    name: string;
    username: string;
    email: string;
    avatar?: string;
    codingProfiles?: {
        leetcode?: string;
        gfg?: string;
        codeforces?: string;
        codechef?: string;
        github?: string;
    };
}

const Profile: React.FC = () => {
    const navigate = useNavigate();
    const [user, setUser] = useState<UserData | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [handles, setHandles] = useState({
        leetcode: '',
        gfg: '',
        codeforces: '',
        codechef: '',
        github: '',
    });
    const [codingData, setCodingData] = useState<CodingData>({});
    const [loadingData, setLoadingData] = useState(false);

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const token = localStorage.getItem('token');
                if (!token) return navigate('/login');
                const res = await axios.get<{ success: boolean, data: { user: UserData } }>('/api/auth/profile', {
                    headers: { Authorization: `Bearer ${token}` }
                });
                const userData = res.data.data.user;
                setUser(userData);
                if (userData && userData.codingProfiles) {
                    setHandles({
                        leetcode: userData.codingProfiles.leetcode || '',
                        gfg: userData.codingProfiles.gfg || '',
                        codeforces: userData.codingProfiles.codeforces || '',
                        codechef: userData.codingProfiles.codechef || '',
                        github: userData.codingProfiles.github || '',
                    });
                    fetchCodingData(userData.codingProfiles);
                }
            } catch(e) { 
                console.error("Profile fetch error:", e);
                toast.error("Session expired. Please login again.");
                navigate('/login');
            }
        };
        fetchProfile();
    }, [navigate]);

    const fetchCodingData = async (profiles: NonNullable<UserData['codingProfiles']>) => {
        setLoadingData(true);
        const newData: CodingData = {};

        try {
            const promises = [];

            // Fetch LeetCode
            if (profiles.leetcode) {
                promises.push(
                    axios.get(`/api/coding/stats/leetcode/${profiles.leetcode}`)
                        .then(res => {
                            const data = res.data.data;
                            if (data && !data.errors && data.data?.matchedUser?.submitStats?.acSubmissionNum) {
                                newData.leetcode = data.data.matchedUser.submitStats.acSubmissionNum;
                            }
                        })
                        .catch(err => console.error("Leetcode fetch error:", err))
                );
            }

            // Fetch GFG
            if (profiles.gfg) {
                promises.push(
                    axios.get(`/api/coding/stats/gfg/${profiles.gfg}`)
                        .then(res => {
                            const data = res.data.data;
                            if (data && !data.info) newData.gfg = data;
                        })
                        .catch(err => console.error("GFG fetch error:", err))
                );
            }

            // Fetch CodeChef
            if (profiles.codechef) {
                promises.push(
                    axios.get(`/api/coding/stats/codechef/${profiles.codechef}`)
                        .then(res => {
                            const data = res.data.data;
                            if (data && !data.info) newData.codechef = data;
                        })
                        .catch(err => console.error("Codechef fetch error:", err))
                );
            }

            // Fetch CodeForces
            if (profiles.codeforces) {
                promises.push(
                    axios.get(`/api/coding/stats/codeforces/${profiles.codeforces}`)
                        .then(res => {
                            const data = res.data.data;
                            if (data && data.status === 'OK') newData.codeforces = data.result[0];
                        })
                        .catch(err => console.error("Codeforces fetch error:", err))
                );
            }

            // Fetch GitHub
            if (profiles.github) {
                promises.push(
                    axios.get(`/api/coding/stats/github/${profiles.github}`)
                        .then(res => {
                            const data = res.data.data;
                            if (data && !data.message) newData.github = data;
                        })
                        .catch(err => console.error("GitHub fetch error:", err))
                );
            }

            await Promise.allSettled(promises);
            setCodingData(newData);
        } catch (error) {
            console.error("Error fetching coding data:", error);
            toast.error("Failed to fetch some coding profiles.");
        } finally {
            setLoadingData(false);
        }
    };

    const handleSaveHandles = async () => {
        setSaving(true);
        setSaveError('');
        try {
            const token = localStorage.getItem('token');
            const res = await axios.patch<{ success: boolean, data: { user: UserData } }>('/api/auth/profile', {
                codingProfiles: handles
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setUser(res.data.data.user);
            setIsEditing(false);
            toast.success("Coding profiles updated!");
            fetchCodingData(handles);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Failed to update profiles";
            toast.error(message);
            setSaveError(message);
        } finally {
            setSaving(false);
        }
    };

    const platforms = [
        { key: 'leetcode', name: 'LeetCode', Icon: SiLeetcode },
        { key: 'codeforces', name: 'Codeforces', Icon: SiCodeforces },
        { key: 'codechef', name: 'CodeChef', Icon: SiCodechef },
        { key: 'gfg', name: 'GeeksforGeeks', Icon: FaLaptopCode },
        { key: 'github', name: 'GitHub', Icon: SiGithub },
    ] as const;
    const number = (value: number) => new Intl.NumberFormat().format(value);
    const metrics: Record<string, { label: string; value: string | number }[]> = {
        leetcode: codingData.leetcode ? ['All', 'Easy', 'Medium', 'Hard'].map(difficulty => ({
            label: difficulty === 'All' ? 'Total solved' : difficulty,
            value: number(codingData.leetcode?.find(stat => stat.difficulty === difficulty)?.count || 0)
        })) : [],
        codeforces: codingData.codeforces ? [
            { label: 'Rating', value: number(codingData.codeforces.rating || 0) },
            { label: 'Highest rating', value: number(codingData.codeforces.maxRating || 0) },
            { label: 'Rank', value: codingData.codeforces.rank || 'Unrated' }
        ] : [],
        codechef: codingData.codechef ? [
            { label: 'Problems solved', value: number(codingData.codechef['Questions Solved'] || 0) },
            { label: 'Contests', value: number(codingData.codechef.Contests || 0) }
        ] : [],
        gfg: codingData.gfg ? [
            ...(codingData.gfg['Problems Solved'] !== undefined ? [{ label: 'Problems solved', value: number(codingData.gfg['Problems Solved']) }] : []),
            ...(codingData.gfg['Coding Score'] !== undefined ? [{ label: 'Coding score', value: number(codingData.gfg['Coding Score']) }] : [])
        ] : [],
        github: codingData.github ? [
            { label: 'Repositories', value: number(codingData.github.public_repos || 0) },
            { label: 'Followers', value: number(codingData.github.followers || 0) }
        ] : []
    };

    return (
        <main className="coding-profile" id="coding-profile-main" tabIndex={-1}>
            <div className="cp-container">
                <header className="cp-header">
                    <div><h1>Coding profile</h1><p>Your progress across the platforms you practice on.</p></div>
                    <button className="cp-button" disabled={!user || saving} aria-expanded={isEditing} aria-controls="cp-handles"
                        onClick={() => { setIsEditing(true); setSaveError(''); }}><FaEdit aria-hidden="true" /> Edit handles</button>
                </header>
                {!user ? <p role="status" className="cp-loading">Loading your profile…</p> : <>
                    <div className="cp-identity">
                        {user.avatar ? <img src={user.avatar} alt="" width="48" height="48" /> : <span className="cp-initial" aria-hidden="true">{user.name?.trim().charAt(0).toUpperCase() || 'U'}</span>}
                        <div><strong>{user.name}</strong><span>{user.email}</span></div>
                    </div>
                    {isEditing && <form id="cp-handles" className="cp-handles" onSubmit={event => { event.preventDefault(); handleSaveHandles(); }}>
                        <div className="cp-form-heading"><h2>Linked accounts</h2><p>Enter usernames, not profile URLs. Leave a field blank to unlink an account.</p></div>
                        <div className="cp-inputs">
                            {platforms.map(({ key, name }) => <label key={key} className="cp-field" htmlFor={`cp-${key}`}>
                                {name} username
                                <input id={`cp-${key}`} name={key} autoComplete="off" spellCheck={false} value={handles[key]}
                                    onChange={event => setHandles({ ...handles, [key]: event.target.value })} />
                            </label>)}
                        </div>
                        {saveError && <p className="cp-error" role="alert">{saveError}</p>}
                        <div className="cp-form-actions">
                            <button type="submit" className="cp-button" disabled={saving}>{saving ? 'Saving…' : 'Save handles'}</button>
                            <button type="button" className="cp-button cp-secondary" disabled={saving} onClick={() => {
                                setHandles({ leetcode: user.codingProfiles?.leetcode || '', codeforces: user.codingProfiles?.codeforces || '', codechef: user.codingProfiles?.codechef || '', gfg: user.codingProfiles?.gfg || '', github: user.codingProfiles?.github || '' });
                                setIsEditing(false);
                            }}>Cancel</button>
                        </div>
                    </form>}
                    <section aria-label="Platform statistics" className="cp-platforms">
                        {loadingData && <p role="status" className="cp-loading">Fetching platform statistics…</p>}
                        {platforms.map(({ key, name, Icon }) => {
                            const linked = user.codingProfiles?.[key];
                            return <article className="cp-platform" key={key}>
                                <div className="cp-platform-heading"><Icon aria-hidden="true" /><div><h2>{name}</h2><span translate="no">{linked ? `@${linked}` : 'Not linked'}</span></div></div>
                                {linked && !loadingData && metrics[key].length > 0 ? <dl className="cp-metrics">
                                    {metrics[key].map(metric => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>)}
                                </dl> : <p className="cp-platform-note">{linked ? (loadingData ? 'Loading statistics…' : 'Statistics are unavailable. Check your handle or try again later.') : 'Add your username to see statistics here.'}</p>}
                                {key === 'github' && codingData.github?.html_url && <a className="cp-profile-link" href={codingData.github.html_url} target="_blank" rel="noreferrer">View GitHub profile</a>}
                            </article>;
                        })}
                    </section>
                </>}
            </div>
        </main>
    );
};

export default Profile;
