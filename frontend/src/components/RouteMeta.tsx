import { useEffect } from 'react';
import { matchPath, useLocation } from 'react-router-dom';

type PageMeta = { path: string; title: string; description: string };

// Match dynamic routes as patterns so private IDs and reset tokens never enter metadata.
const pages: PageMeta[] = [
  { path: '/', title: 'Graphora | Coding interview prep', description: 'Practice coding problems, follow learning roadmaps, take mock tests, and book mentor sessions on Graphora.' },
  { path: '/login', title: 'Sign in | Graphora', description: 'Sign in to continue your interview preparation on Graphora.' },
  { path: '/signup', title: 'Create an account | Graphora', description: 'Create a Graphora account to track coding practice and prepare for interviews.' },
  { path: '/verify-otp', title: 'Verify your email | Graphora', description: 'Verify your email address to finish setting up your Graphora account.' },
  { path: '/forgot-password', title: 'Reset your password | Graphora', description: 'Request a password reset for your Graphora account.' },
  { path: '/reset-password/:token', title: 'Choose a new password | Graphora', description: 'Set a new password for your Graphora account.' },
  { path: '/dashboard', title: 'Dashboard | Graphora', description: 'See your coding activity, progress, and next steps on Graphora.' },
  { path: '/profile', title: 'Coding profile | Graphora', description: 'Review your linked coding profiles and practice progress.' },
  { path: '/settings', title: 'Settings | Graphora', description: 'Manage your Graphora profile and account settings.' },
  { path: '/problems', title: 'Coding problems | Graphora', description: 'Find coding problems to practice for your next interview.' },
  { path: '/problems/:id', title: 'Solve a problem | Graphora', description: 'Read a coding problem, write a solution, and run test cases on Graphora.' },
  { path: '/companies', title: 'Companies | Graphora', description: 'Explore company profiles and focus your interview practice.' },
  { path: '/roadmaps', title: 'Learning roadmaps | Graphora', description: 'Choose a role or skill and follow a learning roadmap.' },
  { path: '/roadmaps/:slug', title: 'Roadmap | Graphora', description: 'Follow a Graphora learning roadmap and track your progress.' },
  { path: '/mock-test', title: 'Mock tests | Graphora', description: 'Choose a company or DSA pattern for a timed practice session.' },
  { path: '/mock-test/history', title: 'Test history | Graphora', description: 'Review past mock tests and find problems to retry.' },
  { path: '/mock-test/session/new', title: 'New mock session | Graphora', description: 'Start a timed coding practice session on Graphora.' },
  { path: '/mock-test/session/:sessionId', title: 'Mock session | Graphora', description: 'Work through the problems in your mock interview session.' },
  { path: '/mentors', title: 'Find a mentor | Graphora', description: 'Find an engineer to help with your interview preparation.' },
  { path: '/mentors/:slug/book', title: 'Book a mentor | Graphora', description: 'Choose a time and book a session with a Graphora mentor.' },
  { path: '/mentors/:slug', title: 'Mentor profile | Graphora', description: 'Review a mentor profile and available sessions on Graphora.' },
  { path: '/bookings', title: 'My bookings | Graphora', description: 'Manage your upcoming and past mentor sessions.' },
  { path: '/bookings/:bookingId/video', title: 'Mentorship call | Graphora', description: 'Join your booked mentorship call.' },
  { path: '/bookings/:bookingId', title: 'Booking details | Graphora', description: 'Review the details of your mentor session.' },
  { path: '/mentor/dashboard', title: 'Mentor dashboard | Graphora', description: 'Manage your sessions and student bookings.' },
  { path: '/mentor/apply', title: 'Become a mentor | Graphora', description: 'Apply to mentor learners preparing for interviews on Graphora.' },
  { path: '/messages', title: 'Messages | Graphora', description: 'Read your conversations with mentors and learners.' },
  { path: '/messages/:conversationId', title: 'Conversation | Graphora', description: 'Continue your Graphora conversation.' },
];

function setMeta(selector: string, content: string) {
  const element = document.querySelector<HTMLMetaElement>(selector);
  if (element) element.content = content;
}

export default function RouteMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const page = pages.find(({ path }) => matchPath({ path, end: true }, pathname));
    const title = page?.title ?? 'Page not found | Graphora';
    const description = page?.description ?? 'This Graphora page could not be found. Return home or browse coding problems.';

    document.title = title;
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);
  }, [pathname]);

  return null;
}
