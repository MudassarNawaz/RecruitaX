// src/components/layout/Topbar.tsx
import { Search, Bell } from 'lucide-react';
import { motion } from 'framer-motion';
import { useAuthStore } from '../../store/authStore';
import { useNotificationStore } from '../../store/notificationStore';
import { useState } from 'react';

interface TopbarProps {
  title: string;
}

export const Topbar = ({ title }: TopbarProps) => {
  const { user } = useAuthStore();
  const { unreadCount } = useNotificationStore();
  const [search, setSearch] = useState('');

  const initials = user?.name
    ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : 'U';

  return (
    <motion.header
      initial={{ y: -10, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="topbar"
    >
      {/* Left: Page title */}
      <h1 className="topbar-title">{title}</h1>

      {/* Right: Search + Bell + Avatar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {/* Search */}
        <div style={{ position: 'relative' }}>
          <Search
            size={15}
            style={{
              position: 'absolute', left: 12, top: '50%',
              transform: 'translateY(-50%)', color: '#3D5A80', pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-dark"
            style={{ width: 220, paddingLeft: 36, height: 36, fontSize: 13 }}
          />
        </div>

        {/* Notification Bell */}
        <button
          className="btn-icon"
          style={{ position: 'relative' }}
          title="Notifications"
        >
          <Bell size={18} />
          {unreadCount > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              style={{
                position: 'absolute', top: -4, right: -4,
                width: 18, height: 18, borderRadius: '50%',
                background: '#EF4444', color: '#fff',
                fontSize: 10, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '2px solid #030B18',
              }}
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </motion.span>
          )}
        </button>

        {/* Avatar */}
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: 'linear-gradient(135deg, #1B4FD8, #00D4FF)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: '"Sora", sans-serif', fontSize: 13, fontWeight: 700,
          color: '#fff', cursor: 'pointer', flexShrink: 0,
        }}>
          {initials}
        </div>
      </div>
    </motion.header>
  );
};
