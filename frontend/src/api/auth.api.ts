import api from './axiosInstance';
import type { User, UserRole } from '../types';

export interface LoginPayload {
  email: string;
  password: string;
  role: UserRole;
}

export interface RegisterPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: Extract<UserRole, 'candidate' | 'hr_manager'>;
}

export interface BackendUserResponse {
  user_id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: 'bearer';
  user: BackendUserResponse;
}

export interface RegistrationStartResponse {
  verification_required: true;
  email: string;
  message: string;
}

const mapUser = (user: BackendUserResponse): User => ({
  userId: user.user_id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  isActive: user.is_active,
});

const mapAuthResponse = (response: AuthResponse) => ({
  user: mapUser(response.user),
  token: response.access_token,
});

export const authApi = {
  google: async (credential: string, role: 'candidate' | 'hr_manager', intent: 'login' | 'register', acceptTerms: boolean) => {
    const response = await api.post<AuthResponse>('/api/auth/google', { credential, role, intent, accept_terms: acceptTerms });
    return { ...response, data: mapAuthResponse(response.data) };
  },
  login: async (payload: LoginPayload) => {
    const response = await api.post<AuthResponse>('/api/auth/login', payload);
    return { ...response, data: mapAuthResponse(response.data) };
  },

  register: async (payload: RegisterPayload) => {
    return api.post<RegistrationStartResponse>('/api/auth/register', payload);
  },

  verifyRegistration: async (email: string, otp: string) => {
    const response = await api.post<AuthResponse>('/api/auth/verify-registration', { email, otp });
    return { ...response, data: mapAuthResponse(response.data) };
  },

  me: async () => {
    const response = await api.get<BackendUserResponse>('/api/auth/me');
    return { ...response, data: mapUser(response.data) };
  },

  changePassword: (currentPassword: string, newPassword: string) =>
    api.put<{ message: string }>('/api/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
    }),

  forgotPassword: (email: string) => api.post('/api/auth/forgot-password', { email }),

  verifyOTP: (email: string, otp: string) =>
    api.post<{ reset_token: string }>('/api/auth/verify-otp', { email, otp }),

  resetPassword: (resetToken: string, newPassword: string) =>
    api.post('/api/auth/reset-password', { reset_token: resetToken, new_password: newPassword }),

  logout: () => api.post('/api/auth/logout'),
};
