/**
 * Meya Meya (مية مية) - Internationalization
 * Bilingual support for Arabic and English
 * This extends the existing D dictionary from the main app
 */

// Auth-specific translations
const AUTH_TRANSLATIONS = {
  // Sign up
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

  // Login
  loginTitle: ['تسجيل الدخول', 'Sign In'],
  loginButton: ['تسجيل الدخول', 'Sign In'],
  loggingIn: ['جاري تسجيل الدخول...', 'Signing in...'],
  noAccount: ['ليس لديك حساب؟', "Don't have an account?"],
  forgotPassword: ['نسيت كلمة المرور؟', 'Forgot password?'],
  rememberMe: ['تذكرني', 'Remember me'],
  
  // Email verification
  verifyEmailTitle: ['تأكيد البريد الإلكتروني', 'Verify Your Email'],
  verifyEmailMessage: ['لقد أرسلنا رابط تأكيد إلى بريدك الإلكتروني. يرجى فحص بريدك والضغط على الرابط لتفعيل حسابك.', 'We sent a verification link to your email address. Please check your inbox and click the link to activate your account.'],
  checkSpam: ['إذا لم تجد الرسالة، تحقق من مجلد الرسائل غير المرغوب فيها (Spam).', "If you don't see the email, check your spam/junk folder."],
  resendEmail: ['إعادة إرسال رابط التأكيد', 'Resend Verification Email'],
  resendingEmail: ['جاري إعادة الإرسال...', 'Resending...'],
  resendSuccess: ['تم إعادة إرسال رابط التأكيد بنجاح!', 'Verification email resent successfully!'],
  resendCooldown: ['يمكنك إعادة الإرسال بعد', 'You can resend after'],
  seconds: ['ثانية', 'seconds'],
  emailVerified: ['تم تأكيد بريدك الإلكتروني بنجاح!', 'Your email has been verified successfully!'],
  emailVerifiedMessage: ['يمكنك الآن تسجيل الدخول إلى حسابك.', 'You can now sign in to your account.'],
  verificationFailed: ['فشل تأكيد البريد الإلكتروني', 'Email Verification Failed'],
  verificationExpired: ['رابط التأكيد منتهي الصلاحية أو غير صالح. يرجى طلب رابط جديد.', 'The verification link has expired or is invalid. Please request a new one.'],
  goToLogin: ['الذهاب لتسجيل الدخول', 'Go to Sign In'],

  // Forgot password
  forgotPasswordTitle: ['نسيت كلمة المرور', 'Forgot Password'],
  forgotPasswordMessage: ['أدخل بريدك الإلكتروني وسنرسل لك رابط استعادة كلمة المرور.', 'Enter your email and we will send you a password reset link.'],
  sendResetLink: ['إرسال رابط الاستعادة', 'Send Reset Link'],
  sendingResetLink: ['جاري الإرسال...', 'Sending...'],
  resetLinkSent: ['تم إرسال رابط استعادة كلمة المرور!', 'Password reset link sent!'],
  resetLinkSentMessage: ['تحقق من بريدك الإلكتروني واتبع الرابط لإعادة تعيين كلمة المرور.', 'Check your email and follow the link to reset your password.'],
  backToLogin: ['العودة لتسجيل الدخول', 'Back to Sign In'],

  // Reset password
  resetPasswordTitle: ['إعادة تعيين كلمة المرور', 'Reset Password'],
  newPassword: ['كلمة المرور الجديدة', 'New Password'],
  confirmNewPassword: ['تأكيد كلمة المرور الجديدة', 'Confirm New Password'],
  resetPassword: ['إعادة تعيين كلمة المرور', 'Reset Password'],
  resettingPassword: ['جاري إعادة التعيين...', 'Resetting...'],
  passwordResetSuccess: ['تم تغيير كلمة المرور بنجاح!', 'Password changed successfully!'],
  passwordResetSuccessMessage: ['يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.', 'You can now sign in with your new password.'],
  resetLinkExpired: ['رابط استعادة كلمة المرور منتهي الصلاحية أو غير صالح.', 'The password reset link has expired or is invalid.'],

  // Validation
  fieldRequired: ['هذا الحقل مطلوب', 'This field is required'],
  invalidEmail: ['يرجى إدخال بريد إلكتروني صالح', 'Please enter a valid email address'],
  passwordTooShort: ['كلمة المرور يجب أن تكون 8 أحرف على الأقل', 'Password must be at least 8 characters'],
  passwordNeedsUppercase: ['كلمة المرور يجب أن تحتوي على حرف كبير', 'Password must contain an uppercase letter'],
  passwordNeedsLowercase: ['كلمة المرور يجب أن تحتوي على حرف صغير', 'Password must contain a lowercase letter'],
  passwordNeedsNumber: ['كلمة المرور يجب أن تحتوي على رقم', 'Password must contain a number'],
  passwordsMismatch: ['كلمتا المرور غير متطابقتين', 'Passwords do not match'],
  nameTooShort: ['الاسم يجب أن يكون 3 أحرف على الأقل', 'Name must be at least 3 characters'],

  // Errors
  authError: ['حدث خطأ في المصادقة', 'Authentication error occurred'],
  networkError: ['خطأ في الاتصال. يرجى التحقق من اتصالك بالإنترنت.', 'Connection error. Please check your internet connection.'],
  invalidCredentials: ['البريد الإلكتروني أو كلمة المرور غير صحيحة', 'Invalid email or password'],
  emailNotVerified: ['لم يتم تأكيد بريدك الإلكتروني بعد. يرجى تأكيده أولاً.', 'Your email has not been verified yet. Please verify it first.'],
  emailAlreadyRegistered: ['هذا البريد الإلكتروني مسجل بالفعل', 'This email is already registered'],
  tooManyRequests: ['محاولات كثيرة. يرجى المحاولة لاحقاً.', 'Too many attempts. Please try again later.'],
  sessionExpired: ['انتهت جلستك. يرجى تسجيل الدخول مرة أخرى.', 'Your session has expired. Please sign in again.'],
  unknownError: ['حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.', 'An unexpected error occurred. Please try again.'],
  supabaseNotConfigured: ['لم يتم تكوين الاتصال بقاعدة البيانات. يرجى إعداد بيانات Supabase في ملف config.js', 'Database connection not configured. Please set up Supabase credentials in config.js'],

  // General
  loading: ['جاري التحميل...', 'Loading...'],
  success: ['تم بنجاح', 'Success'],
  error: ['خطأ', 'Error'],
  close: ['إغلاق', 'Close'],
  or: ['أو', 'or'],
  
  // Profile
  profile: ['الملف الشخصي', 'Profile'],
  editProfile: ['تعديل الملف الشخصي', 'Edit Profile'],
  role: ['الدور', 'Role'],
  memberSince: ['عضو منذ', 'Member since'],
};

/**
 * Get translation for an auth key
 * @param {string} key - Translation key
 * @param {string} lang - Language code ('ar' or 'en')
 * @returns {string} Translated text
 */
function authT(key, lang) {
  const entry = AUTH_TRANSLATIONS[key];
  if (!entry) return key;
  return lang === 'ar' ? entry[0] : entry[1];
}

export { AUTH_TRANSLATIONS, authT };
