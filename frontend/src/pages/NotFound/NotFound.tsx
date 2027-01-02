import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import '@fontsource-variable/manrope';
import './NotFound.css';

export default function NotFound() {
    const { pathname } = useLocation();
    const isSignedIn = Boolean(localStorage.getItem('token'));

    return <main className="not-found-page" id="not-found-main" tabIndex={-1}>
        <div className="not-found-content">
            <span className="not-found-code" aria-hidden="true">404</span>
            <h1>Page not found.</h1>
            <p>There’s nothing at this address. Check the link, or choose where to go next.</p>
            <div className="not-found-actions">
                <Link className="not-found-primary" to={isSignedIn ? '/dashboard' : '/'}>
                    {isSignedIn ? 'Go to dashboard' : 'Go home'} <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
                <Link className="not-found-secondary" to={isSignedIn ? '/problems' : '/login'}>
                    {isSignedIn ? 'Browse problems' : 'Sign in'}
                </Link>
            </div>
            <div className="not-found-address"><span>Requested address</span><code translate="no">{pathname}</code></div>
        </div>
    </main>;
}
