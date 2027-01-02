import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import Editor from '@monaco-editor/react';
import { LuCircleArrowOutUpRight } from 'react-icons/lu';
import { AiFillFileText } from 'react-icons/ai';
import { MdCloudUpload } from 'react-icons/md';
import { FaChevronDown } from 'react-icons/fa';
import { FaRegLightbulb } from 'react-icons/fa6';
import '@fontsource-variable/manrope';
import './MockSession.css';

// Types
interface TestCase {
    input: string;
    output: string;
    explanation?: string;
}

interface Problem {
    problemId: string;
    title: string;
    difficulty: 'easy' | 'medium' | 'hard';
    slug?: string;
    order: number;
    solved: boolean;
    description?: string;
    constraints?: string;
    starterCode?: Array<{ language: string; code: string }>;
    visibleTestCases?: TestCase[];
    companyTags?: string[];
    topics?: string[];
    pattern?: string[];
    hints?: string[];
}

interface MockSessionData {
    sessionId: string;
    type: string;
    config: {
        company?: string;
        difficulty?: string;
        pattern?: string;
        problemCount: number;
    };
    status: 'pending' | 'in_progress' | 'completed' | 'abandoned';
    problems: Problem[];
    startedAt?: string;
    expiresAt?: string;
    remainingTime?: number;
    score?: {
        solved: number;
        total: number;
    };
}

interface TestResult {
    passed: boolean;
    input: string;
    expected: string;
    actual: string;
    isHidden?: boolean;
    runtime?: number;
    memory?: number;
}

// Language mapping for Monaco
const LANGUAGE_MAP: Record<string, string> = {
    'javascript': 'javascript',
    'python': 'python',
    'java': 'java',
    'cpp': 'cpp',
    'c++': 'cpp',
};

const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

function SessionConfirmation({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);
    return <dialog ref={ref} className="ms-session-confirmation" aria-labelledby="session-confirmation-title"
        onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
        <h2 id="session-confirmation-title">{title}</h2>
        {children}
    </dialog>;
}

