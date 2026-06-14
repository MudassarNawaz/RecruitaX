// src/components/layout/Sidebar.tsx
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogOut, type LucideIcon } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';

export interface NavItem {
  label: string;
  icon: LucideIcon;
  path: string;
}

interface SidebarProps {
  navItems: NavItem[];
}

export const Sidebar = ({ navItems }: SidebarProps) => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = user?.name
    ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : 'U';

  return (
    <motion.aside
      initial={{ x: -240 }}
      animate={{ x: 0 }}
      transition={{ type: 'spring', damping: 30, stiffness: 300 }}
      style={{
        width: 240, minHeight: '100vh',
        background: '#070F1E',
        borderRight: '1px solid rgba(255,255,255,0.04)',
        display: 'flex', flexDirection: 'column',
        position: 'fixed', left: 0, top: 0, bottom: 0,
        zIndex: 50,
      }}
    >
      {/* Logo */}
      <Link to="/" style={{ textDecoration: 'none', display: 'block' }}>
        <div style={{
          height: 72, padding: '0 24px',
          display: 'flex', alignItems: 'center', gap: 10,
          borderBottom: '1px solid rgba(255,255,255,0.04)',
          flexShrink: 0,
        }}>
          <img
            src="/logo.png"
            alt="RecruitaX Logo"
            style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover' }}
          />
          <span style={{
            fontFamily: '"Sora", sans-serif',
            fontSize: 18, fontWeight: 700, color: '#E8F0FF',
          }}>
            Recruita<span style={{ color: '#00D4FF' }}>X</span>
          </span>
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
        borderTop: '1px solid rgba(255,255,255,0.04)',
        display: 'flex', alignItems: 'center', gap: 10,
        flexShrink: 0,
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: 'linear-gradient(135deg, #1B4FD8, #00D4FF)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: '"Sora", sans-serif', fontSize: 13, fontWeight: 700,
          color: '#fff', flexShrink: 0,
        }}>
          {initials}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 13, fontWeight: 500, color: '#E8F0FF',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.name || 'User'}
          </p>
          <p style={{ fontSize: 11, color: '#3D5A80', textTransform: 'capitalize' }}>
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
    </motion.aside>
  );
};
