// src/api/axiosInstance.ts
import axios from 'axios';
import { useAuthStore } from '../store/authStore';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// These requests establish or recover access. They must not inherit a stale
// bearer token, and an expected 401 (for example, a wrong login password) must
// be delivered to the page so it can show its validation message.
const isPublicAuthRequest = (url: string | undefined) => {
  const path = url?.split('?')[0] || '';
  return [
    '/api/auth/login',
    '/api/auth/google',
    '/api/auth/register',
    '/api/auth/verify-registration',
    '/api/auth/forgot-password',
    '/api/auth/verify-otp',
    '/api/auth/reset-password',
  ].includes(path);
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

// Request interceptor: attach JWT token
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token && !isPublicAuthRequest(config.url)) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: handle 401 unauthorized
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A bad password/code is an expected public-auth response, not an expired
    // session. Redirecting here used to reload Login before it could show the
    // backend's “Incorrect email or password” message.
    if (error.response?.status === 401 && !isPublicAuthRequest(error.config?.url)) {
      useAuthStore.getState().logout();
      if (window.location.pathname !== '/login') window.location.assign('/login');
    }
    return Promise.reject(error);
  }
);

export default api;
