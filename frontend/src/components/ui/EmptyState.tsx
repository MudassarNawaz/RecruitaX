// src/components/ui/EmptyState.tsx
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title?: string;
  description?: string;
  action?: React.ReactNode;
}

export const EmptyState = ({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = 'No data available.',
  action,
}: EmptyStateProps) => (
  <div className="empty-state">
    <Icon className="empty-state-icon" />
    <p className="empty-state-title">{title}</p>
    <p className="empty-state-desc">{description}</p>
    {action && <div style={{ marginTop: 20 }}>{action}</div>}
  </div>
);
