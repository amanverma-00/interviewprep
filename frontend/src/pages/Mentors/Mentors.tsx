import React, { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import { FaSearch, FaStar, FaChevronDown, FaChevronUp, FaBriefcase } from 'react-icons/fa';
import '@fontsource-variable/manrope';
import './Mentors.css';

const API = import.meta.env.VITE_API_URL || '';

interface Mentor {
    _id: string;
    slug: string;
    headline: string;
    bio: string;
    expertise: string[];
    experience: { years: number; currentCompany: string; currentRole: string };
    pricing: { thirtyMin: number; sixtyMin: number; currency: string };
    rating: { average: number; count: number };
    totalSessions: number;
    avatar?: string;
    languages: string[];
    sessionTopics: string[];
    user: { name: string; avatar?: string };
}

interface Pagination {
    page: number;
    limit: number;
    total: number;
    pages: number;
}

const EXPERTISE_OPTIONS = ['DSA', 'System Design', 'Frontend', 'Backend', 'ML/AI', 'DevOps', 'Mobile'];
const SORT_OPTIONS = [
    { value: 'rating', label: 'Top Rated' },
    { value: 'price_asc', label: 'Price: Low-High' },
    { value: 'price_desc', label: 'Price: High-Low' },
    { value: 'sessions', label: 'Most Sessions' },
    { value: 'newest', label: 'Newest' }
];

const Mentors: React.FC = () => {

    const [searchParams, setSearchParams] = useSearchParams();

    const [mentors, setMentors] = useState<Mentor[]>([]);
    const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 12, total: 0, pages: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    // Filters
    const [expertise, setExpertise] = useState(searchParams.get('expertise') || '');
    const [sort, setSort] = useState(searchParams.get('sort') || 'rating');
    const [search, setSearch] = useState('');
    const [showFilters, setShowFilters] = useState(true);

    const fetchMentors = useCallback(async (page = 1) => {
        try {
            setLoading(true);
            setError(false);
            const token = localStorage.getItem('token');
            const params: Record<string, string | number> = {
                page,
                limit: 12,
                sort
            };
            if (expertise) params.expertise = expertise;
            if (search) params.company = search;

            const { data } = await axios.get(`${API}/api/mentors`, {
                headers: { Authorization: `Bearer ${token}` },
                params
            });

            if (data.success) {
                setMentors(data.data.mentors);
                setPagination(data.data.pagination);
            }
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err) ? err.response?.data?.message : 'Failed to load mentors';
            setError(true);
            toast.error(msg || 'Failed to load mentors');
        } finally {
            setLoading(false);
        }
    }, [expertise, sort, search]);

    useEffect(() => {
        fetchMentors(1);
    }, [fetchMentors]);

    useEffect(() => {
        const params: Record<string, string> = {};
        if (expertise) params.expertise = expertise;
        if (sort !== 'rating') params.sort = sort;
        setSearchParams(params, { replace: true });
    }, [expertise, sort, setSearchParams]);

    const renderStars = (rating: number) => {
        return Array.from({ length: 5 }, (_, i) => (
            <FaStar key={i} className={`star ${i < Math.round(rating) ? 'filled' : ''}`} />
        ));
    };

    return (
        <div className="mentors-page">
            {/* Header */}
            <div className="mentors-header">
                <div className="mentors-header-content">
                    <h1>Find a mentor</h1>
                    <p>Choose an engineer to help with your next interview.</p>
                </div>

                <Link className="mentor-apply-link" to="/mentor/apply">Become a mentor <span aria-hidden="true">→</span></Link>

                <div className="mentors-controls">
                    <div className="search-box">
                        <FaSearch className="search-icon" />
                        <input
                            type="text"
                            placeholder="Search by company"
                            aria-label="Search mentors by company"
                            name="mentor-search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>

                    <select
                        aria-label="Sort mentors"
                        name="mentor-sort"
                        className="sort-select minimal-select"
                        value={sort}
                        onChange={(e) => setSort(e.target.value)}
                    >
                        {SORT_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="mentors-layout">
                {/* Sidebar Filters */}
                <aside className="mentors-sidebar">
                    <button type="button" className="filter-header" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
                        <span className="filter-title">Filters</span>
                        {showFilters ? <FaChevronUp className="filter-icon" /> : <FaChevronDown className="filter-icon" />}
                    </button>

                    {showFilters && (
                        <div className="filter-sections">
                            <div className="filter-section">
                                <h2>Expertise</h2>
                                <div className="filter-chips">
                                    {EXPERTISE_OPTIONS.map(exp => (
                                        <button
                                            key={exp}
                                            aria-pressed={expertise === exp}
                                            className={`chip ${expertise === exp ? 'active' : ''}`}
                                            onClick={() => setExpertise(expertise === exp ? '' : exp)}
                                        >
                                            {exp}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {(expertise || search) && (
                                <button className="clear-filters" onClick={() => { setExpertise(''); setSearch(''); }}>
                                    Clear Filters
                                </button>
                            )}
                        </div>
                    )}
                </aside>

                {/* Mentor Grid */}
                <main className="mentors-grid-container" id="mentors-main" tabIndex={-1}>
                    {loading ? (
                        <div className="mentors-loading" role="status" aria-label="Loading mentors">
                            {Array.from({ length: 6 }).map((_, i) => (
                                <div key={i} className="mentor-card skeleton" />
                            ))}
                        </div>
                    ) : error ? (
                        <div className="mentors-empty" role="status"><h2>Could not load mentors</h2><p>Please try again.</p><button onClick={() => fetchMentors(1)}>Try again</button></div>
                    ) : mentors.length === 0 ? (
                        <div className="mentors-empty">
                            <h3>No mentors found</h3>
                            <p>Try adjusting your filters or check back later.</p>
                        </div>
                    ) : (
                        <>
                            <div className="mentors-grid">
                                {mentors.map(mentor => (
                                    <div
                                        key={mentor._id}
                                        className="mentor-card"

                                    >
                                        <div className="mentor-card-top">
                                            <div className="mentor-avatar">
                                                {mentor.user?.avatar || mentor.avatar ? (
                                                    <img src={mentor.user?.avatar || mentor.avatar} alt="" width={56} height={56} loading="lazy" />
                                                ) : (
                                                    <div className="avatar-placeholder">
                                                        {mentor.user?.name?.charAt(0) || 'M'}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="mentor-info">
                                                <h2><Link to={`/mentors/${mentor.slug}`}>{mentor.user?.name}</Link></h2>
                                                <p className="mentor-headline">{mentor.headline}</p>
                                            </div>
                                        </div>

                                        {mentor.experience?.currentCompany && (
                                            <div className="mentor-company">
                                                <FaBriefcase />
                                                <span>{mentor.experience.currentRole} @ {mentor.experience.currentCompany}</span>
                                            </div>
                                        )}

                                        <div className="mentor-tags">
                                            {mentor.expertise.slice(0, 3).map(tag => (
                                                <span key={tag} className="tag">{tag}</span>
                                            ))}
                                        </div>

                                        <div className="mentor-card-bottom">
                                            <div className="mentor-rating">
                                                <div className="stars">{renderStars(mentor.rating.average)}</div>
                                                <span className="rating-text">
                                                    {mentor.rating.average.toFixed(1)} ({mentor.rating.count})
                                                </span>
                                            </div>
                                            <div className="mentor-price">
                                                <span className="price-amount">
                                                    {new Intl.NumberFormat(undefined, { style: 'currency', currency: mentor.pricing.currency || 'INR', maximumFractionDigits: 0 }).format(mentor.pricing.thirtyMin || mentor.pricing.sixtyMin)}
                                                </span>
                                                <span className="price-duration">
                                                    /{mentor.pricing.thirtyMin ? '30' : '60'} min
                                                </span>
                                            </div>
                                        </div>

                                        <Link className="book-btn" to={`/mentors/${mentor.slug}`}>View profile <span aria-hidden="true">&#8599;</span></Link>
                                    </div>
                                ))}
                            </div>

                            {/* Pagination */}
                            {pagination.pages > 1 && (
                                <div className="mentors-pagination">
                                    <button
                                        disabled={pagination.page <= 1}
                                        onClick={() => fetchMentors(pagination.page - 1)}
                                    >
                                        Previous
                                    </button>
                                    <span>{pagination.page} / {pagination.pages}</span>
                                    <button
                                        disabled={pagination.page >= pagination.pages}
                                        onClick={() => fetchMentors(pagination.page + 1)}
                                    >
                                        Next
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </main>
            </div>
        </div>
    );
};

export default Mentors;
