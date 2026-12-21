import requests
import os
import time
import re
from functools import wraps
from flask import Blueprint, request, jsonify, render_template_string
from dotenv import load_dotenv
from supabase_client import get_supabase_client, get_authenticated_client

load_dotenv(os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".env")))

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

EMAIL_REGEX = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")

# Server-side cooldown tracking: { email: last_timestamp }
COOLDOWN_SECONDS = 60
_resend_cooldowns = {}


def get_app_base_url():
    return (os.getenv("APP_BASE_URL") or os.getenv("RENDER_EXTERNAL_URL") or "http://localhost:5000").rstrip("/")


def get_email_redirect_url():
    return get_app_base_url() + "/?confirmed=1"


def profile_role(user, token):
    return get_authenticated_client(token).table("profiles").select("role").eq("id", user.id).single().execute().data["role"]


def token_required(f):
    """
    Decorator to protect routes requiring an authenticated Supabase user.
    Reads Authorization: Bearer <jwt_token>
    """
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header or not auth_header.startswith("Bearer "):
            return jsonify({
                "error": "UNAUTHORIZED",
                "message": "Authentication token missing or invalid",
                "message_ar": "رمز الدخول مفقود أو غير صالح"
            }), 401

        token = auth_header.split(" ", 1)[1].strip()
        supabase = get_supabase_client()

        try:
            user_response = supabase.auth.get_user(token)
            if not user_response or not user_response.user or not user_response.user.email_confirmed_at:
                return jsonify({
                    "error": "UNAUTHORIZED",
                    "message": "Invalid or expired session token",
                    "message_ar": "انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً"
                }), 401
            request.current_user = user_response.user
            request.access_token = token
        except Exception as e:
            return jsonify({
                "error": "UNAUTHORIZED",
                "message": "Request failed",
                "message_ar": "جلسة الدخول غير صالحة"
            }), 401

        return f(*args, **kwargs)
    return decorated


def validate_password_strength(password: str) -> tuple[bool, str, str]:
    """Validate password requirements returning (valid, en_msg, ar_msg)."""
    if not password or len(password) < 8:
        return False, "Password must be at least 8 characters", "كلمة المرور يجب أن تكون 8 أحرف على الأقل"
    if not re.search(r"[A-Z]", password):
        return False, "Password must contain an uppercase letter", "كلمة المرور يجب أن تحتوي على حرف كبير واحد على الأقل"
    if not re.search(r"[a-z]", password):
        return False, "Password must contain a lowercase letter", "كلمة المرور يجب أن تحتوي على حرف صغير واحد على الأقل"
    if not re.search(r"[0-9]", password):
        return False, "Password must contain a number", "كلمة المرور يجب أن تحتوي على رقم واحد على الأقل"
    return True, "", ""


