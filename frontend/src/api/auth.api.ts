// src/api/auth.api.ts
import api from './axiosInstance';
import type { User } from '../types';

export interface LoginPayload { email: string; password: string; role: string; }
export interface RegisterPayload {
  name: string;
  email: string;
  phone?: string;
  password: string;
  role: string;
  cvFile?: File;
}

// Backend returns { token, user: { userId, name, email, role, isActive } }
export interface BackendUserResponse {
  userId: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
}

export interface AuthResponse {
  token: string;
  user: BackendUserResponse;
}

/** Map backend user shape to frontend User type */
const mapUser = (u: BackendUserResponse): User => ({
  userId: u.userId,
  name: u.name,
  email: u.email,
  role: u.role as User['role'],
  isActive: u.isActive,
});

export const authApi = {
  login: async (payload: LoginPayload) => {
    const res = await api.post<AuthResponse>('/api/auth/login', payload);
    return {
      data: {
        user: mapUser(res.data.user),
        token: res.data.token,
      }
    };
  },

  register: async (payload: RegisterPayload) => {
    const res = await api.post<AuthResponse>('/api/auth/register', payload);
    return {
      data: {
        user: mapUser(res.data.user),
        token: res.data.token,
      }
    };
  },

  me: async () => {
    const res = await api.get<BackendUserResponse>('/api/auth/me');
    return { ...res, data: mapUser(res.data) };
  },

  forgotPassword: async (email: string) => {
    return api.post('/api/auth/forgot-password', { email });
  },

  verifyOTP: async (email: string, otp: string) => {
    return api.post<{ reset_token: string }>('/api/auth/verify-otp', { email, otp });
  },

  resetPassword: async (resetToken: string, newPassword: string) => {
    return api.post('/api/auth/reset-password', {
      reset_token: resetToken,
      new_password: newPassword,
    });
  },

  logout: () => {
    // There is no backend state to destroy for stateless JWT.
    // Just clear local state, but we provide this for consistency.
    return Promise.resolve();
  },
};
