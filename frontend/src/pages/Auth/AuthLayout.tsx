import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import '@fontsource-variable/manrope';
import './Auth.css';

interface AuthLayoutProps {
    children: ReactNode;
    title: string;
    subtitle: string;
    editorial?: boolean;
}

const AuthLayout = ({ children, title, subtitle, editorial = false }: AuthLayoutProps) => {
    if (editorial) return (
        <div className="auth-page auth-editorial">
            <header className="auth-top"><Link to="/" className="auth-wordmark">graphora.</Link><Link to="/">Back to home ↗</Link></header>
            <main className="auth-shell">
                <aside className="auth-intro"><p>A place to prepare.</p><h2>Your next interview.<br /><em>One problem<br />at a time.</em></h2><p>Coding practice, learning roadmaps and conversations with mentors.</p></aside>
                <div className="auth-card">
                    <div className="auth-header"><h1 className="auth-title">{title}</h1><p className="auth-subtitle">{subtitle}</p></div>
                    {children}
                </div>
            </main>
        </div>
    );
    return (
        <div className="auth-page">
            <div className="auth-grid-bg" />

            <div className="auth-card">
                <div className="auth-header">
                    <div className="auth-logo">
                        <span className="logo-symbol">/</span>
                        Graphora
                    </div>
                    <h1 className="auth-title">{title}</h1>
                    <p className="auth-subtitle">{subtitle}</p>
                </div>

                {children}
            </div>
        </div>
    );
};

export default AuthLayout;
