// src/routes/RoleRoute.tsx
import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuthStore } from '../store/authStore';
import type { UserRole } from '../types';

interface RoleRouteProps {
  role: UserRole;
  children: ReactNode;
}

export const RoleRoute = ({ role, children }: RoleRouteProps) => {
  const { user } = useAuthStore();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) {
    const dashMap: Record<UserRole, string> = {
      candidate:  '/candidate/dashboard',
      hr_manager: '/hr/dashboard',
      admin:      '/admin/dashboard',
    };
    return <Navigate to={dashMap[user.role]} replace />;
  }
  return <>{children}</>;
};
