
// lib/axios/authenticatedAxios.ts (your existing file is CORRECT - no changes needed)
import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { supabase } from '@/lib/supabase/client';

const authenticatedAxios: AxiosInstance = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || '',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

authenticatedAxios.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      
      if (error) {
        console.error('Failed to get session:', error);
        return config;
      }

      if (session?.access_token) {
        config.headers.Authorization = `Bearer ${session.access_token}`;
      }
    } catch (error) {
      console.error('Error in request interceptor:', error);
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

authenticatedAxios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const { data: { session }, error: refreshError } = await supabase.auth.refreshSession();
        
        if (refreshError || !session) {
          console.error('Session refresh failed:', refreshError);
          window.location.href = '/login';
          return Promise.reject(error);
        }

        originalRequest.headers.Authorization = `Bearer ${session.access_token}`;
        return authenticatedAxios(originalRequest);
      } catch (refreshError) {
        console.error('Token refresh error:', refreshError);
        window.location.href = '/login';
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);

export default authenticatedAxios;