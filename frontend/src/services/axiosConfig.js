import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  withCredentials: true,
  headers: { 'X-Cecamed-Request': '1' },
});

api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.data?.code === 'SESSION_REQUIRED' && !error.config?.skipSessionRedirect) {
      window.location.replace('/');
    }
    return Promise.reject(error);
  }
);

export default api;
