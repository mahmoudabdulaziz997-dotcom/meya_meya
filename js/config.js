/**
 * Meya Meya (مية مية) - Configuration
 * Supabase client configuration and Flask API setup
 */

// User Supabase Project Credentials
const DEFAULT_SUPABASE_URL = 'https://aiaidquebhettcqjrzlb.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_u_rVCjXIzKg5TsTEJN1acg_6MccRHh9';

// Flask Backend API Base URL
const DEFAULT_FLASK_API = 'http://localhost:5000/api';
const DEFAULT_MOBILE_LAN_IP = '10.0.0.104';

function getSupabaseUrl() {
  if (typeof window !== 'undefined') {
    if (window.__ENV__?.VITE_SUPABASE_URL) return window.__ENV__.VITE_SUPABASE_URL;
    const stored = localStorage.getItem('VITE_SUPABASE_URL');
    if (stored && stored.trim()) return stored.trim();
  }
  return DEFAULT_SUPABASE_URL;
}

function getSupabaseAnonKey() {
  if (typeof window !== 'undefined') {
    if (window.__ENV__?.VITE_SUPABASE_ANON_KEY) return window.__ENV__.VITE_SUPABASE_ANON_KEY;
    const stored = localStorage.getItem('VITE_SUPABASE_ANON_KEY');
    if (stored && stored.trim()) return stored.trim();
  }
  return DEFAULT_SUPABASE_ANON_KEY;
}

function getFlaskApiUrl() {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('FLASK_API_URL');
    if (stored && stored.trim()) return stored.trim();
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:5000/api`;
    }
  }
  return DEFAULT_FLASK_API;
}

function getEmailRedirectUrl() {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `${window.location.protocol}//${host}:5000/auth/confirmed`;
    }
  }
  return `http://${DEFAULT_MOBILE_LAN_IP}:5000/auth/confirmed`;
}

const SUPABASE_URL = getSupabaseUrl();
const SUPABASE_ANON_KEY = getSupabaseAnonKey();
const FLASK_API_URL = getFlaskApiUrl();
const EMAIL_REDIRECT_URL = getEmailRedirectUrl();

function validateConfig() {
  const url = getSupabaseUrl();
  const key = getSupabaseAnonKey();
  if (!url || !url.startsWith('http')) {
    return false;
  }
  if (!key || key.length < 15) {
    return false;
  }
  return true;
}

function saveCredentials(url, key, flaskUrl) {
  if (url) localStorage.setItem('VITE_SUPABASE_URL', url.trim());
  if (key) localStorage.setItem('VITE_SUPABASE_ANON_KEY', key.trim());
  if (flaskUrl) localStorage.setItem('FLASK_API_URL', flaskUrl.trim());
}

function clearCredentials() {
  localStorage.removeItem('VITE_SUPABASE_URL');
  localStorage.removeItem('VITE_SUPABASE_ANON_KEY');
  localStorage.removeItem('FLASK_API_URL');
}

const SITE_URL = typeof window !== 'undefined'
  ? window.location.origin + window.location.pathname.replace(/\/[^/]*$/, '/')
  : '';

export {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  FLASK_API_URL,
  EMAIL_REDIRECT_URL,
  getSupabaseUrl,
  getSupabaseAnonKey,
  getFlaskApiUrl,
  getEmailRedirectUrl,
  SITE_URL,
  validateConfig,
  saveCredentials,
  clearCredentials
};
