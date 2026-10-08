// src/components/layout/CandidateLayout.tsx
import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Briefcase, FileText,
  Video, User, BookOpen,
} from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import type { NavItem } from './Sidebar';

const candidateNav: NavItem[] = [
  { label: 'Dashboard',      icon: LayoutDashboard, path: '/candidate/dashboard' },
  { label: 'Job Listings',   icon: Briefcase,        path: '/candidate/jobs' },
  { label: 'Applications',   icon: FileText,         path: '/candidate/applications' },
  { label: 'My Interviews',  icon: Video,            path: '/candidate/interviews' },
  { label: 'Practice',       icon: BookOpen,         path: '/candidate/interview/practice' },
  { label: 'Profile',        icon: User,             path: '/candidate/profile' },
];

const pageTitleMap: Record<string, string> = {
  '/candidate/dashboard':    'Dashboard',
  '/candidate/jobs':         'Job Listings',
  '/candidate/applications': 'My Applications',
  '/candidate/interviews':   'My Interviews',
  '/candidate/profile':      'My Profile',
};

const FOREIGN_JOB_WIDGET_MARKERS = [
  'SaveJobtoTracker',
  'ViewJobTracker',
  'GenerateCoverLetter',
  'SummarizeJobDescription',
  'AICoverLetterGenerator',
  'JobTracker',
  'iAmYourCareerCopilot',
  'PremiumPremium',
];

const normalizeWidgetSignal = (value: string) => value.replace(/\s+/g, '').toLowerCase();

const hasForeignJobWidgetMarker = (element: Element) => {
  const attributes = ['id', 'class', 'aria-label', 'title', 'alt', 'src', 'data-testid']
    .map(attribute => element.getAttribute(attribute) ?? '')
    .join(' ');
  const signal = normalizeWidgetSignal(`${element.textContent ?? ''} ${attributes}`);

  return FOREIGN_JOB_WIDGET_MARKERS.some(marker =>
    signal.includes(normalizeWidgetSignal(marker)),
  );
};

const isSafeRemovalTarget = (element: HTMLElement) => {
  if (element.matches('button, a, img, [role="button"], svg')) return true;
  if (element.matches('[id*="career" i], [class*="career" i], [id*="copilot" i], [class*="copilot" i], [id*="jobtracker" i], [class*="jobtracker" i], [id*="coverletter" i], [class*="coverletter" i]')) return true;

  return element.children.length <= 1 && (element.textContent?.trim().length ?? 0) <= 80;
};

const removeForeignJobWidgets = () => {
  document
    .querySelectorAll<HTMLElement>('body > *:not(#root):not(script):not(style):not(link):not(meta):not(vite-error-overlay)')
    .forEach(element => element.remove());

  const shell = document.querySelector('[data-recruitax-candidate-shell]');
  if (!shell) return;

  shell
    .querySelectorAll<HTMLElement>('button, a, img, p, span, div, [role="button"], [aria-label], [title], [alt], [id], [class]')
    .forEach(element => {
      if (!hasForeignJobWidgetMarker(element) || !isSafeRemovalTarget(element)) return;
      element.remove();
    });
};

export default function CandidateLayout() {
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const title = pageTitleMap[pathname]
    || (pathname.includes('/jobs/') ? 'Job Details' : 'RecruitaX');

  useEffect(() => {
    removeForeignJobWidgets();
    const observer = new MutationObserver(removeForeignJobWidgets);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pathname]);

  // Close sidebar on route change
  useEffect(() => { setSidebarOpen(false); }, [pathname]);

  return (
    <div data-recruitax-candidate-shell style={{ display: 'flex', minHeight: '100vh', background: 'var(--void)' }}>
      <Sidebar
        navItems={candidateNav}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <main
        className="main-with-sidebar"
        style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: '100vh' }}
      >
        <Topbar title={title} onMenuClick={() => setSidebarOpen(true)} />
        <div style={{ flex: 1, padding: 'clamp(16px, 3vw, 32px)' }}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
