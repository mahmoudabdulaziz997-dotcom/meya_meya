/**
 * Meya Meya (مية مية) - Authentication Service
 * Handles all Supabase auth operations: signup, login, logout, password reset, email verification
 * Uses dynamic mobile-friendly email redirect URLs.
 */
import { getSupabase, isSupabaseConfigured } from './supabase.js';
import { SITE_URL, getEmailRedirectUrl, getFlaskApiUrl } from './config.js';

/**
 * Sign up a new user
 * @param {string} fullName - User's full name
 * @param {string} email - User's email
 * @param {string} password - User's password
 * @returns {Promise<{data: object|null, error: object|null}>}
 */
async function signUp(fullName, email, password) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();
  const redirectUrl = getEmailRedirectUrl();

  // 1. Attempt Flask Backend
  try {
    const flaskRes = await fetch(`${getFlaskApiUrl()}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: cleanName,
        email: cleanEmail,
        password,
        confirm_password: password
      })
    });
    const resData = await flaskRes.json().catch(() => ({}));
    if (flaskRes.status === 200 || flaskRes.status === 201) {
      return { data: resData, error: null };
    } else if (flaskRes.status === 409) {
      return { data: null, error: { message: 'EMAIL_ALREADY_REGISTERED', serverMsgAr: resData.message_ar, serverMsg: resData.message } };
    } else if (flaskRes.status === 400) {
      return { data: null, error: mapAuthError(resData) };
    }
  } catch (e) {
    // Flask offline, direct Supabase
  }

  // 2. Direct Supabase Fallback
  const supabase = getSupabase();
  if (!supabase) {
    return { data: null, error: { message: 'SUPABASE_NOT_CONFIGURED' } };
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: cleanName,
          role: 'student',
        },
        emailRedirectTo: redirectUrl,
      }
    });

    if (error) {
      return { data: null, error: mapAuthError(error) };
    }

    if (data.user && !data.session) {
      return { data: { user: data.user, needsVerification: true }, error: null };
    }

    return { data, error: null };
  } catch (e) {
    return { data: null, error: { message: 'NETWORK_ERROR', original: e } };
  }
}

/**
 * Sign in with email and password
 * @param {string} email - User's email
 * @param {string} password - User's password
 * @returns {Promise<{data: object|null, error: object|null}>}
 */
async function signIn(email, password) {
  const cleanEmail = email.trim().toLowerCase();

  // 1. Attempt Flask Backend
  try {
    const flaskRes = await fetch(`${getFlaskApiUrl()}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password })
    });
    const resData = await flaskRes.json().catch(() => ({}));
    if (flaskRes.status === 200) {
      return { data: resData, error: null };
    } else if (flaskRes.status === 401) {
      return { data: null, error: { message: 'INVALID_CREDENTIALS', serverMsgAr: resData.message_ar } };
    } else if (flaskRes.status === 403) {
      return { data: null, error: { message: 'EMAIL_NOT_VERIFIED', serverMsgAr: resData.message_ar } };
    }
  } catch (e) {}

  // 2. Direct Supabase Fallback
  const supabase = getSupabase();
  if (!supabase) {
    return { data: null, error: { message: 'SUPABASE_NOT_CONFIGURED' } };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      return { data: null, error: mapAuthError(error) };
    }

    return { data, error: null };
  } catch (e) {
    return { data: null, error: { message: 'NETWORK_ERROR', original: e } };
  }
}

/**
 * Sign out the current user
 * @returns {Promise<{error: object|null}>}
 */
async function signOut() {
  try {
    await fetch(`${getFlaskApiUrl()}/auth/logout`, { method: 'POST' });
  } catch (e) {}

  const supabase = getSupabase();
  if (!supabase) {
    return { error: null };
  }

  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      return { error: mapAuthError(error) };
    }
    return { error: null };
  } catch (e) {
    return { error: { message: 'NETWORK_ERROR', original: e } };
  }
}

