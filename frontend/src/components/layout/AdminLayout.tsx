// src/components/layout/AdminLayout.tsx
import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, Building2,
  BookOpen, Cpu, Activity,
} from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import type { NavItem } from './Sidebar';

const adminNav: NavItem[] = [
  { label: 'Dashboard',      icon: LayoutDashboard, path: '/admin/dashboard' },
  { label: 'Manage Users',   icon: Users,            path: '/admin/users' },
  { label: 'Companies',      icon: Building2,        path: '/admin/companies' },
  { label: 'Question Bank',  icon: BookOpen,         path: '/admin/questions' },
  { label: 'AI Settings',    icon: Cpu,              path: '/admin/ai-settings' },
  { label: 'System Monitor', icon: Activity,         path: '/admin/monitor' },
];

const pageTitleMap: Record<string, string> = {
  '/admin/dashboard':   'Admin Dashboard',
  '/admin/users':       'Manage Users',
  '/admin/companies':   'Companies',
  '/admin/questions':   'Question Bank',
  '/admin/ai-settings': 'AI Settings',
  '/admin/monitor':     'System Monitor',
};

export default function AdminLayout() {
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const title = pageTitleMap[pathname] || 'Admin Panel';

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--void)' }}>
      <Sidebar
        navItems={adminNav}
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
