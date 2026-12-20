/**
 * Meya Meya (مية مية) - Authentication Pages
 * Renders all auth-related pages: Login, SignUp, Email Verification,
 * Forgot Password, Reset Password, Auth Callback
 */
import { authT } from './i18n.js';
import { validateSignUpForm, validateLoginForm, validateForgotForm, validateResetForm } from './validators.js';
import { signUp, signIn, sendPasswordResetEmail, updatePassword, resendVerificationEmail, getErrorMessage } from './auth-service.js';
import { isSupabaseConfigured } from './supabase.js';
import { isAuthenticated, getDashboardForRole, getUserRole } from './auth-state.js';

// ==========================================
// Form state (persists across re-renders within same page)
// ==========================================
const formState = {
  signup: { fullName: '', email: '', password: '', confirmPassword: '', showPassword: false, showConfirm: false },
  login: { email: '', password: '', showPassword: false, rememberMe: false },
  forgot: { email: '' },
  reset: { password: '', confirmPassword: '', showPassword: false, showConfirm: false },
  errors: {},
  globalError: '',
  globalSuccess: '',
  isSubmitting: false,
  resendCooldown: 0,
  verifyEmail: '', // email to verify
};

let resendTimer = null;

/**
 * Clear form state for a specific form
 */
function clearForm(formName) {
  if (formName === 'signup') {
    formState.signup = { fullName: '', email: '', password: '', confirmPassword: '', showPassword: false, showConfirm: false };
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

// ==========================================
// Shared HTML helpers
// ==========================================

function inputField(id, label, type, value, error, lang, options = {}) {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const hasError = !!error;
  const errorHtml = hasError ? `<div class="auth-field-error" role="alert">${authT(error, lang)}</div>` : '';
  const showToggle = options.showToggle != null;
  const toggleId = options.toggleId || '';
  const isPassword = type === 'password' || type === 'text' && showToggle;
  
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

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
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

// ==========================================
// SIGN UP PAGE
// ==========================================

function renderSignUpPage(lang, goFn) {
  const s = formState.signup;
  const e = formState.errors;
  const isRTL = lang === 'ar';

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
      <span style="color:${colors[idx]};font-size:12px">${labels[lang][idx]}</span>
    </div>
  `;
}

// ==========================================
// LOGIN PAGE
// ==========================================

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
      <div class="auth-footer">
        <span>${authT('noAccount', lang)}</span>
        <a href="#" onclick="window._authNav('regS');return false">${authT('signUp', lang)}</a>
      </div>
    </div>
  `;
}

// ==========================================
// EMAIL VERIFICATION PAGE
// ==========================================

function renderVerifyEmailPage(lang, goFn) {
  const email = formState.verifyEmail;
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

// ==========================================
// EMAIL VERIFIED SUCCESS PAGE
// ==========================================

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

// ==========================================
// FORGOT PASSWORD PAGE
// ==========================================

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

// ==========================================
// RESET PASSWORD PAGE
// ==========================================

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

// ==========================================
// AUTH CALLBACK PAGE (handles redirect from email links)
// ==========================================

function renderAuthCallbackPage(lang) {
  return `
    <div class="card auth" style="text-align:center">
      <div class="spin" role="status" aria-label="${authT('loading', lang)}"></div>
      <p>${authT('loading', lang)}</p>
    </div>
  `;
}

// ==========================================
// Event Handlers (exposed to window for inline event handlers)
// ==========================================

function setupAuthEventHandlers(drawFn, goFn, toastFn, getLangFn) {
  // Navigation
  window._authNav = (page) => {
    clearForm(page === 'regS' ? 'signup' : page === 'login' ? 'login' : page === 'forgot' ? 'forgot' : page);
    goFn(page);
  };

  // Input handler
  window._authInput = (id, value) => {
    switch (id) {
      case 'signup-name': formState.signup.fullName = value; break;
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
    // Clear field-specific error on input
    const fieldMap = {
      'signup-name': 'fullName', 'signup-email': 'email', 'signup-password': 'password', 'signup-confirm': 'confirmPassword',
      'login-email': 'email', 'login-password': 'password',
      'forgot-email': 'email',
      'reset-password': 'password', 'reset-confirm': 'confirmPassword'
    };
    if (fieldMap[id] && formState.errors[fieldMap[id]]) {
      delete formState.errors[fieldMap[id]];
      drawFn(true);
    }
  };

  // Password toggle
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

  // Sign up submit
  window._authSubmitSignup = async (e) => {
    e.preventDefault();
    if (formState.isSubmitting) return;

    const lang = getLangFn();
    const { valid, errors } = validateSignUpForm(formState.signup);
    formState.errors = errors;
    formState.globalError = '';

    if (!valid) {
      drawFn();
      return;
    }

    formState.isSubmitting = true;
    drawFn();

    const { data, error } = await signUp(
      formState.signup.fullName,
      formState.signup.email,
      formState.signup.password
    );

    formState.isSubmitting = false;

    if (error) {
      formState.globalError = getErrorMessage(error.message, lang);
      drawFn();
      return;
    }

    if (data && data.needsVerification) {
      formState.verifyEmail = formState.signup.email;
      clearForm('signup');
      goFn('verify_email');
      return;
    }

    // Signed up and auto-logged in (email verification disabled in Supabase)
    clearForm('signup');
    goFn(getDashboardForRole('student'));
  };

  // Login submit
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
      if (error.message === 'EMAIL_NOT_VERIFIED') {
        formState.verifyEmail = formState.login.email;
        formState.globalError = '';
        goFn('verify_email');
        return;
      }
      formState.globalError = getErrorMessage(error.message, lang);
      drawFn();
      return;
    }

    // Successful login
    const role = data.user?.user_metadata?.role || 'student';
    clearForm('login');
    goFn(getDashboardForRole(role));
  };

  // Forgot password submit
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
      // Don't reveal if email exists or not - show success anyway for security
      // Only show real errors for network/config issues
      if (error.message === 'NETWORK_ERROR' || error.message === 'SUPABASE_NOT_CONFIGURED') {
        formState.globalError = getErrorMessage(error.message, lang);
        drawFn();
        return;
      }
    }

    formState.globalSuccess = authT('resetLinkSent', lang) + ' ' + authT('resetLinkSentMessage', lang);
    drawFn();
  };

  // Reset password submit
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
      formState.globalError = getErrorMessage(error.message, lang);
      drawFn();
      return;
    }

    formState.globalSuccess = authT('passwordResetSuccess', lang) + ' ' + authT('passwordResetSuccessMessage', lang);
    clearForm('reset');
    drawFn();

    // Redirect to dashboard after 2 seconds
    setTimeout(() => {
      const role = data?.user?.user_metadata?.role || 'student';
      goFn(getDashboardForRole(role));
    }, 2000);
  };

  // Resend verification email
  window._authResendVerification = async () => {
    if (formState.isSubmitting || formState.resendCooldown > 0) return;

    const lang = getLangFn();
    const email = formState.verifyEmail;
    if (!email) {
      formState.globalError = authT('invalidEmail', lang);
      drawFn();
      return;
    }

    formState.isSubmitting = true;
    formState.globalError = '';
    formState.globalSuccess = '';
    drawFn();

    const { error } = await resendVerificationEmail(email);

    formState.isSubmitting = false;

    if (error) {
      if (error.message !== 'TOO_MANY_REQUESTS') {
        formState.globalError = getErrorMessage(error.message, lang);
      } else {
        formState.globalError = getErrorMessage('TOO_MANY_REQUESTS', lang);
      }
      drawFn();
      return;
    }

    formState.globalSuccess = authT('resendSuccess', lang);
    formState.resendCooldown = 60;
    drawFn();

    // Start cooldown timer
    if (resendTimer) clearInterval(resendTimer);
    resendTimer = setInterval(() => {
      formState.resendCooldown--;
      if (formState.resendCooldown <= 0) {
        formState.resendCooldown = 0;
        clearInterval(resendTimer);
        resendTimer = null;
      }
      drawFn();
    }, 1000);
  };
}

// ==========================================
// Page router: returns HTML for auth pages
// ==========================================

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

/**
 * Check if a page is handled by the auth module
 */
function isAuthModulePage(page) {
  return ['regS', 'regT', 'login', 'verify_email', 'email_verified',
          'email_verification_failed', 'forgot', 'reset_password', 'auth_callback'].includes(page);
}

export {
  getAuthPageHTML,
  isAuthModulePage,
  setupAuthEventHandlers,
  formState,
  clearForm
};