@auth_bp.route("/signup", methods=["POST"])
def signup():
    """
    Register a new student account using Supabase Auth with dynamic redirect URL.
    """
    data = request.get_json(silent=True) or {}
    full_name = data.get("full_name", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")
    confirm_password = data.get("confirm_password", "")
    role = data.get("role", "student").strip().lower()
    guardian_name = data.get("guardian_name", "").strip()
    guardian_email = data.get("guardian_email", "").strip().lower()
    guardian_phone = data.get("guardian_phone", "").strip()
    teacher_code = data.get("teacher_code", "")

    if role not in ("student", "teacher", "parent"):
        return jsonify({"error": "VALIDATION_ERROR", "message": "Choose either student or teacher"}), 400
    if role == "teacher" and (not teacher_code or teacher_code != os.getenv("TEACHER_SIGNUP_CODE")):
        return jsonify({"error": "TEACHER_APPROVAL_REQUIRED", "message": "A valid teacher signup code is required", "message_ar": "يلزم كود تسجيل المدرسين"}), 403
    if role == "student":
        if len(guardian_name) < 3 or not guardian_phone:
            return jsonify({"error": "VALIDATION_ERROR", "message": "Guardian name and phone are required for students", "message_ar": "اسم ورقم ولي الأمر مطلوبان للطالب"}), 400
        if not guardian_email or not EMAIL_REGEX.match(guardian_email):
            return jsonify({"error": "VALIDATION_ERROR", "message": "A valid guardian email is required", "message_ar": "بريد ولي الأمر غير صحيح"}), 400

    # Input validations
    if not full_name or len(full_name) < 3:
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": "Full name must be at least 3 characters",
            "message_ar": "الاسم الكامل يجب أن يكون 3 أحرف على الأقل",
            "field": "full_name"
        }), 400

    if not email or not EMAIL_REGEX.match(email):
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": "Valid email address is required",
            "message_ar": "يرجى إدخال بريد إلكتروني صالح",
            "field": "email"
        }), 400

    valid_pwd, pwd_msg_en, pwd_msg_ar = validate_password_strength(password)
    if not valid_pwd:
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": pwd_msg_en,
            "message_ar": pwd_msg_ar,
            "field": "password"
        }), 400

    if password != confirm_password:
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": "Passwords do not match",
            "message_ar": "كلمتا المرور غير متطابقتين",
            "field": "confirm_password"
        }), 400

    supabase = get_supabase_client()
    EMAIL_REDIRECT_URL = get_email_redirect_url()

    try:
        response = supabase.auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": {
                    "full_name": full_name,
                    "role": role,
                    "requested_role": role,
                    "guardian_name": guardian_name,
                    "guardian_email": guardian_email,
                    "guardian_phone": guardian_phone
                },
                "email_redirect_to": EMAIL_REDIRECT_URL
            }
        })

        user = response.user
        session = response.session
        needs_verification = bool(user and not session)

        return jsonify({
            "success": True,
            "message": "Registration successful. Please verify your email." if needs_verification else "Registration successful",
            "message_ar": "تم إنشاء الحساب بنجاح. يرجى تأكيد بريدك الإلكتروني." if needs_verification else "تم إنشاء الحساب بنجاح",
            "needs_verification": needs_verification,
            "redirect_url_used": EMAIL_REDIRECT_URL,
            "user": {
                "id": user.id if user else None,
                "email": user.email if user else None,
                "full_name": full_name,
                "role": role
            },
            "session": {
                "access_token": session.access_token if session else None,
                "refresh_token": session.refresh_token if session else None
            } if session else None
        }), 201

    except Exception as e:
        err_msg = str(e)
        if "already registered" in err_msg.lower() or "already_exists" in err_msg.lower():
            return jsonify({
                "error": "EMAIL_ALREADY_REGISTERED",
                "message": "This email is already registered",
                "message_ar": "هذا البريد الإلكتروني مسجل بالفعل. يمكنك تسجيل الدخول مباشرة."
            }), 409
        return jsonify({
            "error": "AUTH_ERROR",
            "message": "Authentication failed",
            "message_ar": "حدث خطأ أثناء إنشاء الحساب. حاول مرة أخرى."
        }), 400


