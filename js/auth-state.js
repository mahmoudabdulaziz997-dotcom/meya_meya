/**
 * Meya Meya (مية مية) - Authentication State Manager
 * Manages user sessions, auth state, and protected route logic
 */
import { getSupabase, isSupabaseConfigured } from './supabase.js';

// Auth state
let currentUser = null;
let currentSession = null;
let authListeners = [];
let isInitialized = false;
let isLoading = true;

/**
 * Initialize auth state - call after Supabase client is ready
 */
async function initAuthState() {
  const supabase = getSupabase();
  if (!supabase) {
    isLoading = false;
    isInitialized = true;
    notifyListeners();
    return;
  }

  try {
    // Get initial session
    const { data: { session }, error } = await supabase.auth.getSession();
    if (session) {
      currentSession = session;
      currentUser = session.user;
    }
  } catch (e) {
    console.error('Error getting initial session:', e);
  }

  isLoading = false;
  isInitialized = true;
  notifyListeners();

  // Listen for auth state changes
  supabase.auth.onAuthStateChange((event, session) => {
    console.log('Auth event:', event);
    
    currentSession = session;
    currentUser = session?.user || null;

    if (event === 'SIGNED_IN') {
      notifyListeners('SIGNED_IN');
    } else if (event === 'SIGNED_OUT') {
      notifyListeners('SIGNED_OUT');
    } else if (event === 'TOKEN_REFRESHED') {
      notifyListeners('TOKEN_REFRESHED');
    } else if (event === 'PASSWORD_RECOVERY') {
      notifyListeners('PASSWORD_RECOVERY');
    } else if (event === 'USER_UPDATED') {
      notifyListeners('USER_UPDATED');
    }
  });
}

/**
 * Subscribe to auth state changes
 * @param {Function} callback - (event, user, session) => void
 * @returns {Function} Unsubscribe function
 */
function onAuthChange(callback) {
  authListeners.push(callback);
  return () => {
    authListeners = authListeners.filter(fn => fn !== callback);
  };
}

/**
 * Notify all listeners of auth state changes
 */
function notifyListeners(event = 'STATE_CHANGE') {
  authListeners.forEach(fn => {
    try { fn(event, currentUser, currentSession); } catch (e) { console.error(e); }
  });
}

/**
 * Get the current authenticated user
 */
function getUser() {
  return currentUser;
}

/**
 * Get the current session
 */
function getSession() {
  return currentSession;
}

/**
 * Check if the user is authenticated
 */
function isAuthenticated() {
  return !!currentSession && !!currentUser;
}

/**
 * Check if auth state has been loaded
 */
function isAuthLoading() {
  return isLoading;
}

/**
 * Check if auth has been initialized
 */
function isAuthInitialized() {
  return isInitialized;
}

/**
 * Get user's display name from metadata
 */
function getUserDisplayName() {
  if (!currentUser) return '';
  return currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || '';
}

/**
 * Get user's role from metadata
 */
function getUserRole() {
  if (!currentUser) return null;
  return currentUser.user_metadata?.role || 'student';
}

/**
 * Check if current page is a protected route
 */
function isProtectedPage(page) {
  const protectedPages = [
    's_dash', 's_courses', 's_course', 's_hw', 's_exams',
    't_dash', 't_courses', 't_subs', 't_exams', 't_stu',
    'a_dash', 'a_teach', 'a_money', 'a_sup'
  ];
  return protectedPages.includes(page);
}

/**
 * Check if current page is an auth page (login/register)
 */
function isAuthPage(page) {
  const authPages = ['login', 'regS', 'regT', 'forgot', 'verify_email', 'reset_password', 'auth_callback'];
  return authPages.includes(page);
}

/**
 * Determine the appropriate redirect for a user based on role
 */
function getDashboardForRole(role) {
  switch (role) {
    case 'teacher': return 't_dash';
    case 'admin': return 'a_dash';
    case 'student':
    default: return 's_dash';
  }
}

export {
  initAuthState,
  onAuthChange,
  getUser,
  getSession,
  isAuthenticated,
  isAuthLoading,
  isAuthInitialized,
  getUserDisplayName,
  getUserRole,
  isProtectedPage,
  isAuthPage,
  getDashboardForRole
};
