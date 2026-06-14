// src/store/notificationStore.ts
import { create } from 'zustand';
import toast from 'react-hot-toast';
import type { Notification } from '../types';

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  isConnected: boolean;
  ws: WebSocket | null;

  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => void;
  markAllRead: () => void;
  addNotification: (n: Notification) => void;
  connectWebSocket: (userId: string) => void;
  disconnectWebSocket: () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isConnected: false,
  ws: null,

  fetchNotifications: async () => {
    // Will be connected to API when backend is ready
    try {
      const { default: api } = await import('../api/axiosInstance');
      const res = await api.get('/api/notifications');
      const notifs: Notification[] = res.data;
      set({
        notifications: notifs,
        unreadCount: notifs.filter((n) => !n.isRead).length,
      });
    } catch {
      // Silent fail — notifications are non-critical
    }
  },

  markAsRead: (id) =>
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, isRead: true } : n
      ),
      unreadCount: Math.max(0, state.unreadCount - 1),
    })),

  markAllRead: () =>
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, isRead: true })),
      unreadCount: 0,
    })),

  addNotification: (n) =>
    set((state) => ({
      notifications: [n, ...state.notifications],
      unreadCount: state.unreadCount + (n.isRead ? 0 : 1),
    })),

  connectWebSocket: (userId) => {
    const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:8000';
    const ws = new WebSocket(`${wsUrl}/ws/notifications/${userId}`);

    ws.onopen = () => set({ isConnected: true, ws });

    ws.onmessage = (event) => {
      try {
        const notification: Notification = JSON.parse(event.data);
        get().addNotification(notification);
        if (['shortlisted', 'interview_result'].includes(notification.type)) {
          toast.success(notification.message, { duration: 5000 });
        }
      } catch { /* ignore parse errors */ }
    };

    ws.onclose = () => set({ isConnected: false, ws: null });
    ws.onerror = () => set({ isConnected: false });
  },

  disconnectWebSocket: () => {
    const { ws } = get();
    if (ws) ws.close();
    set({ ws: null, isConnected: false });
  },
}));
