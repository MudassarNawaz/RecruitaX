// src/api/auth.api.ts
import api from './axiosInstance';
import type { User } from '../types';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../config/firebase';

export interface LoginPayload { email: string; password: string; role: string; }
export interface RegisterPayload {
  name: string;
  email: string;
  phone?: string;
  password: string;
  role: string;
  cvFile?: File;
}

// Backend returns { access_token, token_type, user: { user_id, name, email, role, is_active, created_at } }
export interface BackendUserResponse {
  user_id: string;
  name: string;
  email: string;
  role: string;
  is_active: boolean;
  created_at: string;
}
export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: BackendUserResponse;
}

/** Map backend user shape to frontend User type */
const mapUser = (u: BackendUserResponse): User => ({
  userId: u.user_id,
  name: u.name,
  email: u.email,
  role: u.role as User['role'],
  isActive: u.is_active,
});

// --- Mock Database for Frontend-only Mode ---
const getDb = () => {
  const data = localStorage.getItem('mock_db_users');
  if (data) return JSON.parse(data);
  // Initialize with demo users
  const defaultUsers = [
    { user_id: 'demo-c1', name: 'Asad Asghar', email: 'candidate@demo.com', password: 'demo1234', role: 'candidate', is_active: true, created_at: new Date().toISOString() },
    { user_id: 'demo-h1', name: 'Mudassar Nawaz', email: 'hr@demo.com', password: 'demo1234', role: 'hr_manager', is_active: true, created_at: new Date().toISOString() },
    { user_id: 'demo-a1', name: 'Admin User', email: 'admin@demo.com', password: 'demo1234', role: 'admin', is_active: true, created_at: new Date().toISOString() }
  ];
  localStorage.setItem('mock_db_users', JSON.stringify(defaultUsers));
  return defaultUsers;
};
const saveDb = (users: any[]) => {
  localStorage.setItem('mock_db_users', JSON.stringify(users));
};
// ------------------------------------------

export const authApi = {
  login: async (payload: LoginPayload) => {
    return new Promise<{ data: { user: User; token: string } }>((resolve, reject) => {
      setTimeout(() => {
        const users = getDb();
        const user = users.find((u: any) => u.email === payload.email);

        if (!user) {
          return reject({ response: { status: 404, data: { message: 'No account found with this email. Please register first.' } } });
        }
        if (user.password !== payload.password) {
          return reject({ response: { status: 401, data: { message: 'Incorrect email or password. Please try again.' } } });
        }
        if (user.role !== payload.role) {
          return reject({ response: { status: 403, data: { message: `Account exists, but not for the ${payload.role} role.` } } });
        }

        resolve({
          data: {
            user: mapUser(user),
            token: `mock-jwt-token-${user.user_id}`
          }
        });
      }, 800); // simulate network latency
    });
  },

  register: async (payload: RegisterPayload) => {
    return new Promise<{ data: BackendUserResponse }>((resolve, reject) => {
      setTimeout(() => {
        const users = getDb();
        if (users.some((u: any) => u.email === payload.email)) {
          return reject({ response: { status: 409, data: { message: 'An account with this email already exists. Sign in instead.' } } });
        }

        const newUser: BackendUserResponse & { password: string } = {
          user_id: `user-${Date.now()}`,
          name: payload.name,
          email: payload.email,
          password: payload.password,
          role: payload.role,
          is_active: true,
          created_at: new Date().toISOString()
        };

        users.push(newUser);
        saveDb(users);

        resolve({ data: newUser });
      }, 800);
    });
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
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        const users = getDb();
        const email = resetToken.replace('mock-reset-token-', '');
        const userIndex = users.findIndex((u: any) => u.email === email);

        if (userIndex === -1) {
          return reject({ response: { status: 404, data: { detail: 'User not found.' } } });
        }

        if (users[userIndex].password === newPassword) {
          return reject({ response: { status: 400, data: { detail: 'New password cannot be the same as the old password.' } } });
        }

        // Update password
        users[userIndex].password = newPassword;
        saveDb(users);

        resolve({ data: { message: 'Password reset successfully' } });
      }, 600);
    });
  },

  logout: () => api.post('/api/auth/logout'),

  loginWithGoogle: async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const googleUser = result.user;

      const users = getDb();
      let user = users.find((u: any) => u.email === googleUser.email);

      // If user does not exist in mock DB, create a new "candidate" profile
      if (!user) {
        user = {
          user_id: googleUser.uid,
          name: googleUser.displayName || 'Google User',
          email: googleUser.email || '',
          password: 'google-oauth-placeholder',
          role: 'candidate', // default role
          is_active: true,
          created_at: new Date().toISOString()
        };
        users.push(user);
        saveDb(users);
      }

      return {
        data: {
          user: mapUser(user),
          token: `mock-jwt-token-${user.user_id}`
        }
      };
    } catch (error: any) {
      return Promise.reject({ response: { status: 400, data: { message: error.message || 'Google login failed.' } } });
    }
  },
};
