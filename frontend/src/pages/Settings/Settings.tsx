import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import '@fontsource-variable/manrope';
import './Settings.css';

interface UserData {
    name: string;
    username: string;
    email: string;
    level: string;
    languages: string[];
    college?: string;
    bio?: string;
    socialLinks?: {
        github?: string;
        linkedin?: string;
        portfolio?: string;
    };
    createdAt: string;
}

const LANGUAGES = ['JavaScript', 'Python', 'Java', 'C++', 'C', 'C#', 'Go', 'Ruby', 'Swift'] as const;
const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;

const Settings = () => {
    const navigate = useNavigate();
    const [user, setUser] = useState<UserData | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const [activeTab, setActiveTab] = useState('profile');

    const [formData, setFormData] = useState({
        name: '',
        bio: '',
        college: '',
        level: 'beginner',
        languages: [] as string[],
        github: '',
        linkedin: '',
        portfolio: ''
    });

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const token = localStorage.getItem('token');
                if (!token) {
                    navigate('/login');
                    return;
                }

                const response = await axios.get('/api/auth/profile', {
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (response.data.success) {
                    const userData = response.data.data.user;
                    setUser(userData);
                    setFormData({
                        name: userData.name || '',
                        bio: userData.bio || '',
                        college: userData.college || '',
                        level: userData.level || 'beginner',
                        languages: userData.languages || [],
                        github: userData.socialLinks?.github || '',
                        linkedin: userData.socialLinks?.linkedin || '',
                        portfolio: userData.socialLinks?.portfolio || ''
                    });
                }
            } catch (err) {
                console.error('Failed to fetch profile:', err);
                localStorage.removeItem('token');
                navigate('/login');
            } finally {
                setLoading(false);
            }
        };

        fetchProfile();
    }, [navigate]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleLanguageToggle = (lang: string) => {
        if (formData.languages.includes(lang)) {
            setFormData({
                ...formData,
                languages: formData.languages.filter(l => l !== lang)
            });
        } else {
            setFormData({
                ...formData,
                languages: [...formData.languages, lang]
            });
        }
    };

    const handleSave = async () => {
        setSaving(true);
        setNotice(null);
        try {
            const token = localStorage.getItem('token');
            const payload = {
                name: formData.name,
                bio: formData.bio || undefined,
                college: formData.college || undefined,
                level: formData.level,
                languages: formData.languages.length ? formData.languages : undefined,
                socialLinks: {
                    github: formData.github || undefined,
                    linkedin: formData.linkedin || undefined,
                    portfolio: formData.portfolio || undefined
                }
            };

            await axios.patch('/api/auth/profile', payload, {
                headers: { Authorization: `Bearer ${token}` }
            });

            toast.success('Settings saved');
            setNotice({ kind: 'success', text: 'Your changes have been saved.' });
            // Update localStorage with new name
            localStorage.setItem('userName', formData.name);
            window.dispatchEvent(new Event('authChange'));
        } catch (err: unknown) {
            console.error('Failed to save:', err);
            const axiosError = err as { response?: { data?: { message?: string } } };
            const message = axiosError.response?.data?.message || 'Could not save your settings. Try again.';
            toast.error(message);
            setNotice({ kind: 'error', text: message });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <main className="settings-page" id="settings-main" tabIndex={-1}><div className="st-container"><p role="status">Loading settings…</p></div></main>;
    }

    return (
        <main className="settings-page" id="settings-main" tabIndex={-1}>
            <div className="st-container">
                <header className="st-header"><h1>Settings</h1><p>Manage your profile and account details.</p></header>
                <div className="st-layout">
                    <nav className="st-nav" aria-label="Settings sections">
                        {['profile', 'account', 'preferences'].map(tab => <button key={tab} className={activeTab === tab ? 'active' : ''}
                            aria-current={activeTab === tab ? 'page' : undefined} aria-controls="st-content" onClick={() => setActiveTab(tab)}>
                            {tab.charAt(0).toUpperCase() + tab.slice(1)}
                        </button>)}
                    </nav>
                    <div className="st-content" id="st-content">
                        {activeTab === 'profile' && <form onSubmit={event => { event.preventDefault(); handleSave(); }}>
                            <section className="st-section" aria-labelledby="st-profile-heading">
                                <h2 id="st-profile-heading">Your profile</h2>
                                <p className="st-description">Update your name, background, and coding experience.</p>
                                <label className="st-field" htmlFor="st-name">Full name
                                    <input id="st-name" name="name" autoComplete="name" value={formData.name} onChange={handleChange} required />
                                </label>
                                <label className="st-field" htmlFor="st-bio">Bio
                                    <textarea id="st-bio" name="bio" autoComplete="off" value={formData.bio} onChange={handleChange} rows={4} placeholder="A little about your experience and interests" />
                                </label>
                                <div className="st-row">
                                    <label className="st-field" htmlFor="st-college">College
                                        <input id="st-college" name="college" autoComplete="organization" value={formData.college} onChange={handleChange} placeholder="Your college or university" />
                                    </label>
                                    <label className="st-field" htmlFor="st-level">Experience level
                                        <select id="st-level" name="level" className="minimal-select" value={formData.level} onChange={handleChange}>
                                            {LEVELS.map(level => <option key={level} value={level}>{level.charAt(0).toUpperCase() + level.slice(1)}</option>)}
                                        </select>
                                    </label>
                                </div>
                                <fieldset className="st-languages"><legend>Programming languages</legend>
                                    <div>{LANGUAGES.map(lang => <label key={lang} className={formData.languages.includes(lang) ? 'selected' : ''}>
                                        <input type="checkbox" name="languages" value={lang} checked={formData.languages.includes(lang)} onChange={() => handleLanguageToggle(lang)} />{lang}
                                    </label>)}</div>
                                </fieldset>
                            </section>
                            <section className="st-section" aria-labelledby="st-links-heading">
                                <h2 id="st-links-heading">Social links</h2><p className="st-description">Add links to your work and professional profiles.</p>
                                {(['github', 'linkedin', 'portfolio'] as const).map(key => <label className="st-field" htmlFor={`st-${key}`} key={key}>
                                    {{ github: 'GitHub', linkedin: 'LinkedIn', portfolio: 'Portfolio' }[key]}
                                    <input id={`st-${key}`} type="url" name={key} autoComplete="url" spellCheck={false} value={formData[key]} onChange={handleChange}
                                        placeholder={{ github: 'https://github.com/username', linkedin: 'https://linkedin.com/in/username', portfolio: 'https://yourwebsite.com' }[key]} />
                                </label>)}
                            </section>
                            <footer className="st-save-row">
                                <div aria-live="polite">{notice && <p className={`st-notice ${notice.kind}`}>{notice.text}</p>}</div>
                                <button type="submit" className="st-save" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
                            </footer>
                        </form>}
                        {activeTab === 'account' && <section className="st-section st-account" aria-labelledby="st-account-heading">
                            <h2 id="st-account-heading">Account details</h2><p className="st-description">Your sign-in details and account history.</p>
                            <dl className="st-details">
                                <div><dt>Username</dt><dd translate="no">@{user?.username}</dd></div>
                                <div><dt>Email</dt><dd>{user?.email}</dd></div>
                                <div><dt>Member since</dt><dd>{user?.createdAt ? new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(user.createdAt)) : 'Not available'}</dd></div>
                            </dl>
                            <div className="st-delete"><h3>Delete account</h3><p>Deleting your account is permanent. Account deletion is not available here yet.</p><button className="st-delete-button" disabled>Delete account</button></div>
                        </section>}
                        {activeTab === 'preferences' && <section className="st-section" aria-labelledby="st-preferences-heading">
                            <h2 id="st-preferences-heading">Preferences</h2><p className="st-description">There are no preferences to change here yet.</p>
                            <p className="st-empty">Theme and notification controls are not available on this page.</p>
                        </section>}
                    </div>
                </div>
            </div>
        </main>
    );
};

export default Settings;