const MockSession: React.FC = () => {
    const { sessionId } = useParams<{ sessionId: string }>();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    // Session state
    const [session, setSession] = useState<MockSessionData | null>(null);
    const [loading, setLoading] = useState(true);
    const [currentProblemIndex, setCurrentProblemIndex] = useState(0);
    const [timeRemaining, setTimeRemaining] = useState(0);

    // Editor state
    const [code, setCode] = useState('');
    const [language, setLanguage] = useState('javascript');

    // Execution state
    const [isRunning, setIsRunning] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [testResults, setTestResults] = useState<TestResult[] | null>(null);
    const [activeTestCase, setActiveTestCase] = useState(0);
    const [, setConsoleOutput] = useState('');
    const [executionStatus, setExecutionStatus] = useState<'idle' | 'accepted' | 'wrong' | 'error'>('idle');

    // UI state
    const [showTopics, setShowTopics] = useState(false);
    const [expandedHints, setExpandedHints] = useState<number[]>([]);
    const [panelWidth, setPanelWidth] = useState(50); // percentage
    const [bottomPanelHeight, setBottomPanelHeight] = useState(200); // pixels
    const [bottomPanelTab, setBottomPanelTab] = useState<'testcase' | 'result'>('testcase');
    const [showConfirmEnd, setShowConfirmEnd] = useState(false);
    const [showConfirmAbandon, setShowConfirmAbandon] = useState(false);

    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const resizing = useRef(false);
    const bottomResizing = useRef(false);

    // Auth helper
    const getAuthHeaders = useCallback(() => ({
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
    }), []);

    const getSessionId = useCallback(() => {
        return session?.sessionId || (session as unknown as { _id: string })?._id;
    }, [session]);

    // Current problem
    const currentProblem = session?.problems?.[currentProblemIndex];

    // Generate mock session
    const generateMock = useCallback(async () => {
        setLoading(true);
        try {
            const type = searchParams.get('type') || 'difficulty';
            const company = searchParams.get('company');
            const difficulty = searchParams.get('difficulty') || 'medium';
            const pattern = searchParams.get('pattern');
            const count = parseInt(searchParams.get('count') || '3');

            // Build request body based on type
            const requestBody: {
                type: string;
                problemCount: number;
                company?: string;
                difficulty?: string;
                pattern?: string;
            } = {
                type,
                problemCount: count,
            };

            // Add the required field based on type
            if (type === 'company' && company) {
                requestBody.company = company;
            } else if (type === 'difficulty') {
                requestBody.difficulty = difficulty;
            } else if (type === 'pattern' && pattern) {
                requestBody.pattern = pattern;
            } else if (type === 'company' && !company) {
                // Default to difficulty if company type but no company specified
                requestBody.type = 'difficulty';
                requestBody.difficulty = difficulty;
            } else if (type === 'pattern' && !pattern) {
                // Default to difficulty if pattern type but no pattern specified
                requestBody.type = 'difficulty';
                requestBody.difficulty = difficulty;
            }

            const response = await axios.post('/api/mocks/generate', requestBody, getAuthHeaders());

            if (response.data.success) {
                const sessionData = response.data.data;
                setSession({
                    ...sessionData,
                    sessionId: sessionData.sessionId || sessionData._id
                });
                navigate(`/mock-test/session/${sessionData.sessionId || sessionData._id}`, { replace: true });
            }
        } catch (error: unknown) {
            const axiosError = error as { response?: { data?: { message?: string } } };
            toast.error(axiosError.response?.data?.message || 'Failed to generate mock');
            navigate('/mock-test');
        } finally {
            setLoading(false);
        }
    }, [searchParams, navigate, getAuthHeaders]);

    // Fetch session data
    const fetchSession = useCallback(async (id: string) => {
        if (!id || id === 'undefined') {
            navigate('/mock-test');
            return;
        }

        try {
            const response = await axios.get(`/api/mocks/${id}`, getAuthHeaders());
            if (response.data.success) {
                const data = response.data.data;
                const normalizedSession = {
                    ...data,
                    sessionId: data.sessionId || data._id,
                    problems: data.problems?.map((p: Record<string, unknown>) => ({
                        problemId: (p.problem as Record<string, unknown>)?._id || p.problemId,
                        title: (p.problem as Record<string, unknown>)?.title || p.title,
                        difficulty: (p.problem as Record<string, unknown>)?.difficulty || p.difficulty,
                        description: (p.problem as Record<string, unknown>)?.description || p.description,
                        constraints: (p.problem as Record<string, unknown>)?.constraints || p.constraints,
                        starterCode: (p.problem as Record<string, unknown>)?.starterCode || p.starterCode,
                        visibleTestCases: (p.problem as Record<string, unknown>)?.visibleTestCases || p.visibleTestCases,
                        companyTags: (p.problem as Record<string, unknown>)?.companyTags || p.companyTags,
                        topics: (p.problem as Record<string, unknown>)?.topics || p.topics,
                        pattern: (p.problem as Record<string, unknown>)?.pattern || p.pattern,
                        hints: (p.problem as Record<string, unknown>)?.hints || p.hints,
                        order: p.order,
                        solved: p.solved,
                    })) || []
                };

                setSession(normalizedSession);
                if (normalizedSession.remainingTime) {
                    setTimeRemaining(normalizedSession.remainingTime);
                }
            }
        } catch {
            toast.error('Failed to load session');
            navigate('/mock-test');
        } finally {
            setLoading(false);
        }
    }, [navigate, getAuthHeaders]);

    // Start session
    const startSession = async () => {
        if (!session) return;
        const id = getSessionId();
        if (!id) return;

        try {
            const response = await axios.post(`/api/mocks/${id}/start`, {}, getAuthHeaders());
            if (response.data.success) {
                toast.success('Session started');
                setSession(prev => prev ? { ...prev, ...response.data.data, status: 'in_progress' } : null);

                if (response.data.data.endsAt) {
                    const remaining = Math.floor((new Date(response.data.data.endsAt).getTime() - Date.now()) / 1000);
                    setTimeRemaining(remaining);
                }
            }
        } catch (error: unknown) {
            const axiosError = error as { response?: { data?: { message?: string } } };
            toast.error(axiosError.response?.data?.message || 'Failed to start session');
        }
    };

    // Switch problem
    const switchProblem = (index: number) => {
        if (!session?.problems || index < 0 || index >= session.problems.length) return;
        setCurrentProblemIndex(index);
        setTestResults(null);
        setExecutionStatus('idle');
        setActiveTestCase(0);
        setExpandedHints([]); // Reset expanded hints when switching problems
        setShowTopics(false); // Reset topics when switching problems
    };

    // Toggle individual hint
    const toggleHint = (hintIndex: number) => {
        setExpandedHints(prev =>
            prev.includes(hintIndex)
                ? prev.filter(i => i !== hintIndex)
                : [...prev, hintIndex]
        );
    };

    // Run code
    const runTests = async () => {
        if (!session || !currentProblem) return;
        setIsRunning(true);
        setTestResults(null);
        setBottomPanelTab('result');
        setExecutionStatus('idle');

        try {
            const response = await axios.post(
                `/api/submit/run/${currentProblem.problemId}`,
                { code, language },
                getAuthHeaders()
            );

            if (response.data.success) {
                const { data } = response.data;
                setConsoleOutput(data.output || data.errorMessage || '');

                const result: TestResult = {
                    passed: data.status === 'Accepted',
                    input: data.input || '',
                    expected: currentProblem.visibleTestCases?.[0]?.output || '',
                    actual: data.output || '',
                    runtime: data.runtime,
                    memory: data.memory
                };
                setTestResults([result]);
                setExecutionStatus(data.status === 'Accepted' ? 'accepted' : 'wrong');
            } else {
                toast.error(response.data.message || 'Run failed');
                setExecutionStatus('error');
            }
        } catch (error: unknown) {
            const axiosError = error as { response?: { data?: { message?: string } } };
            toast.error(axiosError.response?.data?.message || 'Run failed');
            setExecutionStatus('error');
        } finally {
            setIsRunning(false);
        }
    };

    // Submit code
    const submitCode = async () => {
        if (!session || !currentProblem) return;
        setIsSubmitting(true);
        setTestResults(null);
        setBottomPanelTab('result');
        setExecutionStatus('idle');

        try {
            const sessionId = getSessionId();
            const response = await axios.post(
                `/api/submit/submit/${currentProblem.problemId}`,
                { code, language, mockSessionId: sessionId },
                getAuthHeaders()
            );

            if (response.data.success) {
                const { data } = response.data;

                const results: TestResult[] = data.testCasesResults?.map((tc: {
                    status: string;
                    input?: string;
                    expectedOutput?: string;
                    actualOutput?: string;
                    runtime?: number;
                    memory?: number;
                }) => ({
                    passed: tc.status === 'passed',
                    input: tc.input || 'Hidden',
                    expected: tc.expectedOutput || 'Hidden',
                    actual: tc.actualOutput || (tc.status === 'passed' ? tc.expectedOutput : 'Wrong answer'),
                    isHidden: !tc.input,
                    runtime: tc.runtime,
                    memory: tc.memory
                })) || [];

                // Add hidden test case indicators
                const visibleCount = results.length;
                for (let i = visibleCount; i < (data.testCasesTotal || 0); i++) {
                    results.push({
                        passed: i < data.testCasesPassed,
                        input: 'Hidden',
                        expected: 'Hidden',
                        actual: 'Hidden',
                        isHidden: true
                    });
                }

                setTestResults(results);
                setExecutionStatus(data.status === 'Accepted' ? 'accepted' : 'wrong');

                if (data.status === 'Accepted') {
                    toast.success('Accepted. All test cases passed.');
                    setSession(prev => {
                        if (!prev) return null;
                        const updated = [...prev.problems];
                        updated[currentProblemIndex] = { ...updated[currentProblemIndex], solved: true };
                        return { ...prev, problems: updated };
                    });
                } else {
                    toast.error(`${data.testCasesPassed}/${data.testCasesTotal} test cases passed`);
                }
            }
        } catch (error: unknown) {
            const axiosError = error as { response?: { data?: { message?: string } } };
            toast.error(axiosError.response?.data?.message || 'Submission failed');
            setExecutionStatus('error');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Complete session
    const completeSession = useCallback(async () => {
        if (!session) return;
        const id = getSessionId();
        if (!id) return;

        try {
            const response = await axios.post(`/api/mocks/${id}/complete`, {}, getAuthHeaders());
            if (response.data.success) {
                toast.success('Session completed');
                setSession(prev => prev ? { ...prev, status: 'completed', score: response.data.data.score } : null);
                setShowConfirmEnd(false);
            }
        } catch (error: unknown) {
            const axiosError = error as { response?: { data?: { message?: string } } };
            toast.error(axiosError.response?.data?.message || 'Failed to complete');
        }
    }, [session, getSessionId, getAuthHeaders]);

    // Abandon session
    const abandonSession = async () => {
        if (!session) return;
        const id = getSessionId();
        if (!id) return;

        try {
            await axios.post(`/api/mocks/${id}/abandon`, {}, getAuthHeaders());
            toast.success('Session abandoned');
            navigate('/mock-test');
        } catch {
            toast.error('Failed to abandon session');
        }
    };

    // Handle panel resize
    const handleMouseDown = () => {
        resizing.current = true;
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    };

    const handleMouseMove = (e: MouseEvent) => {
        if (!resizing.current) return;
        const container = document.querySelector('.ms-leetcode-layout');
        if (!container) return;
        const rect = container.getBoundingClientRect();
        const newWidth = ((e.clientX - rect.left) / rect.width) * 100;
        setPanelWidth(Math.min(70, Math.max(30, newWidth)));
    };

    const handleMouseUp = () => {
        resizing.current = false;
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
    };

    // Handle bottom panel resize (vertical)
    const handleBottomMouseDown = () => {
        bottomResizing.current = true;
        document.addEventListener('mousemove', handleBottomMouseMove);
        document.addEventListener('mouseup', handleBottomMouseUp);
    };

    const handleBottomMouseMove = (e: MouseEvent) => {
        if (!bottomResizing.current) return;
        const editorPanel = document.querySelector('.ms-editor-panel');
        if (!editorPanel) return;
        const rect = editorPanel.getBoundingClientRect();
        const newHeight = rect.bottom - e.clientY;
        setBottomPanelHeight(Math.min(400, Math.max(100, newHeight)));
    };

    const handleBottomMouseUp = () => {
        bottomResizing.current = false;
        document.removeEventListener('mousemove', handleBottomMouseMove);
        document.removeEventListener('mouseup', handleBottomMouseUp);
    };

    // Load starter code when language/problem changes
    useEffect(() => {
        if (!currentProblem?.starterCode) return;

        const starter = currentProblem.starterCode.find(
            s => s.language.toLowerCase() === language.toLowerCase()
        );

        if (starter) {
            setCode(starter.code);
        } else if (currentProblem.starterCode.length > 0) {
            setCode(currentProblem.starterCode[0].code);
        }
    }, [language, currentProblem]);

    // Timer effect
    useEffect(() => {
        if (session?.status === 'in_progress' && timeRemaining > 0) {
            timerRef.current = setInterval(() => {
                setTimeRemaining(prev => {
                    if (prev <= 1) {
                        completeSession();
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        }
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [session?.status, timeRemaining, completeSession]);

    // Initial load
    const lastSessionIdRef = useRef<string | null>(null);
    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token) {
            toast.error('Please login');
            navigate('/login');
            return;
        }

        const isNew = !sessionId || sessionId === 'new';
        const currentId = isNew ? 'new' : sessionId;

        if (lastSessionIdRef.current === currentId) return;
        lastSessionIdRef.current = currentId;

        if (isNew) {
            generateMock();
        } else {
            fetchSession(sessionId);
        }
    }, [sessionId, fetchSession, generateMock, navigate]);

    // Loading state
    if (loading) {
        return (
            <div className="mock-session-page">
                <div className="ms-session-loading" role="status">
                    <div className="ms-loading-spinner" />
                    <p>Loading session…</p>
                </div>
            </div>
        );
    }

    // Not found
    if (!session) {
        return (
            <div className="mock-session-page">
                <div className="ms-session-error">
                    <p>Session not found</p>
                    <button onClick={() => navigate('/mock-test')}>Back to Mock Test</button>
                </div>
            </div>
        );
    }

    // Preparation and results share the same quiet session overview.
    if (session.status === 'pending' || session.status === 'completed') {
        const completed = session.status === 'completed';
        return (
            <main className="mock-session-page ms-session-overview">
                <div className="ms-session-overview-inner">
                    <Link className="ms-session-return" to="/mock-test">Back to mock tests</Link>
                    <header className="ms-overview-heading">
                        <h1>{completed ? 'Session complete' : 'Your next practice session'}</h1>
                        <p>{completed ? 'Review your results and choose what to practice next.' : 'Solve the problems within the time limit. The timer begins when you start.'}</p>
                    </header>
                    <dl className="ms-session-facts">
                        <div><dt>{completed ? 'Solved' : 'Problems'}</dt><dd>{completed ? `${session.score?.solved || 0} / ${session.score?.total || session.problems.length}` : session.problems.length}</dd></div>
                        <div><dt>{completed ? 'Status' : 'Time limit'}</dt><dd>{completed ? 'Completed' : `${session.config.problemCount * 20} minutes`}</dd></div>
                        <div><dt>Practice focus</dt><dd>{session.config.company || session.config.pattern || session.config.difficulty || session.type}</dd></div>
                    </dl>
                    {completed && <div className="ms-session-recap">
                        {session.problems.map((problem, index) => <div key={problem.problemId}>
                            <span>{index + 1}. {problem.title}</span><span className={problem.solved ? 'recap-solved' : ''}>{problem.solved ? 'Solved' : 'Unsolved'}</span>
                        </div>)}
                    </div>}
                    <div className="ms-overview-actions">
                        {completed ? <Link className="ms-btn-start" to="/mock-test">Choose another test</Link> : <button className="ms-btn-start" onClick={startSession}>Start session</button>}
                        <Link className="ms-session-return" to={completed ? '/mock-test/history' : '/mock-test'}>{completed ? 'View history' : 'Change test'}</Link>
                    </div>
                </div>
            </main>
        );
    }

    // In Progress - LeetCode style layout
    return (
        <main className="mock-session-page in-progress">
            <a className="ms-session-skip" href="#session-question">Skip to question</a>
            {/* Header */}
            <header className="ms-session-header">
                <div className="ms-header-left">
                    <button className="ms-btn-back" onClick={() => setShowConfirmAbandon(true)}>
                        Leave session
                    </button>
                    <h1 className="ms-session-title">Mock session</h1>
                    <nav className="ms-problem-nav" aria-label="Problems">
                        {session.problems.map((p, i) => (
                            <button
                                key={i}
                                aria-label={`Problem ${i + 1}${p.solved ? ", solved" : ""}`}
                                aria-current={i === currentProblemIndex ? "step" : undefined}
                                className={`ms-problem-nav-btn ${i === currentProblemIndex ? 'active' : ''} ${p.solved ? 'solved' : ''}`}
                                onClick={() => switchProblem(i)}
                            >
                                {i + 1}
                            </button>
                        ))}
                    </nav>
                </div>
                <div className="header-center">
                    <div className={`ms-timer ${timeRemaining < 300 ? 'danger' : timeRemaining < 600 ? 'warning' : ''}`}>
                        <span>{timeRemaining < 300 ? 'Time running low' : 'Time remaining'}</span><strong>{formatTime(timeRemaining)}</strong>
                    </div>
                </div>
                <div className="header-right">
                    <button className="btn-finish" onClick={() => setShowConfirmEnd(true)}>
                        Finish session
                    </button>
                </div>
            </header>

            {/* Main LeetCode Layout */}
            <div className="ms-leetcode-layout">
                {/* Left Panel - Problem Description */}
                <section id="session-question" tabIndex={-1} aria-label="Problem description" className="ms-description-panel" style={{ width: `${panelWidth}%` }}>
                    <div className="ms-panel-header">
                        <h2>{currentProblem?.title || 'Problem'}</h2>
                        <span className={`ms-difficulty-badge ${currentProblem?.difficulty}`}>
                            {currentProblem?.difficulty}
                        </span>
                        {currentProblem?.solved && <span className="ms-solved-badge">✓ Solved</span>}
                    </div>

                    <div className="ms-panel-content">
                        {/* Description */}
                        <div className="ms-problem-description">
                            <p>{currentProblem?.description || 'No description available'}</p>
                        </div>

                        {/* Examples */}
                        {currentProblem?.visibleTestCases?.slice(0, 2).map((tc, i) => (
                            <div key={i} className="ms-example-block">
                                <h3>Test case {i + 1}</h3>
                                <div className="ms-example-content">
                                    <div><strong>Input:</strong> <code>{tc.input}</code></div>
                                    <div><strong>Output:</strong> <code>{tc.output}</code></div>
                                    {tc.explanation && <div><strong>Explanation:</strong> {tc.explanation}</div>}
                                </div>
                            </div>
                        ))}

                        {/* Constraints */}
                        {(currentProblem?.visibleTestCases?.length || 0) < 2 && <p className="ms-detail-note">{currentProblem?.visibleTestCases?.length ? 'Only one example test case is available for this problem.' : 'No example test cases are available for this problem.'}</p>}
                        <section className="ms-constraints-block" aria-label="Constraints">
                            <h3>Constraints</h3>
                            {currentProblem?.constraints?.trim() ? <pre>{currentProblem.constraints}</pre> : <p className="ms-detail-note">Constraints have not been provided for this problem.</p>}
                        </section>

                        {/* Topics - Collapsible */}
                        {((currentProblem?.topics && currentProblem.topics.length > 0) ||
                            (currentProblem?.companyTags && currentProblem.companyTags.length > 0) ||
                            (currentProblem?.pattern && currentProblem.pattern.length > 0)) && (
                                <div className="ms-topics-block">
                                    <button
                                        aria-expanded={showTopics}
                                        className={`ms-topics-toggle ${showTopics ? 'expanded' : ''}`}
                                        onClick={() => setShowTopics(!showTopics)}
                                    >
                                        <span>Topics</span>
                                        <FaChevronDown aria-hidden="true" className={`ms-chevron-icon ${showTopics ? 'rotated' : ''}`} />
                                    </button>
                                    {showTopics && (
                                        <div className="ms-topics-content">
                                            {currentProblem?.topics?.map((t, i) => (
                                                <span key={`topic-${i}`} className="ms-tag topic">{t}</span>
                                            ))}
                                            {currentProblem?.pattern?.map((p, i) => (
                                                <span key={`pattern-${i}`} className="ms-tag pattern">{p}</span>
                                            ))}
                                            {currentProblem?.companyTags?.map((c, i) => (
                                                <span key={`company-${i}`} className="ms-tag company">{c}</span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                        {/* Hints - Individual Collapsible */}
                        {currentProblem?.hints && currentProblem.hints.length > 0 && (
                            <div className="ms-hints-block">
                                {currentProblem.hints.map((hint, i) => (
                                    <div key={i} className="ms-hint-item">
                                        <button
                                            aria-expanded={expandedHints.includes(i)}
                                            className={`ms-hint-toggle ${expandedHints.includes(i) ? 'expanded' : ''}`}
                                            onClick={() => toggleHint(i)}
                                        >
                                            <span className="ms-hint-label">
                                                <FaRegLightbulb aria-hidden="true" className="hint-icon" />
                                                Hint {i + 1}
                                            </span>
                                            <FaChevronDown aria-hidden="true" className={`ms-chevron-icon ${expandedHints.includes(i) ? 'rotated' : ''}`} />
                                        </button>
                                        {expandedHints.includes(i) && (
                                            <div className="ms-hint-content">
                                                {hint}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                {/* Resizer */}
                <div className="ms-panel-resizer" role="separator" tabIndex={0} aria-label="Question panel width" aria-orientation="vertical" aria-valuemin={30} aria-valuemax={70} aria-valuenow={panelWidth} onMouseDown={handleMouseDown} onKeyDown={event => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); setPanelWidth(width => Math.min(70, Math.max(30, width + (event.key === 'ArrowRight' ? 5 : -5)))); } }} />

                {/* Right Panel - Code Editor */}
                <div className="ms-editor-panel" style={{ width: `${100 - panelWidth}%` }}>
                    {/* Editor Header */}
                    <div className="ms-editor-header">
                        <select
                            value={language}
                            onChange={(e) => setLanguage(e.target.value)}
                            className="language-select minimal-select" aria-label="Code language" name="language"
                        >
                            <option value="javascript">JavaScript</option>
                            <option value="python">Python</option>
                            <option value="java">Java</option>
                            <option value="cpp">C++</option>
                        </select>
                        <div className="ms-editor-actions">
                            <button
                                className="btn-run"
                                onClick={runTests}
                                disabled={isRunning || isSubmitting}
                            >
                                {isRunning ? 'Running…' : 'Run'}
                            </button>
                            <button
                                className="ms-btn-submit"
                                onClick={submitCode}
                                disabled={isRunning || isSubmitting}
                            >
                                {isSubmitting ? 'Submitting…' : <><MdCloudUpload aria-hidden="true" /> Submit</>}
                            </button>
                        </div>
                    </div>

                    {/* Monaco Editor */}
                    <div className="ms-monaco-container">
                        <Editor
                            height="100%"
                            language={LANGUAGE_MAP[language] || 'javascript'}
                            value={code}
                            onChange={(value) => setCode(value || '')}
                            theme="interview-warm"
                            beforeMount={monaco => monaco.editor.defineTheme('interview-warm', {
                                base: 'vs-dark', inherit: true, rules: [],
                                colors: { 'editor.background': '#1c1c19', 'editor.foreground': '#eeece6', 'editorLineNumber.foreground': '#8c897f', 'editor.lineHighlightBackground': '#25251f', 'editor.selectionBackground': '#514d3d', 'editorCursor.foreground': '#ddd5c3' }
                            })}
                            options={{
                                fontSize: 14,
                                minimap: { enabled: false },
                                scrollBeyondLastLine: false,
                                automaticLayout: true,
                                tabSize: 2,
                                wordWrap: 'on',
                                lineNumbers: 'on',
                                glyphMargin: false,
                                folding: true,
                                lineDecorationsWidth: 10,
                                lineNumbersMinChars: 3,
                            }}
                        />
                    </div>

                    {/* Bottom Panel Resizer */}
                    <div className="ms-bottom-resizer" role="separator" tabIndex={0} aria-label="Test panel height" aria-orientation="horizontal" aria-valuemin={100} aria-valuemax={400} aria-valuenow={bottomPanelHeight} onMouseDown={handleBottomMouseDown} onKeyDown={event => { if (['ArrowUp', 'ArrowDown'].includes(event.key)) { event.preventDefault(); setBottomPanelHeight(height => Math.min(400, Math.max(100, height + (event.key === 'ArrowUp' ? 25 : -25)))); } }} />

                    {/* Bottom Panel - Test Cases */}
                    <div className="ms-bottom-panel" style={{ height: `${bottomPanelHeight}px` }}>
                        <div className="ms-bottom-tabs">
                            <button
                                aria-pressed={bottomPanelTab === 'testcase'}
                                className={`ms-tab ${bottomPanelTab === 'testcase' ? 'active' : ''}`}
                                onClick={() => setBottomPanelTab('testcase')}
                            >
                                <LuCircleArrowOutUpRight aria-hidden="true" /> Test cases
                            </button>
                            <button
                                className={`ms-tab ${bottomPanelTab === 'result' ? 'active' : ''}`}
                                aria-pressed={bottomPanelTab === 'result'}
                                onClick={() => setBottomPanelTab('result')}
                            >
                                <AiFillFileText aria-hidden="true" /> Test results
                            </button>
                        </div>

                        <div className="ms-bottom-content" aria-live="polite">
                            {bottomPanelTab === 'testcase' && (
                                <div className="ms-testcase-panel">
                                    {/* Case tabs */}
                                    <div className="ms-case-tabs">
                                        {currentProblem?.visibleTestCases?.map((_, i) => (
                                            <button
                                                key={i}
                                                className={`ms-case-tab ${activeTestCase === i ? 'active' : ''}`}
                                                onClick={() => setActiveTestCase(i)}
                                            >
                                                Case {i + 1}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Case content */}
                                    {currentProblem?.visibleTestCases?.[activeTestCase] && (
                                        <div className="ms-case-content">
                                            <div className="ms-case-field">
                                                <label>Input</label>
                                                <div className="ms-case-value">
                                                    {currentProblem.visibleTestCases[activeTestCase].input}
                                                </div>
                                            </div>
                                            <div className="ms-case-field">
                                                <label>Expected output</label>
                                                <div className="ms-case-value">
                                                    {currentProblem.visibleTestCases[activeTestCase].output}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {bottomPanelTab === 'result' && (
                                <div className="ms-result-panel">
                                    {executionStatus === 'error' && <p role="alert">Could not run your code. Try again.</p>}
                                    {!testResults && !isRunning && !isSubmitting && executionStatus !== 'error' && (
                                        <div className="ms-result-empty">
                                            Run or submit your code to see results
                                        </div>
                                    )}

                                    {(isRunning || isSubmitting) && (
                                        <div className="ms-result-loading">
                                            <div className="ms-loading-spinner small" />
                                            {isRunning ? 'Running tests…' : 'Submitting…'}
                                        </div>
                                    )}

                                    {testResults && (
                                        <>
                                            {/* Status header */}
                                            <div className={`ms-result-status ${executionStatus}`}>
                                                {executionStatus === 'accepted' && 'Accepted'}
                                                {executionStatus === 'wrong' && 'Wrong answer'}
                                                {executionStatus === 'error' && 'Error'}
                                                {testResults[0]?.runtime && (
                                                    <span className="ms-runtime">
                                                        Runtime: {testResults[0].runtime}ms
                                                    </span>
                                                )}
                                            </div>

                                            {/* Case tabs for results */}
                                            <div className="ms-case-tabs">
                                                {testResults.map((r, i) => (
                                                    <button
                                                        key={i}
                                                        className={`ms-case-tab ${activeTestCase === i ? 'active' : ''} ${r.passed ? 'passed' : 'failed'}`}
                                                        onClick={() => setActiveTestCase(i)}
                                                    >
                                                        {r.passed ? '✓' : '✗'} Case {i + 1}
                                                        {r.isHidden && ' (hidden)'}
                                                    </button>
                                                ))}
                                            </div>

                                            {/* Result content */}
                                            {testResults[activeTestCase] && (
                                                <div className="ms-case-content">
                                                    {!testResults[activeTestCase].isHidden ? (
                                                        <>
                                                            <div className="ms-case-field">
                                                                <label>Input</label>
                                                                <div className="ms-case-value">
                                                                    {testResults[activeTestCase].input}
                                                                </div>
                                                            </div>
                                                            <div className="ms-case-field">
                                                                <label>Expected</label>
                                                                <div className="ms-case-value">
                                                                    {testResults[activeTestCase].expected}
                                                                </div>
                                                            </div>
                                                            <div className="ms-case-field">
                                                                <label>Your output</label>
                                                                <div className={`ms-case-value ${testResults[activeTestCase].passed ? 'correct' : 'wrong'}`}>
                                                                    {testResults[activeTestCase].actual}
                                                                </div>
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <div className="ms-hidden-case">
                                                            Hidden test case
                                                            <p>Status: {testResults[activeTestCase].passed ? 'Passed' : 'Failed'}</p>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Modals */}
            {showConfirmEnd && (
                <SessionConfirmation title="Finish this session?" onClose={() => setShowConfirmEnd(false)}>
                        <p>Unsolved problems will be marked as incomplete. You cannot continue this session after finishing.</p>
                        <div className="ms-modal-actions">
                            <button className="btn-secondary" onClick={() => setShowConfirmEnd(false)}>
                                Cancel
                            </button>
                            <button className="ms-btn-confirm" onClick={completeSession}>
                                Finish
                            </button>
                        </div>
                </SessionConfirmation>
            )}

            {showConfirmAbandon && (
                <SessionConfirmation title="Leave this session?" onClose={() => setShowConfirmAbandon(false)}>
                        <p>This will end your session and your progress will be lost.</p>
                        <div className="ms-modal-actions">
                            <button className="btn-secondary" onClick={() => setShowConfirmAbandon(false)}>
                                Cancel
                            </button>
                            <button className="ms-btn-danger" onClick={abandonSession}>
                                Leave session
                            </button>
                        </div>
                </SessionConfirmation>
            )}
        </main>
    );
};

export default MockSession;