/**
 * Send a password reset email
 * @param {string} email - User's email
 * @returns {Promise<{data: object|null, error: object|null}>}
 */
async function sendPasswordResetEmail(email) {
  const cleanEmail = email.trim().toLowerCase();

  try {
    const flaskRes = await fetch(`${getFlaskApiUrl()}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail })
    });
    if (flaskRes.status === 200) {
      return { data: await flaskRes.json(), error: null };
    }
  } catch (e) {}

  const supabase = getSupabase();
  if (!supabase) {
    return { data: null, error: { message: 'SUPABASE_NOT_CONFIGURED' } };
  }

  try {
    const { data, error } = await supabase.auth.resetPasswordForEmail(
      cleanEmail,
      {
        redirectTo: `${SITE_URL}meya-meya.html#reset_password`,
      }
    );

    if (error) {
      return { data: null, error: mapAuthError(error) };
    }

    return { data, error: null };
  } catch (e) {
    return { data: null, error: { message: 'NETWORK_ERROR', original: e } };
  }
}

/**
 * Update the user's password (after clicking reset link)
 * @param {string} newPassword - New password
 * @returns {Promise<{data: object|null, error: object|null}>}
 */
async function updatePassword(newPassword) {
  const supabase = getSupabase();
  if (!supabase) {
    return { data: null, error: { message: 'SUPABASE_NOT_CONFIGURED' } };
  }

  try {
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      return { data: null, error: mapAuthError(error) };
    }

    return { data, error: null };
  } catch (e) {
    return { data: null, error: { message: 'NETWORK_ERROR', original: e } };
  }
}

/**
 * Resend the verification email
 * @param {string} email - User's email
 * @returns {Promise<{data: object|null, error: object|null}>}
 */
