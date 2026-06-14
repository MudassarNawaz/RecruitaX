// src/components/ui/Badge.tsx
type BadgeVariant = 'ai' | 'success' | 'warning' | 'danger' | 'violet' | 'muted' | 'info' | 'practice';

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

export const Badge = ({ variant = 'muted', children, className = '' }: BadgeProps) => (
  <span className={`badge badge-${variant} ${className}`}>
    {children}
  </span>
);
