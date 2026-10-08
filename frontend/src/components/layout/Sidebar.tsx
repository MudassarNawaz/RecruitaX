// src/components/layout/Sidebar.tsx
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { LogOut, X, type LucideIcon } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';

export interface NavItem {
  label: string;
  icon: LucideIcon;
  path: string;
}

interface SidebarProps {
  navItems: NavItem[];
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar = ({ navItems, isOpen, onClose }: SidebarProps) => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = user?.name
    ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : 'U';

  const sidebarContent = (
    <div style={{
      width: 240, height: '100%',
      background: 'var(--deep)',
      borderRight: '1px solid rgba(var(--neutral-rgb),0.04)',
      display: 'flex', flexDirection: 'column',
    }}>
      {/* Logo */}
      <Link to="/" style={{ textDecoration: 'none', display: 'block' }} onClick={onClose}>
        <div style={{
          height: 72, padding: '0 24px',
          display: 'flex', alignItems: 'center', gap: 10,
          borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)',
          flexShrink: 0,
        }}>
          <img
            src="/logo.png"
            alt="RecruitaX Logo"
            style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover' }}
          />
          <span style={{
            fontFamily: '"Sora", sans-serif',
            fontSize: 18, fontWeight: 700, color: 'var(--text-primary)',
          }}>
            Recruita<span style={{ color: 'var(--cyan)' }}>X</span>
          </span>
          {/* Mobile close button */}
          <button
            className="md-hidden"
            onClick={onClose}
            style={{
              marginLeft: 'auto', background: 'none', border: 'none',
              color: 'var(--text-muted)', cursor: 'pointer', padding: 4, display: 'flex',
            }}
          >
            <X size={18} />
          </button>
        </div>
      </Link>

      {/* Nav items */}
      <nav style={{
        flex: 1, padding: '16px 12px',
        display: 'flex', flexDirection: 'column', gap: 2,
        overflowY: 'auto',
      }}>
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onClose}
            className={({ isActive }) =>
              `sidebar-nav-item${isActive ? ' active' : ''}`
            }
          >
            <item.icon size={18} style={{ flexShrink: 0, opacity: 0.8 }} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* User footer */}
      <div style={{
        padding: 16,
        borderTop: '1px solid rgba(var(--neutral-rgb),0.04)',
        display: 'flex', alignItems: 'center', gap: 10,
        flexShrink: 0,
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: 'linear-gradient(135deg, var(--primary), var(--cyan))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: '"Sora", sans-serif', fontSize: 13, fontWeight: 700,
          color: '#fff', flexShrink: 0,
        }}>
          {initials}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.name || 'User'}
          </p>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'capitalize' }}>
            {user?.role?.replace('_', ' ') || 'Role'}
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="btn-icon"
          title="Logout"
          style={{ flexShrink: 0 }}
        >
          <LogOut size={15} />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* ── Desktop sidebar (always visible ≥768px) ── */}
      <motion.aside
        initial={{ x: -240 }}
        animate={{ x: 0 }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        style={{
          position: 'fixed', left: 0, top: 0, bottom: 0,
          zIndex: 50, width: 240,
          display: 'none',   // overridden by CSS media query below
        }}
        className="sidebar-desktop"
      >
        {sidebarContent}
      </motion.aside>

      {/* ── Mobile drawer (slide-in) ── */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onClose}
              style={{
                position: 'fixed', inset: 0, zIndex: 998,
                background: 'rgba(2,8,16,0.75)',
                backdropFilter: 'blur(4px)',
              }}
              className="sidebar-mobile-backdrop"
            />
            {/* Drawer */}
            <motion.aside
              key="drawer"
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              style={{
                position: 'fixed', left: 0, top: 0, bottom: 0,
                zIndex: 999, width: 240,
              }}
              className="sidebar-mobile-drawer"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Responsive CSS injected here */}
      <style>{`
        /* Desktop: show fixed sidebar, hide mobile drawer trigger */
        @media (min-width: 768px) {
          .sidebar-desktop { display: block !important; }
          .sidebar-mobile-backdrop,
          .sidebar-mobile-drawer { display: none !important; }
          .md-hidden { display: none !important; }
          .hamburger-btn { display: none !important; }
          .main-with-sidebar { margin-left: 240px !important; }
        }
        /* Mobile: hide desktop sidebar, show hamburger */
        @media (max-width: 767px) {
          .sidebar-desktop { display: none !important; }
          .hamburger-btn { display: flex !important; }
          .main-with-sidebar { margin-left: 0 !important; }
          .topbar-search { display: none !important; }
        }
      `}</style>
    </>
  );
};