@auth_bp.route("/login", methods=["POST"])
def login():
    """
    Authenticate user via Supabase Auth with email & password.
    """
    data = request.get_json(silent=True) or {}
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not email or not password:
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": "Email and password are required",
            "message_ar": "البريد الإلكتروني وكلمة المرور مطلوبان"
        }), 400

    supabase = get_supabase_client()

    try:
        response = supabase.auth.sign_in_with_password({
            "email": email,
            "password": password
        })

        user = response.user
        session = response.session

        if not session or not session.access_token:
            return jsonify({
                "error": "EMAIL_NOT_VERIFIED",
                "message": "Please verify your email before logging in",
                "message_ar": "لم يتم تأكيد بريدك الإلكتروني بعد. يرجى فحص بريدك والتأكيد أولاً."
            }), 403

        user_meta = user.user_metadata or {}
        role = profile_role(user, session.access_token)
        full_name = user_meta.get("full_name") or email.split("@")[0]

        return jsonify({
            "success": True,
            "message": "Login successful",
            "message_ar": "تم تسجيل الدخول بنجاح",
            "user": {
                "id": user.id,
                "email": user.email,
                "full_name": full_name,
                "role": role
            },
            "session": {
                "access_token": session.access_token,
                "refresh_token": session.refresh_token,
                "expires_at": session.expires_at
            }
        }), 200

    except Exception as e:
        err_msg = str(e)
        if "invalid" in err_msg.lower() or "credentials" in err_msg.lower():
            return jsonify({
                "error": "INVALID_CREDENTIALS",
                "message": "Invalid email or password",
                "message_ar": "البريد الإلكتروني أو كلمة المرور غير صحيحة"
            }), 401
        if "not confirmed" in err_msg.lower() or "email_not_confirmed" in err_msg.lower():
            return jsonify({
                "error": "EMAIL_NOT_VERIFIED",
                "message": "Please confirm your email address before logging in",
                "message_ar": "لم يتم تأكيد بريدك الإلكتروني بعد. يرجى فحص بريدك والتأكيد أولاً."
            }), 403
        return jsonify({
            "error": "AUTH_ERROR",
            "message": "Authentication failed",
            "message_ar": "حدث خطأ أثناء تسجيل الدخول. حاول مرة أخرى."
        }), 400


@auth_bp.route("/logout", methods=["POST"])
@token_required
def logout():
    """
    Sign out user from Supabase session.
    """
    supabase = get_supabase_client()
    try:
        requests.post(os.environ["SUPABASE_URL"].rstrip("/") + "/auth/v1/logout?scope=local",
                      headers={"Authorization":"Bearer "+request.access_token, "apikey":os.environ["SUPABASE_PUBLISHABLE_KEY"]}, timeout=15).raise_for_status()
        return jsonify({
            "success": True,
            "message": "Signed out successfully",
            "message_ar": "تم تسجيل الخروج بنجاح"
        }), 200
    except Exception as e:
        return jsonify({
            "error": "LOGOUT_ERROR",
            "message": "Request failed",
            "message_ar": "حدث خطأ أثناء تسجيل الخروج"
        }), 500


@auth_bp.route("/resend-verification", methods=["POST"])
def resend_verification():
    """
    Resend email confirmation link for unverified users.
    Enforces server-side cooldown (60s), validates email, and handles Supabase rate limits.
    """
    data = request.get_json(silent=True) or {}
    email = data.get("email", "").strip().lower()

    if not email or not EMAIL_REGEX.match(email):
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": "Valid email address is required",
            "message_ar": "يرجى إدخال بريد إلكتروني صالح"
        }), 400

    # 1. Enforce Server-Side Cooldown to prevent spam & Supabase rate limit bans
    now = time.time()
    last_sent = _resend_cooldowns.get(email, 0)
    elapsed = now - last_sent

    if elapsed < COOLDOWN_SECONDS:
        remaining = int(COOLDOWN_SECONDS - elapsed)
        return jsonify({
            "error": "COOLDOWN_ACTIVE",
            "message": f"Please wait {remaining} seconds before requesting another email.",
            "message_ar": f"يرجى الانتظار {remaining} ثانية قبل إعادة إرسال رابط التأكيد.",
            "remaining_seconds": remaining
        }), 429

    EMAIL_REDIRECT_URL = get_email_redirect_url()
    supabase = get_supabase_client()

    try:
        response = supabase.auth.resend({
            "type": "signup",
            "email": email,
            "options": {
                "email_redirect_to": EMAIL_REDIRECT_URL
            }
        })

        # Check if response object has error
        if hasattr(response, "error") and response.error:
            raise Exception(str(response.error))

        # Only update cooldown when Supabase call actually succeeds
        _resend_cooldowns[email] = time.time()

        return jsonify({
            "success": True,
            "message": "Verification email resent successfully. Please check your inbox.",
            "message_ar": "تم إعادة إرسال رابط التأكيد بنجاح! يرجى فحص بريدك الإلكتروني.",
            "cooldown_seconds": COOLDOWN_SECONDS,
            "redirect_url": EMAIL_REDIRECT_URL
        }), 200

    except Exception as e:
        err_msg = str(e)

        # Handle rate limits from Supabase server
        if "rate limit" in err_msg.lower() or "over_email_send_rate_limit" in err_msg.lower() or "429" in err_msg:
            _resend_cooldowns[email] = time.time()  # Start cooldown
            return jsonify({
                "error": "RATE_LIMIT_EXCEEDED",
                "message": "Rate limit exceeded. Please wait a minute before trying again.",
                "message_ar": "تم تجاوز الحد المسموح لإرسال الرسائل. يرجى الانتظار دقيقة كاملة.",
                "remaining_seconds": 60
            }), 429

        # Handle user already confirmed
        if "already confirmed" in err_msg.lower() or "already_confirmed" in err_msg.lower():
            return jsonify({
                "error": "ALREADY_CONFIRMED",
                "message": "This email is already verified. You can sign in directly.",
                "message_ar": "تم تأكيد هذا البريد الإلكتروني بالفعل! يمكنك تسجيل الدخول مباشرة."
            }), 400

        # Handle non-existent user
        if "user not found" in err_msg.lower():
            return jsonify({
                "error": "USER_NOT_FOUND",
                "message": "No account found with this email. Please sign up first.",
                "message_ar": "لم يتم العثور على حساب بهذا البريد. يرجى إنشاء حساب جديد أولاً."
            }), 404

        return jsonify({
            "error": "RESEND_FAILED",
            "message": "Could not resend email",
            "message_ar": "تعذر إعادة إرسال رابط التأكيد حالياً. يرجى المحاولة بعد قليل."
        }), 400


