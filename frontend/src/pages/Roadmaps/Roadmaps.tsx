import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Search, X,
    Palette,
    Server,
    LaptopMinimalCheck,
    Workflow,
    BarChart3,
    BrainCircuit,
    Brain,
    DatabaseZap,
    Smartphone,
    ShieldHalf
} from 'lucide-react';
import { SiHiveBlockchain, SiPostgresql, SiTypescript } from 'react-icons/si';
import { LiaPenAltSolid, LiaNodeJs } from 'react-icons/lia';
import { PiBrainDuotone } from 'react-icons/pi';
import { HiOutlineCpuChip, HiOutlineComputerDesktop } from 'react-icons/hi2';
import { FaApple, FaVuejs, FaAngular, FaJs, FaDocker, FaGithub } from 'react-icons/fa';
import { FaPython } from 'react-icons/fa6';
import { IoLogoReact } from 'react-icons/io5';
import { DiMysql } from 'react-icons/di';
import { AiOutlineKubernetes } from 'react-icons/ai';
import '@fontsource-variable/manrope';
import './Roadmaps.css';

interface RoadmapItem {
    name: string;
    slug: string;
    icon: React.ReactNode;
}

const ROLE_BASED_ROADMAPS: RoadmapItem[] = [
    { name: 'Frontend', slug: 'frontend', icon: <Palette /> },
    { name: 'Backend', slug: 'backend', icon: <Server /> },
    { name: 'Full Stack', slug: 'full-stack', icon: <LaptopMinimalCheck /> },
    { name: 'DevOps', slug: 'devops', icon: <Workflow /> },
    { name: 'Data Analyst', slug: 'data-analyst', icon: <BarChart3 /> },
    { name: 'AI Engineer', slug: 'ai-engineer', icon: <HiOutlineCpuChip /> },
    { name: 'AI and Data Scientist', slug: 'ai-data-scientist', icon: <Brain /> },
    { name: 'Data Engineer', slug: 'data-engineer', icon: <DatabaseZap /> },
    { name: 'Android', slug: 'android', icon: <Smartphone /> },
    { name: 'Machine Learning', slug: 'machine-learning', icon: <BrainCircuit /> },
    { name: 'PostgreSQL', slug: 'postgresql', icon: <SiPostgresql /> },
    { name: 'iOS', slug: 'ios', icon: <FaApple /> },
    { name: 'Blockchain', slug: 'blockchain', icon: <SiHiveBlockchain /> },
    { name: 'Cyber Security', slug: 'cyber-security', icon: <ShieldHalf /> },
    { name: 'UX Design', slug: 'ux-design', icon: <LiaPenAltSolid /> },
    { name: 'Game Developer', slug: 'game-developer', icon: <LaptopMinimalCheck /> },
    { name: 'MLOps', slug: 'mlops', icon: <PiBrainDuotone /> },
];

const SKILL_BASED_ROADMAPS: RoadmapItem[] = [
    { name: 'SQL', slug: 'sql', icon: <DiMysql /> },
    { name: 'Computer Science', slug: 'computer-science', icon: <HiOutlineComputerDesktop /> },
    { name: 'React', slug: 'react', icon: <IoLogoReact /> },
    { name: 'Vue', slug: 'vue', icon: <FaVuejs /> },
    { name: 'Angular', slug: 'angular', icon: <FaAngular /> },
    { name: 'JavaScript', slug: 'javascript', icon: <FaJs /> },
    { name: 'TypeScript', slug: 'typescript', icon: <SiTypescript /> },
    { name: 'Python', slug: 'python', icon: <FaPython /> },
    { name: 'Node.js', slug: 'nodejs', icon: <LiaNodeJs /> },
    { name: 'Docker', slug: 'docker', icon: <FaDocker /> },
    { name: 'Kubernetes', slug: 'kubernetes', icon: <AiOutlineKubernetes /> },
    { name: 'Git & GitHub', slug: 'git-github', icon: <FaGithub /> },
];

const Roadmaps = () => {
    const [searchQuery, setSearchQuery] = useState('');

    const filterItems = (items: RoadmapItem[]) =>
        items.filter(item =>
            item.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
        );

    const filteredRole = filterItems(ROLE_BASED_ROADMAPS);
    const filteredSkill = filterItems(SKILL_BASED_ROADMAPS);
    const totalResults = filteredRole.length + filteredSkill.length;

    return (
        <div className="roadmaps-page">


            <main className="roadmaps-main" id="roadmaps-main" tabIndex={-1}>
                <div className="container">
                    {/* Header */}
                    <header className="roadmaps-header">
                        <h1 className="roadmaps-title">
                            Learning roadmaps
                        </h1>
                        <p className="roadmaps-subtitle">
                            Choose a role to work toward or a skill to study next.
                        </p>
                    </header>

                    {/* Search */}
                    <div className="roadmaps-search-wrapper">
                        <Search className="roadmaps-search-icon" size={18} aria-hidden="true" />
                        <input
                            type="text"
                            className="roadmaps-search-input"
                            placeholder="Search by role or skill"
                            aria-label="Search roadmaps"
                            name="roadmap-search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        {searchQuery && (
                            <button type="button" aria-label="Clear search" className="roadmaps-search-clear" onClick={() => setSearchQuery('')}><X size={16} aria-hidden="true" /></button>
                        )}
                    </div>

                    {searchQuery && (
                        <div className="roadmaps-results-count" role="status">
                            Found <strong>{totalResults}</strong> roadmap{totalResults !== 1 ? 's' : ''}
                        </div>
                    )}

                    {/* Role Based Roadmaps */}
                    {filteredRole.length > 0 && (
                        <section className="roadmap-section">
                            <div className="section-label-wrapper">
                                <h2 className="section-label">Explore a role</h2><p>Follow a path across the skills a role needs.</p>
                            </div>

                            <div className="roadmap-cards-grid">
                                {filteredRole.map((item) => (
                                    <Link
                                        key={item.slug}
                                        to={`/roadmaps/${item.slug}`}
                                        className="roadmap-card"
                                    >
                                        <div className="roadmap-card-content">
                                            <span className="roadmap-card-icon" aria-hidden="true">{item.icon}</span>
                                            <span className="roadmap-card-name">{item.name}</span>
                                        </div>
                                        <span className="roadmap-card-arrow" aria-hidden="true">
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M7 17L17 7" />
                                                <path d="M7 7h10v10" />
                                            </svg>
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Skill Based Roadmaps */}
                    {filteredSkill.length > 0 && (
                        <section className="roadmap-section">
                            <div className="section-label-wrapper">
                                <h2 className="section-label">Build a skill</h2><p>Focus on a language, framework or tool.</p>
                            </div>

                            <div className="roadmap-cards-grid">
                                {filteredSkill.map((item) => (
                                    <Link
                                        key={item.slug}
                                        to={`/roadmaps/${item.slug}`}
                                        className="roadmap-card"
                                    >
                                        <div className="roadmap-card-content">
                                            <span className="roadmap-card-icon" aria-hidden="true">{item.icon}</span>
                                            <span className="roadmap-card-name">{item.name}</span>
                                        </div>
                                        <span className="roadmap-card-arrow" aria-hidden="true">
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M7 17L17 7" />
                                                <path d="M7 7h10v10" />
                                            </svg>
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Empty state */}
                    {totalResults === 0 && (
                        <div className="roadmaps-empty">

                            <h3>No roadmaps found</h3>
                            <p>Try a different search term</p>
                            <button
                                className="reset-search-btn"
                                onClick={() => setSearchQuery('')}
                            >
                                Clear search
                            </button>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
};

export default Roadmaps;
