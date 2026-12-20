/**
 * Meya Meya (مية مية) - Unified Auth & Flask API Integration Bundle
 * Exposes window.MeyaAuth with Flask backend API integration, dynamic mobile redirect URLs,
 * and persistent resend cooldown tracking.
 */
(function() {
  'use strict';

  // ==========================================
  // 1. CONFIGURATION
  // ==========================================
  const DEFAULT_SUPABASE_URL = 'https://aiaidquebhettcqjrzlb.supabase.co';
  const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_u_rVCjXIzKg5TsTEJN1acg_6MccRHh9';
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
      if (window.__ENV__?.VITE_API_URL) return window.__ENV__.VITE_API_URL.replace(/\/$/, '');
      const configuredApi = localStorage.getItem('VITE_API_URL');
      if (configuredApi && configuredApi.trim()) return configuredApi.trim().replace(/\/$/, '');
      const stored = localStorage.getItem('FLASK_API_URL');
      if (stored && stored.trim()) return stored.trim();
      if (window.location.protocol.startsWith('http') && window.location.port === '5001') {
        return `${window.location.origin}/api`;
      }
      if (window.location.protocol.startsWith('http') && !['localhost', '127.0.0.1'].includes(window.location.hostname) && !['5173', '5500'].includes(window.location.port)) {
        return `${window.location.origin}/api`;
      }
      // If page is accessed via LAN IP on mobile (e.g. 10.0.0.104:5173), adapt Flask API to that IP
      const host = window.location.hostname;
      if (host && host !== 'localhost' && host !== '127.0.0.1') {
        return `http://${host}:5000/api`;
      }
    }
    return DEFAULT_FLASK_API;
  }

  function getMobileFriendlyRedirectUrl() {
    if (typeof window !== 'undefined') {
      if (window.location.protocol.startsWith('http') && window.location.port === '5001') {
        return `${window.location.origin}/auth/confirmed`;
      }
      const host = window.location.hostname;
      // If currently on LAN or custom domain
      if (host && host !== 'localhost' && host !== '127.0.0.1') {
        return `${window.location.protocol}//${host}:5000/auth/confirmed`;
      }
    }
    // Default to LAN IP so confirmation link works when opened on Android phones
    return `http://${DEFAULT_MOBILE_LAN_IP}:5000/auth/confirmed`;
  }

  function validateConfig() {
    const url = getSupabaseUrl();
    const key = getSupabaseAnonKey();
    if (!url || !url.startsWith('http')) return false;
    if (!key || key.length < 15) return false;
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

  let isFlaskBackendAlive = false;
  async function checkFlaskHealth() {
    try {
      const res = await fetch(`${getFlaskApiUrl()}/health`, { method: 'GET' });
      if (res.ok) {
        const data = await res.json();
        isFlaskBackendAlive = true;
        return { ok: true, data };
      }
    } catch (e) {
      isFlaskBackendAlive = false;
    }
    return { ok: false };
  }

  // ==========================================
  // 2. SUPABASE CLIENT
  // ==========================================
  let supabaseClient = null;

  function initSupabase() {
    if (!validateConfig()) return null;
    if (typeof window.supabase === 'undefined') {
      console.warn('Supabase JS library not loaded from CDN yet.');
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

  function getSupabase() {
    if (!supabaseClient && validateConfig()) {
      return initSupabase();
    }
    return supabaseClient;
  }

  function isSupabaseConfigured() {
    return validateConfig();
  }

  // ==========================================
  // 3. I18N / TRANSLATIONS
  // ==========================================
  const AUTH_TRANSLATIONS = {
    teacherApprovalRequired: ['يلزم كود تسجيل المدرس الخاص.', 'A valid teacher signup code is required.'],
    accountType: ['نوع الحساب', 'Account Type'],
    studentAccount: ['طالب', 'Student'],
    teacherAccount: ['مدرس', 'Teacher'],
    guardianName: ['اسم ولي الأمر', 'Guardian Name'],
    guardianEmail: ['بريد ولي الأمر', 'Guardian Email'],
    guardianPhone: ['هاتف ولي الأمر', 'Guardian Phone'],
    teacherCode: ['كود تسجيل المدرس', 'Teacher Signup Code'],
    signUp: ['إنشاء حساب', 'Sign Up'],
    signUpTitle: ['إنشاء حساب جديد', 'Create New Account'],
    fullName: ['الاسم الكامل', 'Full Name'],
    emailAddress: ['البريد الإلكتروني', 'Email Address'],
    password: ['كلمة المرور', 'Password'],
    confirmPassword: ['تأكيد كلمة المرور', 'Confirm Password'],
    showPassword: ['إظهار', 'Show'],
    hidePassword: ['إخفاء', 'Hide'],
    alreadyHaveAccount: ['لديك حساب بالفعل؟', 'Already have an account?'],
    signIn: ['تسجيل الدخول', 'Sign In'],
    createAccount: ['إنشاء الحساب', 'Create Account'],
    creatingAccount: ['جاري إنشاء الحساب...', 'Creating account...'],
    loginTitle: ['تسجيل الدخول', 'Sign In'],
    loginButton: ['تسجيل الدخول', 'Sign In'],
    loggingIn: ['جاري تسجيل الدخول...', 'Signing in...'],
    noAccount: ['ليس لديك حساب؟', "Don't have an account?"],
    forgotPassword: ['نسيت كلمة المرور؟', 'Forgot password?'],
    rememberMe: ['تذكرني', 'Remember me'],
    verifyEmailTitle: ['تأكيد البريد الإلكتروني', 'Verify Your Email'],
    verifyEmailMessage: ['لقد أرسلنا رابط تأكيد إلى بريدك الإلكتروني. يمكنك الضغط عليه من الكمبيوتر أو الهاتف لتفعيل حسابك.', 'We sent a verification link to your email address. You can click it from desktop or mobile to activate your account.'],
    checkSpam: ['إذا لم تجد الرسالة، تحقق من مجلد الرسائل غير المرغوب فيها (Spam).', "If you don't see the email, check your spam/junk folder."],
    resendEmail: ['إعادة إرسال رابط التأكيد', 'Resend Verification Email'],
    resendingEmail: ['جاري إعادة الإرسال...', 'Resending...'],
    resendSuccess: ['تم إعادة إرسال رابط التأكيد بنجاح! تفقد بريدك الإلكتروني.', 'Verification email resent successfully! Please check your inbox.'],
    resendCooldown: ['يمكنك إعادة الإرسال بعد', 'You can resend after'],
    seconds: ['ثانية', 'seconds'],
    emailVerified: ['تم تأكيد بريدك الإلكتروني بنجاح!', 'Your email has been verified successfully!'],
    emailVerifiedMessage: ['يمكنك الآن تسجيل الدخول إلى حسابك ومتابعة دراستك.', 'You can now sign in to your account and continue learning.'],
    verificationFailed: ['فشل تأكيد البريد الإلكتروني', 'Email Verification Failed'],
    verificationExpired: ['رابط التأكيد منتهي الصلاحية أو غير صالح. يرجى طلب رابط جديد.', 'The verification link has expired or is invalid. Please request a new one.'],
    goToLogin: ['الذهاب لتسجيل الدخول', 'Go to Sign In'],
    forgotPasswordTitle: ['نسيت كلمة المرور', 'Forgot Password'],
    forgotPasswordMessage: ['أدخل بريدك الإلكتروني وسنرسل لك رابط استعادة كلمة المرور.', 'Enter your email and we will send you a password reset link.'],
    sendResetLink: ['إرسال رابط الاستعادة', 'Send Reset Link'],
    sendingResetLink: ['جاري الإرسال...', 'Sending...'],
    resetLinkSent: ['تم إرسال رابط استعادة كلمة المرور!', 'Password reset link sent!'],
    resetLinkSentMessage: ['تحقق من بريدك الإلكتروني واتبع الرابط لإعادة تعيين كلمة المرور.', 'Check your email and follow the link to reset your password.'],
    backToLogin: ['العودة لتسجيل الدخول', 'Back to Sign In'],
    resetPasswordTitle: ['إعادة تعيين كلمة المرور', 'Reset Password'],
    newPassword: ['كلمة المرور الجديدة', 'New Password'],
    confirmNewPassword: ['تأكيد كلمة المرور الجديدة', 'Confirm New Password'],
    resetPassword: ['إعادة تعيين كلمة المرور', 'Reset Password'],
    resettingPassword: ['جاري إعادة التعيين...', 'Resetting...'],
    passwordResetSuccess: ['تم تغيير كلمة المرور بنجاح!', 'Password changed successfully!'],
    passwordResetSuccessMessage: ['يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.', 'You can now sign in with your new password.'],
    resetLinkExpired: ['رابط استعادة كلمة المرور منتهي الصلاحية أو غير صالح.', 'The password reset link has expired or is invalid.'],
    fieldRequired: ['هذا الحقل مطلوب', 'This field is required'],
    invalidEmail: ['يرجى إدخال بريد إلكتروني صالح', 'Please enter a valid email address'],
    passwordTooShort: ['كلمة المرور يجب أن تكون 8 أحرف على الأقل', 'Password must be at least 8 characters'],
    passwordNeedsUppercase: ['كلمة المرور يجب أن تحتوي على حرف كبير واحد على الأقل', 'Password must contain at least one uppercase letter'],
    passwordNeedsLowercase: ['كلمة المرور يجب أن تحتوي على حرف صغير واحد على الأقل', 'Password must contain at least one lowercase letter'],
    passwordNeedsNumber: ['كلمة المرور يجب أن تحتوي على رقم واحد على الأقل', 'Password must contain at least one number'],
    passwordsMismatch: ['كلمتا المرور غير متطابقتين', 'Passwords do not match'],
    nameTooShort: ['الاسم يجب أن يكون 3 أحرف على الأقل', 'Name must be at least 3 characters'],
    authError: ['حدث خطأ في المصادقة', 'Authentication error occurred'],
    networkError: ['خطأ في الاتصال بالخادم. يرجى التحقق من اتصالك بالإنترنت.', 'Connection error. Please check your internet connection.'],
    invalidCredentials: ['البريد الإلكتروني أو كلمة المرور غير صحيحة', 'Invalid email or password'],
    emailNotVerified: ['لم يتم تأكيد بريدك الإلكتروني بعد. يرجى فحص بريدك والتأكيد أولاً.', 'Your email has not been verified yet. Please check your inbox and verify it first.'],
    emailAlreadyRegistered: ['هذا البريد الإلكتروني مسجل بالفعل. يمكنك تسجيل الدخول مباشرة.', 'This email is already registered. You can log in directly.'],
    tooManyRequests: ['تم تجاوز الحد المسموح لإرسال الرسائل. يرجى الانتظار دقيقة كاملة.', 'Rate limit exceeded. Please wait a full minute before trying again.'],
    cooldownActive: ['يرجى الانتظار حتى انتهاء العد التنازلي قبل إعادة الإرسال.', 'Please wait until the cooldown timer ends before resending.'],
    alreadyConfirmed: ['تم تأكيد هذا البريد الإلكتروني بالفعل! يمكنك تسجيل الدخول مباشرة.', 'This email is already verified. You can sign in directly.'],
    sessionExpired: ['انتهت جلستك. يرجى تسجيل الدخول مجدداً.', 'Your session has expired. Please sign in again.'],
    unknownError: ['حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.', 'An unexpected error occurred. Please try again.'],
    supabaseNotConfigured: ['لم يتم تكوين الاتصال بقاعدة بيانات Supabase. اضغط ⚙️ بالأعلى لإدخال المفاتيح.', 'Supabase connection not configured. Click ⚙️ above to enter your project keys.'],
    loading: ['جاري التحميل...', 'Loading...'],
    success: ['تم بنجاح', 'Success'],
    error: ['خطأ', 'Error'],
    close: ['إغلاق', 'Close'],
  };

  function authT(key, lang) {
    const entry = AUTH_TRANSLATIONS[key];
    if (!entry) return key;
    return lang === 'ar' ? entry[0] : entry[1];
  }

  // ==========================================
  // 4. VALIDATORS
  // ==========================================
  function validateEmail(email) {
    if (!email || !email.trim()) return 'fieldRequired';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) return 'invalidEmail';
    return null;
  }

  function validatePassword(password) {
    if (!password) return 'fieldRequired';
    if (password.length < 8) return 'passwordTooShort';
    if (!/[A-Z]/.test(password)) return 'passwordNeedsUppercase';
    if (!/[a-z]/.test(password)) return 'passwordNeedsLowercase';
    if (!/[0-9]/.test(password)) return 'passwordNeedsNumber';
    return null;
  }

  function validatePasswordMatch(password, confirmPassword) {
    if (!confirmPassword) return 'fieldRequired';
    if (password !== confirmPassword) return 'passwordsMismatch';
    return null;
  }

  function validateName(name) {
    if (!name || !name.trim()) return 'fieldRequired';
    if (name.trim().length < 3) return 'nameTooShort';
    return null;
  }

  function validateSignUpForm(fields) {
    const errors = {};
    const nameErr = validateName(fields.fullName);
    if (nameErr) errors.fullName = nameErr;

    const emailErr = validateEmail(fields.email);
    if (emailErr) errors.email = emailErr;

    const passErr = validatePassword(fields.password);
    if (passErr) errors.password = passErr;

    const matchErr = validatePasswordMatch(fields.password, fields.confirmPassword);
    if (matchErr) errors.confirmPassword = matchErr;

    return { valid: Object.keys(errors).length === 0, errors };
  }

  function validateLoginForm(fields) {
    const errors = {};
    const emailErr = validateEmail(fields.email);
    if (emailErr) errors.email = emailErr;
    if (!fields.password) errors.password = 'fieldRequired';
    return { valid: Object.keys(errors).length === 0, errors };
  }

  function validateForgotForm(fields) {
    const errors = {};
    const emailErr = validateEmail(fields.email);
    if (emailErr) errors.email = emailErr;
    return { valid: Object.keys(errors).length === 0, errors };
  }

  function validateResetForm(fields) {
    const errors = {};
    const passErr = validatePassword(fields.password);
    if (passErr) errors.password = passErr;
    const matchErr = validatePasswordMatch(fields.password, fields.confirmPassword);
    if (matchErr) errors.confirmPassword = matchErr;
    return { valid: Object.keys(errors).length === 0, errors };
  }

  // ==========================================
  // 5. AUTH SERVICE (Flask Backend with Supabase Fallback)
  // ==========================================
  function mapAuthError(error) {
    const msg = error?.message || error?.error || '';
    if (msg.includes('COOLDOWN_ACTIVE') || error?.error === 'COOLDOWN_ACTIVE') {
      return { message: 'cooldownActive', serverMsg: error.message, serverMsgAr: error.message_ar, remaining: error.remaining_seconds };
    }
    if (msg.includes('RATE_LIMIT_EXCEEDED') || msg.includes('rate limit') || msg.includes('over_email_send_rate_limit')) {
      return { message: 'tooManyRequests', serverMsg: error.message, serverMsgAr: error.message_ar, remaining: error.remaining_seconds || 60 };
    }
    if (msg.includes('ALREADY_CONFIRMED') || msg.includes('already confirmed')) {
      return { message: 'alreadyConfirmed', serverMsg: error.message, serverMsgAr: error.message_ar };
    }
    if (msg.includes('TEACHER_APPROVAL_REQUIRED') || msg.includes('teacher signup code')) {
      return { message: 'teacherApprovalRequired', serverMsg: error.message, serverMsgAr: error.message_ar };
    }
    if (msg.includes('Invalid login credentials') || msg.includes('invalid_credentials') || msg.includes('INVALID_CREDENTIALS')) {
      return { message: 'invalidCredentials', original: error };
    }
    if (msg.includes('Email not confirmed') || msg.includes('email_not_confirmed') || msg.includes('EMAIL_NOT_VERIFIED')) {
      return { message: 'emailNotVerified', original: error };
    }
    if (msg.includes('already registered') || msg.includes('already been registered') || msg.includes('already_exists') || msg.includes('EMAIL_ALREADY_REGISTERED')) {
      return { message: 'emailAlreadyRegistered', original: error };
    }
    if (msg.includes('network') || msg.includes('fetch') || msg.includes('Failed to fetch')) {
      return { message: 'networkError', original: error };
    }
    if (msg.includes('session') || msg.includes('expired') || msg.includes('refresh_token')) {
      return { message: 'sessionExpired', original: error };
    }
    return { message: 'unknownError', original: error };
  }

  function getErrorMessage(errorKey, lang, errorObj) {
    if (errorObj?.serverMsgAr && lang === 'ar') return errorObj.serverMsgAr;
    if (errorObj?.serverMsg && lang === 'en') return errorObj.serverMsg;
    return authT(errorKey, lang);
  }

  async function signUp(fullName, email, password, role = 'student', profile = {}) {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    // 1. Attempt Flask Backend API
    try {
      const flaskRes = await fetch(`${getFlaskApiUrl()}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: cleanName,
          email: cleanEmail,
          password: password,
          confirm_password: password,
          role: role,
          guardian_name: profile.guardianName || '',
          guardian_email: profile.guardianEmail || '',
          guardian_phone: profile.guardianPhone || '',
          teacher_code: profile.teacherCode || ''
        })
      });

      const resData = await flaskRes.json().catch(() => ({}));

      if (flaskRes.status === 200 || flaskRes.status === 201) {
        return { data: resData, error: null };
      } else if (flaskRes.status === 409) {
        return { data: null, error: { message: 'emailAlreadyRegistered', serverMsgAr: resData.message_ar, serverMsg: resData.message } };
      } else if (flaskRes.status === 400) {
        return { data: null, error: mapAuthError(resData) };
      }
    } catch (flaskErr) {
      console.log('Flask backend endpoint not reachable, using direct Supabase client fallback...');
    }

    // 2. Direct Supabase Fallback (uses mobile-friendly redirect URL)
    const supabase = getSupabase();
    if (!supabase) return { data: null, error: { message: 'supabaseNotConfigured' } };

    const redirectUrl = getMobileFriendlyRedirectUrl();

    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName,
            // Direct fallback is intentionally student-only. Teacher accounts must
            // pass the server-side teacher signup code through Flask.
            role: 'student',
            requested_role: role,
            guardian_name: profile.guardianName || '',
            guardian_email: profile.guardianEmail || '',
            guardian_phone: profile.guardianPhone || '',
          },
          emailRedirectTo: redirectUrl,
        }
      });

      if (error) return { data: null, error: mapAuthError(error) };
      if (data.user && !data.session) {
        return { data: { user: data.user, needs_verification: true }, error: null };
      }
      return { data, error: null };
    } catch (e) {
      return { data: null, error: { message: 'networkError', original: e } };
    }
  }

  async function signIn(email, password) {
    const cleanEmail = email.trim().toLowerCase();

    // 1. Attempt Flask Backend API
    try {
      const flaskRes = await fetch(`${getFlaskApiUrl()}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: password })
      });

      const resData = await flaskRes.json().catch(() => ({}));

      if (flaskRes.status === 200) {
        if (resData.session?.access_token && typeof window.supabase !== 'undefined') {
          const sb = getSupabase();
          if (sb) {
            try {
              await sb.auth.setSession({
                access_token: resData.session.access_token,
                refresh_token: resData.session.refresh_token
              });
            } catch (e) {}
          }
        }
        return { data: resData, error: null };
      } else if (flaskRes.status === 401) {
        return { data: null, error: { message: 'invalidCredentials', serverMsgAr: resData.message_ar, serverMsg: resData.message } };
      } else if (flaskRes.status === 403) {
        return { data: null, error: { message: 'emailNotVerified', serverMsgAr: resData.message_ar, serverMsg: resData.message } };
      }
    } catch (flaskErr) {
      console.log('Flask backend endpoint not reachable, using direct Supabase client fallback...');
    }

    // 2. Direct Supabase Fallback
    const supabase = getSupabase();
    if (!supabase) return { data: null, error: { message: 'supabaseNotConfigured' } };

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) return { data: null, error: mapAuthError(error) };
      return { data, error: null };
    } catch (e) {
      return { data: null, error: { message: 'networkError', original: e } };
    }
  }

  async function signOut() {
    try {
      await fetch(`${getFlaskApiUrl()}/auth/logout`, { method: 'POST' });
    } catch (e) {}

    const supabase = getSupabase();
    if (!supabase) return { error: null };
    try {
      const { error } = await supabase.auth.signOut();
      if (error) return { error: mapAuthError(error) };
      return { error: null };
    } catch (e) {
      return { error: { message: 'networkError', original: e } };
    }
  }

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
    if (!supabase) return { data: null, error: { message: 'supabaseNotConfigured' } };

    try {
      const { data, error } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        {
          redirectTo: `${window.location.origin}/meya-meya.html#reset_password`,
        }
      );
      if (error) return { data: null, error: mapAuthError(error) };
      return { data, error: null };
    } catch (e) {
      return { data: null, error: { message: 'networkError', original: e } };
    }
  }

  async function updatePassword(newPassword) {
    const supabase = getSupabase();
    if (!supabase) return { data: null, error: { message: 'supabaseNotConfigured' } };

    try {
      const { data, error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) return { data: null, error: mapAuthError(error) };
      return { data, error: null };
    } catch (e) {
      return { data: null, error: { message: 'networkError', original: e } };
    }
  }

  async function resendVerificationEmail(email) {
    const cleanEmail = email.trim().toLowerCase();

    // 1. Attempt Flask Backend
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
        // Flask returned an explicit status (429 cooldown/rate limit or 400 error)
        return { data: null, error: mapAuthError(resData) };
      }
    } catch (flaskErr) {
      console.log('Flask backend endpoint not reachable, trying direct Supabase fallback...');
    }

    // 2. Direct Supabase Fallback
    const supabase = getSupabase();
    if (!supabase) return { data: null, error: { message: 'supabaseNotConfigured' } };

    const redirectUrl = getMobileFriendlyRedirectUrl();

    try {
      const { data, error } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: {
          emailRedirectTo: redirectUrl,
        }
      });
      if (error) return { data: null, error: mapAuthError(error) };
      return { data, error: null };
    } catch (e) {
      return { data: null, error: { message: 'networkError', original: e } };
    }
  }

  // ==========================================
  // 6. AUTH STATE
  // ==========================================
  let currentUser = null;
  let currentSession = null;
  let authListeners = [];
  let isInitialized = false;
  let isLoading = true;

  async function initAuthState() {
    const supabase = getSupabase();
    if (!supabase) {
      isLoading = false;
      isInitialized = true;
      notifyListeners();
      return;
    }

    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (session) {
        currentSession = session;
        currentUser = session.user;
      }
    } catch (e) {
      console.error('Error reading session:', e);
    }

    isLoading = false;
    isInitialized = true;
    notifyListeners();

    supabase.auth.onAuthStateChange((event, session) => {
      console.log('Supabase Auth Event:', event);
      currentSession = session;
      currentUser = session?.user || null;
      notifyListeners(event);
    });
  }

  function onAuthChange(callback) {
    authListeners.push(callback);
    return () => {
      authListeners = authListeners.filter(fn => fn !== callback);
    };
  }

  function notifyListeners(event = 'STATE_CHANGE') {
    authListeners.forEach(fn => {
      try { fn(event, currentUser, currentSession); } catch (e) { console.error(e); }
    });
  }

  function getUser() { return currentUser; }
  function getSession() { return currentSession; }
  function isAuthenticated() { return !!currentSession && !!currentUser; }
  function isAuthLoading() { return isLoading; }
  function isAuthInitialized() { return isInitialized; }

  function getUserDisplayName() {
    if (!currentUser) return '';
    return currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || '';
  }

  function getUserRole() {
    if (!currentUser) return null;
    return currentUser.user_metadata?.role || 'student';
  }

  function isProtectedPage(page) {
    const protectedPages = [
      's_dash', 's_courses', 's_course', 's_hw', 's_exams',
      't_dash', 't_courses', 't_subs', 't_exams', 't_stu',
      'a_dash', 'a_teach', 'a_money', 'a_sup'
    ];
    return protectedPages.includes(page);
  }

  function isAuthPage(page) {
    const authPages = ['login', 'regS', 'regT', 'forgot', 'verify_email', 'reset_password', 'auth_callback', 'email_verified', 'email_verification_failed'];
    return authPages.includes(page);
  }

  function getDashboardForRole(role) {
    switch (role) {
      case 'teacher': return 't_dash';
      case 'admin': return 'a_dash';
      case 'student':
      default: return 's_dash';
    }
  }

  // ==========================================
  // 7. AUTH PAGES & UI
  // ==========================================
  const formState = {
    signup: { fullName: '', email: '', password: '', confirmPassword: '', role: 'student', guardianName: '', guardianEmail: '', guardianPhone: '', teacherCode: '', showPassword: false, showConfirm: false },
    login: { email: '', password: '', showPassword: false, rememberMe: false },
    forgot: { email: '' },
    reset: { password: '', confirmPassword: '', showPassword: false, showConfirm: false },
    errors: {},
    globalError: '',
    globalSuccess: '',
    isSubmitting: false,
    resendCooldown: 0,
    verifyEmail: '',
  };

  let resendTimer = null;

  function clearForm(formName) {
    if (formName === 'signup') {
      formState.signup = { fullName: '', email: '', password: '', confirmPassword: '', role: 'student', guardianName: '', guardianEmail: '', guardianPhone: '', teacherCode: '', showPassword: false, showConfirm: false };
    } else if (formName === 'login') {
      formState.login = { email: '', password: '', showPassword: false, rememberMe: false };
    } else if (formName === 'forgot') {
      formState.forgot = { email: '' };
    } else if (formName === 'reset') {
      formState.reset = { password: '', confirmPassword: '', showPassword: false, showConfirm: false };
    }
    formState.errors = {};
    formState.globalError = '';
    formState.globalSuccess = '';
    formState.isSubmitting = false;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function alertBox(message, type, lang) {
    if (!message) return '';
    const icon = type === 'error' ? '⚠️' : type === 'success' ? '✅' : 'ℹ️';
    return `<div class="auth-alert auth-alert-${type}" role="alert">${icon} ${message}</div>`;
  }

  function configWarning(lang) {
    if (isSupabaseConfigured()) return '';
    return alertBox(authT('supabaseNotConfigured', lang), 'error', lang);
  }

  function inputField(id, label, type, value, error, lang, options = {}) {
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    const hasError = !!error;
    const showToggle = options.showToggle != null;
    const toggleId = options.toggleId || '';
    const isPassword = type === 'password' || (type === 'text' && showToggle);

    const toggleBtn = showToggle
      ? `<button type="button" class="auth-toggle-pw" onclick="window._authTogglePassword('${toggleId}')" aria-label="${options.isVisible ? authT('hidePassword', lang) : authT('showPassword', lang)}">${options.isVisible ? '🙈' : '👁️'}</button>`
      : '';

    return `
      <div class="auth-field${hasError ? ' has-error' : ''}">
        <label for="${id}">${label}</label>
        <div class="auth-input-wrap">
          <input
            id="${id}"
            type="${type}"
            value="${escapeHtml(value)}"
            oninput="window._authInput('${id}', this.value)"
            class="${hasError ? 'error' : ''}"
            autocomplete="${options.autocomplete || 'off'}"
            dir="${type === 'password' || isPassword ? 'ltr' : dir}"
            ${options.placeholder ? `placeholder="${escapeHtml(options.placeholder)}"` : ''}
            ${formState.isSubmitting ? 'disabled' : ''}
            aria-invalid="${hasError}"
            ${hasError ? `aria-describedby="${id}-error"` : ''}
          />
          ${toggleBtn}
        </div>
        ${hasError ? `<div id="${id}-error" class="auth-field-error" role="alert">${authT(error, lang)}</div>` : ''}
      </div>
    `;
  }

  function renderPasswordStrength(password, lang) {
    if (!password) return '';
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[a-z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    const labels = {
      ar: ['ضعيفة جداً', 'ضعيفة', 'متوسطة', 'جيدة', 'قوية'],
      en: ['Very Weak', 'Weak', 'Fair', 'Good', 'Strong']
    };
    const colors = ['#DC2626', '#D97706', '#D97706', '#16A34A', '#16A34A'];
    const idx = Math.max(0, score - 1);

    return `
      <div class="auth-pw-strength">
        <div class="auth-pw-bar">
          <div class="auth-pw-fill" style="width:${score * 20}%;background:${colors[idx]}"></div>
        </div>
        <span style="color:${colors[idx]};font-size:12px;font-weight:600">${labels[lang][idx]}</span>
      </div>
    `;
  }

  function renderSignUpPage(lang, goFn) {
    const s = formState.signup;
    const e = formState.errors;

    return `
      <div class="card auth">
        <div class="auth-header">
          <div class="auth-logo">مية مية</div>
          <h2>${authT('signUpTitle', lang)}</h2>
        </div>
        ${configWarning(lang)}
        ${alertBox(formState.globalError, 'error', lang)}
        ${alertBox(formState.globalSuccess, 'success', lang)}
        <form id="signupForm" onsubmit="window._authSubmitSignup(event)" novalidate>
          ${inputField('signup-name', authT('fullName', lang), 'text', s.fullName, e.fullName, lang, { autocomplete: 'name' })}
          <div class="auth-field">
            <label for="signup-role">${authT('accountType', lang)}</label>
            <select id="signup-role" onchange="window._authInput('signup-role', this.value)" ${formState.isSubmitting ? 'disabled' : ''}>
              <option value="student" ${s.role === 'student' ? 'selected' : ''}>${authT('studentAccount', lang)}</option>
              <option value="teacher" ${s.role === 'teacher' ? 'selected' : ''}>${authT('teacherAccount', lang)}</option>
            </select>
          </div>
          ${s.role === 'student' ? `
            ${inputField('signup-guardian-name', authT('guardianName', lang), 'text', s.guardianName, e.guardianName, lang, { autocomplete: 'name' })}
            ${inputField('signup-guardian-email', authT('guardianEmail', lang), 'email', s.guardianEmail, e.guardianEmail, lang, { autocomplete: 'email' })}
            ${inputField('signup-guardian-phone', authT('guardianPhone', lang), 'tel', s.guardianPhone, e.guardianPhone, lang, { autocomplete: 'tel' })}
          ` : inputField('signup-teacher-code', authT('teacherCode', lang), 'password', s.teacherCode, e.teacherCode, lang, { autocomplete: 'off' })}
          ${inputField('signup-email', authT('emailAddress', lang), 'email', s.email, e.email, lang, { autocomplete: 'email' })}
          ${inputField('signup-password', authT('password', lang), s.showPassword ? 'text' : 'password', s.password, e.password, lang, {
            autocomplete: 'new-password',
            showToggle: true,
            toggleId: 'signup-pw',
            isVisible: s.showPassword
          })}
          ${inputField('signup-confirm', authT('confirmPassword', lang), s.showConfirm ? 'text' : 'password', s.confirmPassword, e.confirmPassword, lang, {
            autocomplete: 'new-password',
            showToggle: true,
            toggleId: 'signup-confirm-pw',
            isVisible: s.showConfirm
          })}
          ${renderPasswordStrength(s.password, lang)}
          <button type="submit" class="btn auth-submit" ${formState.isSubmitting ? 'disabled' : ''}>
            ${formState.isSubmitting ? `<span class="auth-spinner"></span> ${authT('creatingAccount', lang)}` : authT('createAccount', lang)}
          </button>
        </form>
        <div class="auth-footer">
          <span>${authT('alreadyHaveAccount', lang)}</span>
          <a href="#" onclick="window._authNav('login');return false">${authT('signIn', lang)}</a>
        </div>
      </div>
    `;
  }

  function renderLoginPage(lang, goFn) {
    const s = formState.login;
    const e = formState.errors;

    return `
      <div class="card auth">
        <div class="auth-header">
          <div class="auth-logo">مية مية</div>
          <h2>${authT('loginTitle', lang)}</h2>
        </div>
        ${configWarning(lang)}
        ${alertBox(formState.globalError, 'error', lang)}
        ${alertBox(formState.globalSuccess, 'success', lang)}
        <form id="loginForm" onsubmit="window._authSubmitLogin(event)" novalidate>
          ${inputField('login-email', authT('emailAddress', lang), 'email', s.email, e.email, lang, { autocomplete: 'email' })}
          ${inputField('login-password', authT('password', lang), s.showPassword ? 'text' : 'password', s.password, e.password, lang, {
            autocomplete: 'current-password',
            showToggle: true,
            toggleId: 'login-pw',
            isVisible: s.showPassword
          })}
          <div class="auth-options">
            <label class="auth-checkbox">
              <input type="checkbox" ${s.rememberMe ? 'checked' : ''} onchange="window._authInput('login-remember', this.checked)">
              <span>${authT('rememberMe', lang)}</span>
            </label>
            <a href="#" onclick="window._authNav('forgot');return false" class="auth-link">${authT('forgotPassword', lang)}</a>
          </div>
          <button type="submit" class="btn auth-submit" ${formState.isSubmitting ? 'disabled' : ''}>
            ${formState.isSubmitting ? `<span class="auth-spinner"></span> ${authT('loggingIn', lang)}` : authT('loginButton', lang)}
          </button>
        </form>
        <hr style="margin:20px 0;border:0;border-top:1px solid var(--bd)">
        <div class="mu" style="font-size:13px;margin-bottom:8px">${lang==='ar'?'أو ادخل بوضع تجريبي سريع (Demo):':'Or quick demo mode:'}</div>
        <div class="row" style="justify-content:flex-start;gap:6px">
          <button class="btn g s" style="color:var(--blue)" onclick="window._loginDemo('student')">${lang==='ar'?'طالب تجريبي':'Demo Student'}</button>
          <button class="btn g s" style="color:var(--blue)" onclick="window._loginDemo('teacher')">${lang==='ar'?'مدرس تجريبي':'Demo Teacher'}</button>
          <button class="btn g s" style="color:var(--blue)" onclick="window._loginDemo('admin')">${lang==='ar'?'مدير تجريبي':'Demo Admin'}</button>
        </div>
        <div class="auth-footer">
          <span>${authT('noAccount', lang)}</span>
          <a href="#" onclick="window._authNav('regS');return false">${authT('signUp', lang)}</a>
        </div>
      </div>
    `;
  }

  function checkPersistentCooldown(email) {
    if (!email) return 0;
    try {
      const stored = localStorage.getItem('mm_resend_cooldown_' + email);
      if (stored) {
        const remaining = Math.ceil((parseInt(stored, 10) - Date.now()) / 1000);
        if (remaining > 0) return remaining;
        localStorage.removeItem('mm_resend_cooldown_' + email);
      }
    } catch (e) {}
    return 0;
  }

  function setPersistentCooldown(email, seconds, drawFn) {
    formState.resendCooldown = seconds;
    try {
      localStorage.setItem('mm_resend_cooldown_' + email, Date.now() + seconds * 1000);
    } catch (e) {}

    if (resendTimer) clearInterval(resendTimer);
    resendTimer = setInterval(() => {
      formState.resendCooldown--;
      if (formState.resendCooldown <= 0) {
        formState.resendCooldown = 0;
        clearInterval(resendTimer);
        resendTimer = null;
        try { localStorage.removeItem('mm_resend_cooldown_' + email); } catch (e) {}
      }
      if (typeof drawFn === 'function') drawFn();
    }, 1000);
  }

  function renderVerifyEmailPage(lang, goFn) {
    const email = formState.verifyEmail;
    
    // Check persistent cooldown on render
    if (formState.resendCooldown <= 0 && email) {
      const activeCooldown = checkPersistentCooldown(email);
      if (activeCooldown > 0) {
        setPersistentCooldown(email, activeCooldown, window._draw);
      }
    }

    const cooldown = formState.resendCooldown;

    return `
      <div class="card auth">
        <div class="auth-header">
          <div class="auth-icon">✉️</div>
          <h2>${authT('verifyEmailTitle', lang)}</h2>
        </div>
        ${alertBox(formState.globalError, 'error', lang)}
        ${alertBox(formState.globalSuccess, 'success', lang)}
        <div class="auth-message">
          <p>${authT('verifyEmailMessage', lang)}</p>
          ${email ? `<div class="auth-email-display">${escapeHtml(email)}</div>` : ''}
          <p class="mu">${authT('checkSpam', lang)}</p>
        </div>
        <div class="auth-actions">
          <button class="btn auth-submit"
            onclick="window._authResendVerification()"
            ${cooldown > 0 || formState.isSubmitting ? 'disabled' : ''}>
            ${formState.isSubmitting
              ? `<span class="auth-spinner"></span> ${authT('resendingEmail', lang)}`
              : cooldown > 0
                ? `${authT('resendCooldown', lang)} ${cooldown} ${authT('seconds', lang)}`
                : authT('resendEmail', lang)
            }
          </button>
          <a href="#" onclick="window._authNav('login');return false" class="auth-link">${authT('goToLogin', lang)}</a>
        </div>
      </div>
    `;
  }

  function renderEmailVerifiedPage(lang, success, goFn) {
    return `
      <div class="card auth">
        <div class="auth-header">
          ${success
            ? `<div class="auth-icon auth-icon-success">✅</div><h2>${authT('emailVerified', lang)}</h2>`
            : `<div class="auth-icon auth-icon-error">❌</div><h2>${authT('verificationFailed', lang)}</h2>`
          }
        </div>
        <div class="auth-message">
          <p>${success ? authT('emailVerifiedMessage', lang) : authT('verificationExpired', lang)}</p>
        </div>
        ${alertBox(formState.globalError, 'error', lang)}
        <div class="auth-actions">
          <button class="btn auth-submit" onclick="window._authNav('login')">${authT('goToLogin', lang)}</button>
          ${!success ? `<button class="btn g" style="color:var(--blue);margin-top:8px;width:100%" onclick="window._authNav('regS')">${authT('signUp', lang)}</button>` : ''}
        </div>
      </div>
    `;
  }

  function renderForgotPasswordPage(lang, goFn) {
    const s = formState.forgot;
    const e = formState.errors;

    return `
      <div class="card auth">
        <div class="auth-header">
          <div class="auth-icon">🔑</div>
          <h2>${authT('forgotPasswordTitle', lang)}</h2>
        </div>
        ${configWarning(lang)}
        ${alertBox(formState.globalError, 'error', lang)}
        ${alertBox(formState.globalSuccess, 'success', lang)}
        <div class="auth-message">
          <p>${authT('forgotPasswordMessage', lang)}</p>
        </div>
        <form id="forgotForm" onsubmit="window._authSubmitForgot(event)" novalidate>
          ${inputField('forgot-email', authT('emailAddress', lang), 'email', s.email, e.email, lang, { autocomplete: 'email' })}
          <button type="submit" class="btn auth-submit" ${formState.isSubmitting ? 'disabled' : ''}>
            ${formState.isSubmitting ? `<span class="auth-spinner"></span> ${authT('sendingResetLink', lang)}` : authT('sendResetLink', lang)}
          </button>
        </form>
        <div class="auth-footer">
          <a href="#" onclick="window._authNav('login');return false">${authT('backToLogin', lang)}</a>
        </div>
      </div>
    `;
  }

  function renderResetPasswordPage(lang, goFn) {
    const s = formState.reset;
    const e = formState.errors;

    return `
      <div class="card auth">
        <div class="auth-header">
          <div class="auth-icon">🔒</div>
          <h2>${authT('resetPasswordTitle', lang)}</h2>
        </div>
        ${configWarning(lang)}
        ${alertBox(formState.globalError, 'error', lang)}
        ${alertBox(formState.globalSuccess, 'success', lang)}
        <form id="resetForm" onsubmit="window._authSubmitReset(event)" novalidate>
          ${inputField('reset-password', authT('newPassword', lang), s.showPassword ? 'text' : 'password', s.password, e.password, lang, {
            autocomplete: 'new-password',
            showToggle: true,
            toggleId: 'reset-pw',
            isVisible: s.showPassword
          })}
          ${inputField('reset-confirm', authT('confirmNewPassword', lang), s.showConfirm ? 'text' : 'password', s.confirmPassword, e.confirmPassword, lang, {
            autocomplete: 'new-password',
            showToggle: true,
            toggleId: 'reset-confirm-pw',
            isVisible: s.showConfirm
          })}
          ${renderPasswordStrength(s.password, lang)}
          <button type="submit" class="btn auth-submit" ${formState.isSubmitting ? 'disabled' : ''}>
            ${formState.isSubmitting ? `<span class="auth-spinner"></span> ${authT('resettingPassword', lang)}` : authT('resetPassword', lang)}
          </button>
        </form>
        <div class="auth-footer">
          <a href="#" onclick="window._authNav('login');return false">${authT('backToLogin', lang)}</a>
        </div>
      </div>
    `;
  }

  function renderAuthCallbackPage(lang) {
    return `
      <div class="card auth" style="text-align:center">
        <div class="spin" role="status" aria-label="${authT('loading', lang)}"></div>
        <p>${authT('loading', lang)}</p>
      </div>
    `;
  }

  function getAuthPageHTML(page, lang, goFn) {
    switch (page) {
      case 'regS':
      case 'regT':
        return renderSignUpPage(lang, goFn);
      case 'login':
        return renderLoginPage(lang, goFn);
      case 'verify_email':
        return renderVerifyEmailPage(lang, goFn);
      case 'email_verified':
        return renderEmailVerifiedPage(lang, true, goFn);
      case 'email_verification_failed':
        return renderEmailVerifiedPage(lang, false, goFn);
      case 'forgot':
        return renderForgotPasswordPage(lang, goFn);
      case 'reset_password':
        return renderResetPasswordPage(lang, goFn);
      case 'auth_callback':
        return renderAuthCallbackPage(lang);
      default:
        return null;
    }
  }

  function isAuthModulePage(page) {
    return ['regS', 'regT', 'login', 'verify_email', 'email_verified',
            'email_verification_failed', 'forgot', 'reset_password', 'auth_callback'].includes(page);
  }

  function setupAuthEventHandlers(drawFn, goFn, toastFn, getLangFn) {
    window._authNav = (page) => {
      clearForm(page === 'regS' ? 'signup' : page === 'login' ? 'login' : page === 'forgot' ? 'forgot' : page);
      goFn(page);
    };

    window._authInput = (id, value) => {
      switch (id) {
        case 'signup-name': formState.signup.fullName = value; break;
        case 'signup-role': formState.signup.role = value; formState.errors = {}; drawFn(); return;
        case 'signup-guardian-name': formState.signup.guardianName = value; break;
        case 'signup-guardian-email': formState.signup.guardianEmail = value; break;
        case 'signup-guardian-phone': formState.signup.guardianPhone = value; break;
        case 'signup-teacher-code': formState.signup.teacherCode = value; break;
        case 'signup-email': formState.signup.email = value; break;
        case 'signup-password': formState.signup.password = value; break;
        case 'signup-confirm': formState.signup.confirmPassword = value; break;
        case 'login-email': formState.login.email = value; break;
        case 'login-password': formState.login.password = value; break;
        case 'login-remember': formState.login.rememberMe = value; break;
        case 'forgot-email': formState.forgot.email = value; break;
        case 'reset-password': formState.reset.password = value; break;
        case 'reset-confirm': formState.reset.confirmPassword = value; break;
      }
      const fieldMap = {
        'signup-name': 'fullName', 'signup-email': 'email', 'signup-password': 'password', 'signup-confirm': 'confirmPassword',
        'signup-guardian-name': 'guardianName', 'signup-guardian-email': 'guardianEmail', 'signup-guardian-phone': 'guardianPhone', 'signup-teacher-code': 'teacherCode',
        'login-email': 'email', 'login-password': 'password',
        'forgot-email': 'email',
        'reset-password': 'password', 'reset-confirm': 'confirmPassword'
      };
      if (fieldMap[id] && formState.errors[fieldMap[id]]) {
        delete formState.errors[fieldMap[id]];
        drawFn(true);
      }
    };

    window._authTogglePassword = (toggleId) => {
      switch (toggleId) {
        case 'signup-pw': formState.signup.showPassword = !formState.signup.showPassword; break;
        case 'signup-confirm-pw': formState.signup.showConfirm = !formState.signup.showConfirm; break;
        case 'login-pw': formState.login.showPassword = !formState.login.showPassword; break;
        case 'reset-pw': formState.reset.showPassword = !formState.reset.showPassword; break;
        case 'reset-confirm-pw': formState.reset.showConfirm = !formState.reset.showConfirm; break;
      }
      drawFn(true);
    };

    window._authSubmitSignup = async (e) => {
      e.preventDefault();
      if (formState.isSubmitting) return;

      const lang = getLangFn();
      const { valid, errors } = validateSignUpForm(formState.signup);
      if (formState.signup.role === 'student') {
        if (!formState.signup.guardianName.trim()) errors.guardianName = 'fieldRequired';
        if (!formState.signup.guardianEmail.trim()) errors.guardianEmail = 'fieldRequired';
        if (!formState.signup.guardianPhone.trim()) errors.guardianPhone = 'fieldRequired';
      } else if (!formState.signup.teacherCode.trim()) {
        errors.teacherCode = 'fieldRequired';
      }
      formState.errors = errors;
      formState.globalError = '';

      if (!valid || Object.keys(errors).length) {
        drawFn();
        return;
      }

      formState.isSubmitting = true;
      drawFn();
      const selectedRole = formState.signup.role;

      const { data, error } = await signUp(
        formState.signup.fullName,
        formState.signup.email,
        formState.signup.password,
        formState.signup.role,
        {
          guardianName: formState.signup.guardianName,
          guardianEmail: formState.signup.guardianEmail,
          guardianPhone: formState.signup.guardianPhone,
          teacherCode: formState.signup.teacherCode
        }
      );

      formState.isSubmitting = false;

      if (error) {
        formState.globalError = getErrorMessage(error.message, lang, error);
        drawFn();
        return;
      }

      if (data && (data.needs_verification || data.needsVerification)) {
        formState.verifyEmail = formState.signup.email;
        clearForm('signup');
        // Activate initial 60s cooldown for resend button
        setPersistentCooldown(formState.verifyEmail, 60, drawFn);
        goFn('verify_email');
        return;
      }

      clearForm('signup');
      goFn(getDashboardForRole(data?.user?.role || selectedRole || 'student'));
    };

    window._authSubmitLogin = async (e) => {
      e.preventDefault();
      if (formState.isSubmitting) return;

      const lang = getLangFn();
      const { valid, errors } = validateLoginForm(formState.login);
      formState.errors = errors;
      formState.globalError = '';

      if (!valid) {
        drawFn();
        return;
      }

      formState.isSubmitting = true;
      drawFn();

      const { data, error } = await signIn(formState.login.email, formState.login.password);

      formState.isSubmitting = false;

      if (error) {
        if (error.message === 'emailNotVerified' || error.message === 'EMAIL_NOT_VERIFIED') {
          formState.verifyEmail = formState.login.email;
          formState.globalError = '';
          const activeCooldown = checkPersistentCooldown(formState.verifyEmail);
          if (activeCooldown > 0) {
            setPersistentCooldown(formState.verifyEmail, activeCooldown, drawFn);
          }
          goFn('verify_email');
          return;
        }
        formState.globalError = getErrorMessage(error.message, lang, error);
        drawFn();
        return;
      }

      const role = data.user?.role || data.user?.user_metadata?.role || 'student';
      clearForm('login');
      goFn(getDashboardForRole(role));
    };

    window._authSubmitForgot = async (e) => {
      e.preventDefault();
      if (formState.isSubmitting) return;

      const lang = getLangFn();
      const { valid, errors } = validateForgotForm(formState.forgot);
      formState.errors = errors;
      formState.globalError = '';
      formState.globalSuccess = '';

      if (!valid) {
        drawFn();
        return;
      }

      formState.isSubmitting = true;
      drawFn();

      const { error } = await sendPasswordResetEmail(formState.forgot.email);

      formState.isSubmitting = false;

      if (error) {
        if (error.message === 'networkError' || error.message === 'supabaseNotConfigured') {
          formState.globalError = getErrorMessage(error.message, lang, error);
          drawFn();
          return;
        }
      }

      formState.globalSuccess = authT('resetLinkSent', lang) + ' ' + authT('resetLinkSentMessage', lang);
      drawFn();
    };

    window._authSubmitReset = async (e) => {
      e.preventDefault();
      if (formState.isSubmitting) return;

      const lang = getLangFn();
      const { valid, errors } = validateResetForm(formState.reset);
      formState.errors = errors;
      formState.globalError = '';
      formState.globalSuccess = '';

      if (!valid) {
        drawFn();
        return;
      }

      formState.isSubmitting = true;
      drawFn();

      const { data, error } = await updatePassword(formState.reset.password);

      formState.isSubmitting = false;

      if (error) {
        formState.globalError = getErrorMessage(error.message, lang, error);
        drawFn();
        return;
      }

      formState.globalSuccess = authT('passwordResetSuccess', lang) + ' ' + authT('passwordResetSuccessMessage', lang);
      clearForm('reset');
      drawFn();

      setTimeout(() => {
        const role = data?.user?.user_metadata?.role || 'student';
        goFn(getDashboardForRole(role));
      }, 2000);
    };

    window._authResendVerification = async () => {
      if (formState.isSubmitting || formState.resendCooldown > 0) return;

      const lang = getLangFn();
      const email = formState.verifyEmail;
      if (!email) {
        formState.globalError = authT('invalidEmail', lang);
        drawFn();
        return;
      }

      // Check client-side persistent cooldown before firing
      const persistentRemaining = checkPersistentCooldown(email);
      if (persistentRemaining > 0) {
        setPersistentCooldown(email, persistentRemaining, drawFn);
        formState.globalError = lang === 'ar'
          ? `يرجى الانتظار ${persistentRemaining} ثانية قبل إعادة إرسال الرابط.`
          : `Please wait ${persistentRemaining} seconds before requesting another email.`;
        drawFn();
        return;
      }

      formState.isSubmitting = true;
      formState.globalError = '';
      formState.globalSuccess = '';
      drawFn();

      const { data, error } = await resendVerificationEmail(email);

      formState.isSubmitting = false;

      if (error) {
        // If server returned cooldown or rate limit
        if (error.remaining) {
          setPersistentCooldown(email, error.remaining, drawFn);
        }
        formState.globalError = getErrorMessage(error.message, lang, error);
        drawFn();
        return;
      }

      // Success
      const cooldownSecs = data?.cooldown_seconds || 60;
      setPersistentCooldown(email, cooldownSecs, drawFn);
      formState.globalSuccess = authT('resendSuccess', lang);
      drawFn();
    };
  }

  // ==========================================
  // EXPOSE GLOBAL MeyaAuth OBJECT
  // ==========================================
  window.MeyaAuth = {
    getSupabaseUrl,
    getSupabaseAnonKey,
    getFlaskApiUrl,
    getMobileFriendlyRedirectUrl,
    checkFlaskHealth,
    saveCredentials,
    clearCredentials,
    validateConfig,
    initSupabase,
    getSupabase,
    isSupabaseConfigured,
    authT,
    validateEmail,
    validatePassword,
    validatePasswordMatch,
    validateName,
    validateSignUpForm,
    validateLoginForm,
    validateForgotForm,
    validateResetForm,
    signUp,
    signIn,
    signOut,
    sendPasswordResetEmail,
    updatePassword,
    resendVerificationEmail,
    getErrorMessage,
    mapAuthError,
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
    getDashboardForRole,
    formState,
    clearForm,
    getAuthPageHTML,
    isAuthModulePage,
    setupAuthEventHandlers
  };

})();