@auth_bp.route("/forgot-password", methods=["POST"])
def forgot_password():
    """
    Send password reset email via Supabase.
    """
    data = request.get_json(silent=True) or {}
    email = data.get("email", "").strip().lower()

    if not email or not EMAIL_REGEX.match(email):
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": "Valid email address is required",
            "message_ar": "يرجى إدخال بريد إلكتروني صالح"
        }), 400

    supabase = get_supabase_client()
    base_url = get_app_base_url()
    reset_redirect_url = f"{base_url}/?recover=1"

    try:
        supabase.auth.reset_password_for_email(
            email,
            {"redirect_to": reset_redirect_url}
        )
        return jsonify({
            "success": True,
            "message": "If the email is registered, a password recovery link has been sent.",
            "message_ar": "إذا كان البريد مسجلاً، فقد تم إرسال رابط استعادة كلمة المرور إلى بريدك."
        }), 200
    except Exception as e:
        return jsonify({
            "error": "RESET_REQUEST_ERROR",
            "message": "Request failed",
            "message_ar": "حدث خطأ أثناء طلب استعادة كلمة المرور."
        }), 400


@auth_bp.route("/reset-password", methods=["POST"])
@token_required
def reset_password():
    """
    Update password securely using user's recovery access token.
    """
    data = request.get_json(silent=True) or {}
    password = data.get("password", "")
    confirm_password = data.get("confirm_password", "")

    valid_pwd, pwd_msg_en, pwd_msg_ar = validate_password_strength(password)
    if not valid_pwd:
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": pwd_msg_en,
            "message_ar": pwd_msg_ar
        }), 400

    if password != confirm_password:
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": "Passwords do not match",
            "message_ar": "كلمتا المرور غير متطابقتين"
        }), 400

    supabase = get_supabase_client()
    try:
        requests.put(os.environ["SUPABASE_URL"].rstrip("/") + "/auth/v1/user",
                     headers={"Authorization": "Bearer " + request.access_token, "apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"]},
                     json={"password": password}, timeout=15).raise_for_status()
        return jsonify({
            "success": True,
            "message": "Password updated successfully",
            "message_ar": "تم تغيير كلمة المرور بنجاح!"
        }), 200
    except Exception as e:
        return jsonify({
            "error": "PASSWORD_UPDATE_ERROR",
            "message": "Request failed",
            "message_ar": "حدث خطأ أثناء تحديث كلمة المرور."
        }), 400


