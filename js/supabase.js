/**
 * Meya Meya (مية مية) - Supabase Client
 * Initializes and exports the Supabase client instance
 */
import { getSupabaseUrl, getSupabaseAnonKey, validateConfig } from './config.js';

let supabaseClient = null;
let isConfigured = false;

/**
 * Initialize the Supabase client
 * Must be called after the Supabase CDN script loads
 */
function initSupabase() {
  isConfigured = validateConfig();
  
  if (!isConfigured) {
    console.warn('Supabase client not initialized - credentials missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in js/config.js or localStorage.');
    return null;
  }

  if (typeof window.supabase === 'undefined') {
    console.error('Supabase JS library not loaded. Make sure the CDN script is included.');
    return null;
  }

  const url = getSupabaseUrl();
  const key = getSupabaseAnonKey();

  supabaseClient = window.supabase.createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage,
    }
  });

  return supabaseClient;
}

/**
 * Get the Supabase client instance
 */
function getSupabase() {
  if (!supabaseClient && validateConfig()) {
    return initSupabase();
  }
  return supabaseClient;
}

/**
 * Check if Supabase is properly configured
 */
function isSupabaseConfigured() {
  return validateConfig();
}

export { initSupabase, getSupabase, isSupabaseConfigured };
