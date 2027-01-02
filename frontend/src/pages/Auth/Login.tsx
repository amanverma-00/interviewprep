import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import type { LoginInput } from '@interviewprep/common';
import AuthLayout from './AuthLayout';
import './Auth.css';

const Login = () => {
    const navigate = useNavigate();
    const returnTo = new URLSearchParams(useLocation().search).get('returnTo');
    const [formData, setFormData] = useState<LoginInput>({
        emailOrUsername: '',
        password: ''
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
        setError('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const response = await axios.post('/api/auth/login', formData);

            if (response.data.success) {
                toast.success('Welcome back!');
                // Store token if returned
                if (response.data.token) {
                    localStorage.setItem('token', response.data.token);
                }
                // Store user name for Navbar
                if (response.data.data?.user?.name) {
                    localStorage.setItem('userName', response.data.data.user.name);
                }
                // Dispatch event to update Navbar
                window.dispatchEvent(new Event('authChange'));
                // Navigate to dashboard
                navigate(returnTo && (/^\/bookings\/(?:BK-[a-z0-9]+|[a-f0-9]{24})(?:\/video)?$/i.test(returnTo)
                    || returnTo === '/mentor/apply' || returnTo === '/mentor/dashboard')
                    ? returnTo : '/dashboard', { replace: true });
            }
        } catch (err: unknown) {
            console.error('Login error:', err);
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
            title="Welcome back"
            subtitle="Pick up where you left off."
        >
            <form className="auth-form" onSubmit={handleSubmit}>
                <div className="form-group">
                    <label htmlFor="emailOrUsername" className="form-label">Email or Username</label>
                    <input
                        id="emailOrUsername" type="text"
                        name="emailOrUsername" autoComplete="username"
                        className="form-input"
                        placeholder="you@example.com"
                        value={formData.emailOrUsername}
                        onChange={handleChange}
                        required
                    />
                </div>

                <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label htmlFor="password" className="form-label" style={{ marginBottom: 0 }}>Password</label>
                        <Link to="/forgot-password" className="auth-forgot">Forgot password?</Link>
                    </div>
                    <input
                        type="password"
                        id="password" name="password" autoComplete="current-password"
                        className="form-input"
                        placeholder="••••••••"
                        value={formData.password}
                        onChange={handleChange}
                        required
                    />
                </div>

                {error && <div className="error-message" role="alert">{error}</div>}

                <button type="submit" className="auth-btn" disabled={loading}>
                    {loading ? 'Signing in...' : 'Sign In'}
                    {!loading && <span>→</span>}
                </button>

                <div className="auth-footer">
                    Don't have an account?
                    <Link to={returnTo ? `/signup?returnTo=${encodeURIComponent(returnTo)}` : '/signup'} className="auth-link">Sign up</Link>
                </div>
            </form>
        </AuthLayout>
    );
};

export default Login;