@auth_bp.route("/me", methods=["GET"])
@token_required
def get_current_user():
    """
    Get the currently authenticated user's details.
    """
    user = request.current_user
    user_meta = user.user_metadata or {}
    return jsonify({
        "success": True,
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user_meta.get("full_name", ""),
            "role": profile_role(user, request.access_token),
            "email_confirmed_at": getattr(user, "email_confirmed_at", None),
            "created_at": user.created_at,
            "last_sign_in_at": user.last_sign_in_at
        }
    }), 200


# ============================================================
# Email Confirmation Landing Page Template
# Rendered at /auth/confirmed for desktop & mobile devices
# ============================================================
CONFIRMED_PAGE_TEMPLATE = """<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>تأكيد البريد الإلكتروني | مية مية</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800&family=Inter:wght@400;600;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --navy: #142B50;
      --blue: #2F6BFF;
      --sky: #E6EEFF;
      --pur: #7C5CFF;
      --bg: #F5F7FB;
      --card: #fff;
      --tx: #142B50;
      --mu: #64748B;
      --bd: #E2E8F0;
      --ok: #16A34A;
      --bad: #DC2626;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--tx);
      font-family: Cairo, Inter, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .top {
      background: var(--navy);
      color: #fff;
      padding: 14px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand {
      font-weight: 800;
      font-size: 22px;
      cursor: pointer;
    }
    .brand small {
      font-weight: 400;
      font-size: 13px;
      opacity: 0.7;
      margin-inline-start: 8px;
    }
    .btn {
      border: 0;
      border-radius: 10px;
      padding: 10px 20px;
      background: var(--blue);
      color: #fff;
      cursor: pointer;
      font-weight: 700;
      font-size: 15px;
      text-decoration: none;
      display: inline-block;
      text-align: center;
      transition: background 0.2s, transform 0.1s;
    }
    .btn:hover { background: #1E56DB; transform: translateY(-1px); }
    .btn.g { background: transparent; border: 1.5px solid currentColor; color: #fff; }
    .wrap {
      flex: 1;
      display: grid;
      place-items: center;
      padding: 24px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--bd);
      border-radius: 20px;
      padding: 36px 28px;
      max-width: 480px;
      width: 100%;
      text-align: center;
      box-shadow: 0 8px 30px rgba(20, 43, 80, 0.08);
    }
    .icon {
      font-size: 56px;
      line-height: 1;
      margin-bottom: 16px;
    }
    h1 {
      font-size: 24px;
      font-weight: 800;
      color: var(--navy);
      margin-bottom: 12px;
    }
    p {
      color: var(--mu);
      font-size: 15px;
      line-height: 1.7;
      margin-bottom: 24px;
    }
    .token-box {
      background: var(--sky);
      color: var(--blue);
      padding: 10px 16px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 20px;
      word-break: break-all;
      display: none;
    }
    .btn-submit {
      width: 100%;
      padding: 14px;
      font-size: 16px;
    }
    .footer {
      text-align: center;
      padding: 16px;
      color: var(--mu);
      font-size: 13px;
    }
  </style>
</head>
<body>
  <div class="top">
    <div class="brand" onclick="window.location.href='{{ app_base_url }}/index.html'">مية مية<small>MEYA MEYA</small></div>
    <button class="btn g" onclick="toggleLang()" id="langBtn">English</button>
  </div>

  <div class="wrap">
    <div class="card" id="statusCard">
      <div class="icon" id="statusIcon">⏳</div>
      <h1 id="statusTitle">جاري التحقق من الحساب...</h1>
      <p id="statusDesc">يرجى الانتظار لحظات ريثما يتم التحقق من رابط التأكيد.</p>
      <div class="token-box" id="tokenBox"></div>
      <a href="{{ app_base_url }}/index.html#login" class="btn btn-submit" id="actionBtn" style="display:none">تسجيل الدخول</a>
    </div>
  </div>

  <div class="footer">
    منصة مية مية التعليمية © {{ year }} · Meya Meya Educational Platform
  </div>

  <script>
    let curLang = 'ar';
    const appBase = "{{ app_base_url }}";

    function toggleLang() {
      curLang = curLang === 'ar' ? 'en' : 'ar';
      document.documentElement.lang = curLang;
      document.documentElement.dir = curLang === 'ar' ? 'rtl' : 'ltr';
      document.getElementById('langBtn').textContent = curLang === 'ar' ? 'English' : 'العربية';
      updateUI();
    }

    // Parse URL Hash fragments and query parameters
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    const fullParams = (hash.replace(/^#/, '&') + '&' + search.replace(/^\\?/, '&'));

    function getParam(name) {
      const match = fullParams.match(new RegExp('[&?]' + name + '=([^&]*)'));
      return match ? decodeURIComponent(match[1].replace(/\\+/g, ' ')) : null;
    }

    const hasError = getParam('error') || getParam('error_code');
    const errorDesc = getParam('error_description') || getParam('error');
    const accessToken = getParam('access_token');
    const refreshToken = getParam('refresh_token');
    const type = getParam('type');

    // Store tokens in localStorage so the user is signed in
    if (accessToken) {
      try {
        localStorage.setItem('sb-aiaidquebhettcqjrzlb-auth-token', JSON.stringify({
          access_token: accessToken,
          refresh_token: refreshToken,
          expires_at: Math.floor(Date.now() / 1000) + 3600
        }));
      } catch (e) {}
    }

    let isSuccess = false;

    if (hasError) {
      isSuccess = false;
    } else {
      // Supabase verified successfully
      isSuccess = true;
    }

    function updateUI() {
      const icon = document.getElementById('statusIcon');
      const title = document.getElementById('statusTitle');
      const desc = document.getElementById('statusDesc');
      const btn = document.getElementById('actionBtn');

      if (isSuccess) {
        icon.textContent = '✅';
        icon.style.color = 'var(--ok)';
        title.textContent = curLang === 'ar' ? 'تم تأكيد بريدك الإلكتروني بنجاح!' : 'Email Verified Successfully!';
        desc.textContent = curLang === 'ar'
          ? 'أهلاً بك في منصة مية مية! تم تفعيل حسابك بنجاح. يمكنك الآن تسجيل الدخول ومتابعة دراستك.'
          : 'Welcome to Meya Meya! Your account has been verified successfully. You can now sign in and start learning.';
        btn.textContent = curLang === 'ar' ? 'الذهاب لتسجيل الدخول' : 'Go to Sign In';
        btn.href = appBase + '/index.html#login';
        btn.style.display = 'inline-block';
      } else {
        icon.textContent = '❌';
        icon.style.color = 'var(--bad)';
        title.textContent = curLang === 'ar' ? 'فشل تأكيد البريد الإلكتروني' : 'Email Verification Failed';
        desc.textContent = curLang === 'ar'
          ? (errorDesc ? ('خطأ: ' + errorDesc) : 'رابط التأكيد منتهي الصلاحية أو غير صالح. يرجى طلب رابط تأكيد جديد.')
          : (errorDesc ? ('Error: ' + errorDesc) : 'The verification link has expired or is invalid. Please request a new confirmation link.');
        btn.textContent = curLang === 'ar' ? 'إعادة طلب رابط التأكيد' : 'Resend Verification Email';
        btn.href = appBase + '/index.html#verify_email';
        btn.style.display = 'inline-block';
      }
    }

    setTimeout(updateUI, 150);
  </script>
</body>
</html>
"""

@auth_bp.route("/confirmed", methods=["GET"])
def auth_confirmed_view():
    """
    Renders the email confirmation landing page.
    Compatible with desktop and Android mobile devices.
    """
    app_base_url = get_app_base_url()
    return render_template_string(
        CONFIRMED_PAGE_TEMPLATE,
        app_base_url=app_base_url,
        year=time.strftime("%Y")
    )
