import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import '@fontsource-variable/manrope';
import './Hero.css';

const features = [
    ['01', 'Practice a problem.', 'Work through coding problems by topic and difficulty. Run examples, submit your solution and review the result.', 'Start practicing', '/signup'],
    ['02', 'Know what to learn next.', 'Follow a roadmap in frontend, backend or machine learning. Find resources for each topic and keep track of what you have finished.', 'Explore roadmaps', '/roadmaps'],
    ['03', 'Get used to the clock.', 'Choose a company or a coding pattern for a timed mock test. Review your test history to see where you need more practice.', 'Create an account', '/signup'],
    ['04', 'Talk it through.', 'Find a mentor, compare session prices and book an available time. Join your video session directly from your booking.', 'Meet the mentors', '/mentors'],
];

export default function Hero() {
    useEffect(() => () => window.scrollTo(0, 0), []);
    return <div className="gh" id="home">
        <a className="gh-skip" href="#main">Skip to content</a>
        <header className="gh-width gh-header">
            <Link className="gh-brand" to="/" aria-label="Graphora home">graphora<span aria-hidden="true">.</span></Link>
            <nav aria-label="Main navigation"><a href="#features">Explore</a><Link to="/login">Log in <span aria-hidden="true">↗</span></Link></nav>
        </header>
        <main id="main" className="gh-width">
            <section className="gh-intro">
                <p className="gh-label">A place to prepare.</p>
                <h1>Your next interview.<br /><em>One problem at a time.</em></h1>
                <p className="gh-summary">Coding practice, learning roadmaps and conversations with mentors. Make time for the parts of interview prep you need most.</p>
                <div className="gh-actions"><Link className="gh-button" to="/signup">Start practicing <span aria-hidden="true">↗</span></Link><Link className="gh-textlink" to="/roadmaps">Find a learning path</Link></div>
            </section>
            <section className="gh-features" id="features" aria-labelledby="features-title">
                <div className="gh-section-heading"><h2 id="features-title">A little structure helps.</h2><p>Choose where to begin.</p></div>
                {features.map(([number,title,text,action,to]) => <article key={number}>
                    <span className="gh-number" aria-hidden="true">{number}</span>
                    <h3>{title}</h3><div><p>{text}</p><Link className="gh-textlink" to={to}>{action} <span aria-hidden="true">↗</span></Link></div>
                </article>)}
            </section>
            <section className="gh-note"><h2>Have a company in mind?</h2><p>Read interview guides for Google, Microsoft, Amazon and other companies before deciding what to practice.</p><Link className="gh-textlink" to="/companies">Browse company guides <span aria-hidden="true">↗</span></Link></section>
        </main>
        <footer className="gh-width"><Link className="gh-brand" to="/">graphora.</Link><p>Take the next step when you're ready.</p><Link to="/signup">Get started <span aria-hidden="true">↗</span></Link></footer>
    </div>;
}
