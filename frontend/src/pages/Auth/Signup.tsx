import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import type { RegisterInput } from '@interviewprep/common';
import AuthLayout from './AuthLayout';
import './Auth.css';

const LANGUAGES = ['JavaScript', 'Python', 'Java', 'C++', 'C', 'C#', 'Go', 'Ruby', 'Swift'] as const;
const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;

const Signup = () => {
    useEffect(() => () => toast.remove('signup-validation'), []);
    const navigate = useNavigate();
    const returnTo = new URLSearchParams(useLocation().search).get('returnTo');
    const [step, setStep] = useState(1); // Step 1: Basic info, Step 2: Profile details
    const [formData, setFormData] = useState<RegisterInput>({
        name: '',
        username: '',
        email: '',
        password: '',
        passwordConfirm: '',
        age: undefined,
        college: '',
        level: undefined,
        languages: [],
        github: '',
        linkedin: '',
        portfolio: ''
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        setFormData({
            ...formData,
            [name]: type === 'number' ? (value ? parseInt(value) : undefined) : value
        });
        setError('');
        toast.remove('signup-validation');
    };

    const handleLanguageToggle = (lang: string) => {
        setError('');
        toast.remove('signup-validation');
        const current = formData.languages || [];
        if (current.includes(lang as typeof LANGUAGES[number])) {
            setFormData({
                ...formData,
                languages: current.filter(l => l !== lang) as typeof LANGUAGES[number][]
            });
        } else {
            setFormData({
                ...formData,
                languages: [...current, lang] as typeof LANGUAGES[number][]
            });
        }
    };

    const showValidationError = (message: string) => {
        setError(message);
        toast.custom(
            notification => (
                <div className="signup-notice">
                    <div>
                        <span className="signup-notice-label">Check your details</span>
                        <p>{message}</p>
                    </div>
                    <button type="button" aria-label="Dismiss notification"
                        onClick={() => toast.remove(notification.id)}>
                        <span aria-hidden="true">×</span>
                    </button>
                </div>
            ),
            { id: 'signup-validation', duration: 6000, position: 'bottom-center' }
        );
    };

    const validateStep1 = () => {
        if (!formData.name || formData.name.length < 2) {
            showValidationError('Please enter your full name.');
            return false;
        }
        if (!formData.username || formData.username.length < 3) {
            showValidationError('Please choose a username with at least 3 characters.');
            return false;
        }
        if (!formData.email) {
            showValidationError('Please enter your email address.');
            return false;
        }
        if (!formData.password || formData.password.length < 8) {
            showValidationError('Your password must be at least 8 characters.');
            return false;
        }
        if (formData.password !== formData.passwordConfirm) {
            showValidationError("Your passwords don't match.");
            return false;
        }
        return true;
    };

    const validateStep2 = () => {
        if (!formData.age) {
            showValidationError('Please enter your age.');
            return false;
        }
        if (!formData.college?.trim()) {
            showValidationError('Please enter your college or university.');
            return false;
        }
        if (!formData.level) {
            showValidationError('Please choose your experience level.');
            return false;
        }
        if (!formData.languages?.length) {
            showValidationError('Please choose at least one programming language.');
            return false;
        }
        const urls = [formData.github, formData.linkedin, formData.portfolio];
        if (urls.some(url => !url?.trim())) {
            showValidationError('Please fill in all three profile links.');
            return false;
        }
        if (urls.some(url => {
            try {
                return !url || !/^https?:$/.test(new URL(url).protocol);
            } catch {
                return true;
            }
        })) {
            showValidationError('Please enter valid HTTPS or HTTP profile links.');
            return false;
        }
        return true;
    };

    const handleNext = () => {
        if (validateStep1()) {
            setStep(2);
            setError('');
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validateStep2()) return;
        setLoading(true);
        setError('');

        // Clean up empty optional fields
        const payload = {
            ...formData,
            age: formData.age,
            college: formData.college?.trim(),
            github: formData.github?.trim(),
            linkedin: formData.linkedin?.trim(),
            portfolio: formData.portfolio?.trim(),
            languages: formData.languages
        };

        try {
            const response = await axios.post('/api/auth/register', payload);

            if (response.data.success) {
                toast.success('Account created! Please verify your email.');
                // Navigate to OTP verification with email
                navigate('/verify-otp', { state: { email: formData.email, returnTo } });
            }
        } catch (err: unknown) {
            console.error('Signup error:', err);
            const axiosError = err as { response?: { data?: { message?: string } } };
            const msg = axiosError.response?.data?.message || 'Something went wrong';
            setError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthLayout
            editorial
            title={step === 1 ? "Create account" : "Complete your profile"}
            subtitle={step === 1 ? "Start with your account details." : "Finish your profile details before creating your account."}
        >
            <form className="auth-form" noValidate onSubmit={e => { if (step === 1) { e.preventDefault(); handleNext(); } else { void handleSubmit(e); } }}>
                {step === 1 && (
                    <>
                        <div className="form-group">
                            <label htmlFor="name" className="form-label">Full Name *</label>
                            <input
                                id="name" type="text"
                                name="name" autoComplete="name"
                                className="form-input"
                                placeholder="Your name"
                                value={formData.name}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="username" className="form-label">Username *</label>
                            <input
                                id="username" type="text"
                                name="username" autoComplete="username"
                                className="form-input"
                                placeholder="Choose a username"
                                value={formData.username}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="email" className="form-label">Email *</label>
                            <input
                                id="email" type="email"
                                name="email" autoComplete="email"
                                className="form-input"
                                placeholder="you@example.com"
                                value={formData.email}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="password" className="form-label">Password *</label>
                            <input
                                id="password" type="password"
                                name="password" autoComplete="new-password"
                                className="form-input"
                                placeholder="Min 8 chars, 1 uppercase, 1 number, 1 special"
                                value={formData.password}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="passwordConfirm" className="form-label">Confirm Password *</label>
                            <input
                                id="passwordConfirm" type="password"
                                name="passwordConfirm" autoComplete="new-password"
                                className="form-input"
                                placeholder="Confirm password"
                                value={formData.passwordConfirm}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        {error && <div className="error-message" role="alert" aria-live="polite">{error}</div>}

                        <button type="submit" className="auth-btn">
                            Continue <span>→</span>
                        </button>
                    </>
                )}

                {step === 2 && (
                    <>
                        <div className="form-row">
                            <div className="form-group">
                                <label htmlFor="age" className="form-label">Age *</label>
                                <input
                                    id="age" type="number"
                                    name="age"
                                    className="form-input"
                                    placeholder="21"
                                    min="13"
                                    max="100"
                                    required
                                    value={formData.age || ''}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="form-group">
                                <label htmlFor="level" className="form-label">Level *</label>
                                <select
                                    id="level" name="level"
                                    className="form-input minimal-select"
                                    value={formData.level || ''}
                                    required
                                    onChange={handleChange}
                                >
                                    <option value="" disabled>Choose your level</option>
                                    {LEVELS.map(level => (
                                        <option key={level} value={level}>
                                            {level.charAt(0).toUpperCase() + level.slice(1)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="form-group">
                            <label htmlFor="college" className="form-label">College / University *</label>
                            <input
                                id="college" type="text"
                                name="college"
                                className="form-input"
                                placeholder="MIT, Stanford, etc."
                                value={formData.college || ''}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label">Programming Languages *</label>
                            <div className="language-grid" role="group" aria-label="Programming Languages" aria-required="true">
                                {LANGUAGES.map(lang => (
                                    <button
                                        key={lang}
                                        aria-pressed={formData.languages?.includes(lang) || false}
                                        type="button"
                                        className={`language-chip ${formData.languages?.includes(lang) ? 'selected' : ''}`}
                                        onClick={() => handleLanguageToggle(lang)}
                                    >
                                        {lang}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="form-group">
                            <label htmlFor="github" className="form-label">GitHub URL *</label>
                            <input
                                id="github" type="url"
                                name="github"
                                className="form-input"
                                placeholder="https://github.com/username"
                                value={formData.github || ''}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="linkedin" className="form-label">LinkedIn URL *</label>
                            <input
                                id="linkedin" type="url"
                                name="linkedin"
                                className="form-input"
                                placeholder="https://linkedin.com/in/username"
                                value={formData.linkedin || ''}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="portfolio" className="form-label">Portfolio URL *</label>
                            <input
                                id="portfolio" type="url"
                                name="portfolio"
                                className="form-input"
                                placeholder="https://yourportfolio.com"
                                value={formData.portfolio || ''}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        {error && <div className="error-message" role="alert" aria-live="polite">{error}</div>}

                        <div className="button-row">
                            <button type="button" className="auth-btn secondary" onClick={() => setStep(1)}>
                                ← Back
                            </button>
                            <button type="submit" className="auth-btn" disabled={loading}>
                                {loading ? 'Creating...' : 'Create Account'}
                            </button>
                        </div>
                    </>
                )}

                <div className="auth-footer">
                    Already have an account?
                    <Link to={returnTo ? `/login?returnTo=${encodeURIComponent(returnTo)}` : '/login'} className="auth-link">Sign in</Link>
                </div>
                <div className="auth-footer">
                    Want to mentor?
                    <Link to="/mentor/apply" className="auth-link">Apply after creating your account</Link>
                </div>
            </form>
        </AuthLayout>
    );
};

export default Signup;
