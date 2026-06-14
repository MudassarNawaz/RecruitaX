// src/api/notifications.api.ts
import api from './axiosInstance';

export interface Notification {
  notif_id: string;
  type: 'interview_invite' | 'interview_rescheduled' | 'result_ready' | 'shortlisted' | 'application_received';
  message: string;
  sent_at: string;
  is_read: boolean;
  action_url: string | null;
}

export interface UnreadCountResponse {
  count: number;
}

export interface PaginatedNotifications {
  items: Notification[];
  total: number;
  page: number;
  size: number;
}

export const notificationsApi = {
  /** UC-14: Get all notifications for authenticated user (paginated, unread first) */
  list: (params?: { page?: number; size?: number }) =>
    api.get<PaginatedNotifications>('/api/notifications', { params }),

  /** UC-14: Get unread notification count — used by NotificationBell badge */
  getUnreadCount: () =>
    api.get<UnreadCountResponse>('/api/notifications/unread-count'),

  /** UC-14: Mark a single notification as read */
  markAsRead: (notifId: string) =>
    api.patch<{ message: string }>(`/api/notifications/${notifId}/read`),

  /** UC-14: Mark all notifications as read */
  markAllRead: () =>
    api.patch<{ message: string }>('/api/notifications/read-all'),
};
