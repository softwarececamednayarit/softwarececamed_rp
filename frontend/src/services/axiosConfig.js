import axios from 'axios';

export const SESSION_REVALIDATE_EVENT = 'cecamed:revalidate-session';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  withCredentials: true,
  headers: { 'X-Cecamed-Request': '1' },
});

api.interceptors.response.use(
  response => response,
  error => {
    const code = error.response?.data?.code;
    if (code === 'SESSION_REQUIRED' && !error.config?.skipSessionRedirect) {
      window.location.replace('/');
    } else if (code === 'PASSWORD_CHANGE_REQUIRED' || code === 'PERMISSION_REQUIRED') {
      window.dispatchEvent(new Event(SESSION_REVALIDATE_EVENT));
    }
    return Promise.reject(error);
  }
);

export default api;
