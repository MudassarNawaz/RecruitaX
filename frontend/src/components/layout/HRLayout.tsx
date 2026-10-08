// src/components/layout/HRLayout.tsx
import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Briefcase, Plus,
  Users, Star, BarChart2, FileDown,
} from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import type { NavItem } from './Sidebar';

const hrNav: NavItem[] = [
  { label: 'Dashboard',     icon: LayoutDashboard, path: '/hr/dashboard' },
  { label: 'Manage Jobs',   icon: Briefcase,        path: '/hr/jobs' },
  { label: 'Create Job',    icon: Plus,             path: '/hr/jobs/create' },
  { label: 'Shortlisted',   icon: Star,             path: '/hr/shortlisted' },
  { label: 'Candidates',    icon: Users,            path: '/hr/candidates' },
  { label: 'Analytics',     icon: BarChart2,        path: '/hr/analytics' },
  { label: 'Reports',       icon: FileDown,         path: '/hr/reports' },
];

const pageTitleMap: Record<string, string> = {
  '/hr/dashboard':   'HR Dashboard',
  '/hr/jobs':        'Manage Jobs',
  '/hr/jobs/create': 'Create New Job',
  '/hr/candidates':  'All Candidates',
  '/hr/shortlisted': 'Shortlisted',
  '/hr/analytics':   'Analytics',
  '/hr/reports':     'Export Reports',
};

export default function HRLayout() {
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const title = pageTitleMap[pathname]
    || (pathname.includes('/leaderboard') ? 'Leaderboard'
      : pathname.includes('/candidates/') ? 'Candidate Review'
      : pathname.includes('/edit') ? 'Edit Job'
      : 'RecruitaX HR');

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--void)' }}>
      <Sidebar
        navItems={hrNav}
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