async function resendVerificationEmail(email) {
  const cleanEmail = email.trim().toLowerCase();
  const redirectUrl = getEmailRedirectUrl();

  // 1. Attempt Flask Backend (with server-side cooldown)
  try {
    const flaskRes = await fetch(`${getFlaskApiUrl()}/auth/resend-verification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail })
    });

    const resData = await flaskRes.json().catch(() => ({}));
    if (flaskRes.status === 200) {
      return { data: resData, error: null };
    } else {
      return { data: null, error: mapAuthError(resData) };
    }
  } catch (e) {}

  // 2. Direct Supabase Fallback
  const supabase = getSupabase();
  if (!supabase) {
    return { data: null, error: { message: 'SUPABASE_NOT_CONFIGURED' } };
  }

  try {
    const { data, error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: {
        emailRedirectTo: redirectUrl,
      }
    });

    if (error) {
      return { data: null, error: mapAuthError(error) };
    }

    return { data, error: null };
  } catch (e) {
    return { data: null, error: { message: 'NETWORK_ERROR', original: e } };
  }
}

/**
 * Get the current user with server validation
 * @returns {Promise<{user: object|null, error: object|null}>}
 */
async function getCurrentUser() {
  const supabase = getSupabase();
  if (!supabase) {
    return { user: null, error: { message: 'SUPABASE_NOT_CONFIGURED' } };
  }

  try {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) {
      return { user: null, error: mapAuthError(error) };
    }
    return { user, error: null };
  } catch (e) {
    return { user: null, error: { message: 'NETWORK_ERROR', original: e } };
  }
}

/**
 * Map Supabase auth errors to our error codes
 */
function mapAuthError(error) {
  const msg = error?.message || error?.error || '';
  const status = error?.status;

  if (msg.includes('COOLDOWN_ACTIVE') || error?.error === 'COOLDOWN_ACTIVE') {
    return { message: 'COOLDOWN_ACTIVE', serverMsg: error.message, serverMsgAr: error.message_ar, remaining: error.remaining_seconds };
  }
  if (msg.includes('RATE_LIMIT_EXCEEDED') || msg.includes('rate limit') || msg.includes('over_email_send_rate_limit') || status === 429) {
    return { message: 'TOO_MANY_REQUESTS', serverMsg: error.message, serverMsgAr: error.message_ar, remaining: error.remaining_seconds || 60 };
  }
  if (msg.includes('ALREADY_CONFIRMED') || msg.includes('already confirmed')) {
    return { message: 'ALREADY_CONFIRMED', serverMsg: error.message, serverMsgAr: error.message_ar };
  }
  if (msg.includes('Invalid login credentials') || msg.includes('invalid_credentials')) {
    return { message: 'INVALID_CREDENTIALS', original: error };
  }
  if (msg.includes('Email not confirmed') || msg.includes('email_not_confirmed')) {
    return { message: 'EMAIL_NOT_VERIFIED', original: error };
  }
  if (msg.includes('User already registered') || msg.includes('already been registered') || msg.includes('already_exists')) {
    return { message: 'EMAIL_ALREADY_REGISTERED', original: error };
  }
  if (msg.includes('network') || msg.includes('fetch') || msg.includes('Failed to fetch')) {
    return { message: 'NETWORK_ERROR', original: error };
  }
  if (msg.includes('session') || msg.includes('expired') || msg.includes('refresh_token')) {
    return { message: 'SESSION_EXPIRED', original: error };
  }

  return { message: 'UNKNOWN_ERROR', original: error };
}

/**
 * Get a user-friendly error message based on error code
 * @param {string} errorCode - Error code from mapAuthError
 * @param {string} lang - Language ('ar' or 'en')
 * @returns {string}
 */
function getErrorMessage(errorCode, lang) {
  const messages = {
    SUPABASE_NOT_CONFIGURED: [
      'لم يتم تكوين الاتصال بقاعدة البيانات. يرجى إعداد بيانات Supabase في ملف config.js',
      'Database connection not configured. Please set up Supabase credentials in config.js'
    ],
    INVALID_CREDENTIALS: [
      'البريد الإلكتروني أو كلمة المرور غير صحيحة',
      'Invalid email or password'
    ],
    EMAIL_NOT_VERIFIED: [
      'لم يتم تأكيد بريدك الإلكتروني بعد. يرجى تأكيده أولاً.',
      'Your email has not been verified yet. Please verify it first.'
    ],
    EMAIL_ALREADY_REGISTERED: [
      'هذا البريد الإلكتروني مسجل بالفعل',
      'This email is already registered'
    ],
    TOO_MANY_REQUESTS: [
      'تم تجاوز الحد المسموح لإرسال الرسائل. يرجى الانتظار دقيقة كاملة.',
      'Rate limit exceeded. Please wait a minute before trying again.'
    ],
    COOLDOWN_ACTIVE: [
      'يرجى الانتظار حتى انتهاء العد التنازلي قبل إعادة إرسال الرابط.',
      'Please wait until the cooldown timer ends before resending.'
    ],
    ALREADY_CONFIRMED: [
      'تم تأكيد هذا البريد الإلكتروني بالفعل! يمكنك تسجيل الدخول مباشرة.',
      'This email is already verified. You can sign in directly.'
    ],
    NETWORK_ERROR: [
      'خطأ في الاتصال. يرجى التحقق من اتصالك بالإنترنت.',
      'Connection error. Please check your internet connection.'
    ],
    SESSION_EXPIRED: [
      'انتهت جلستك. يرجى تسجيل الدخول مرة أخرى.',
      'Your session has expired. Please sign in again.'
    ],
    UNKNOWN_ERROR: [
      'حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.',
      'An unexpected error occurred. Please try again.'
    ],
  };

  const entry = messages[errorCode] || messages.UNKNOWN_ERROR;
  return lang === 'ar' ? entry[0] : entry[1];
}

export {
  signUp,
  signIn,
  signOut,
  sendPasswordResetEmail,
  updatePassword,
  resendVerificationEmail,
  getCurrentUser,
  getErrorMessage,
  mapAuthError
};
