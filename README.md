# Meya Meya (مية مية) - Supabase Authentication System

This project contains the complete, fully functional authentication system for **Meya Meya (مية مية)** powered by **Supabase**.

---

## 1. Is it Supabase-based?

**Yes, 100%.**
- It integrates the official **Supabase JavaScript SDK v2** (`@supabase/supabase-js@2`).
- Real account creation with `supabase.auth.signUp()`.
- Real session persistence with Supabase JWT tokens via `localStorage`.
- Real email verification workflow with `supabase.auth.resend()`.
- Real password reset workflow with `supabase.auth.resetPasswordForEmail()` and `supabase.auth.updateUser()`.
- Real role-based access control and user metadata storage (`student`, `teacher`, `admin`).
- Database user profiles table with Row Level Security (RLS) policies.

---

## 2. How to Test It Right Now

You can test the platform directly in your browser:

### Option A: Open directly in your browser
1. Double click `meya-meya.html` in File Explorer or open it in Chrome/Edge/Firefox.
2. At the top of the screen, you will see a banner:
   - If Supabase keys are not set yet, it will display: `⚠️ Supabase Not Connected`.
   - Click the **⚙️ Setup Keys (إعداد المفاتيح)** button right in the banner.
   - Enter your `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
   - Click **Save & Connect (حفظ الاتصال)**. The banner will turn green: `⚡ Supabase Live`.
3. You can now register a real account, receive confirmation emails, log in, reset passwords, and test all protected routes!

### Option B: Using VS Code Live Server
1. In VS Code, right-click `meya-meya.html` and select **Open with Live Server**.
2. Live Server will serve the app at `http://127.0.0.1:5500/meya-meya.html`.

---

## 3. Configuration & Environment Variables

You have two ways to provide your Supabase credentials:

### Method 1: In the UI (Instant)
Click **⚙️ Setup Keys** in the header banner inside the web page, paste your keys, and click Save.

### Method 2: In `js/config.js` or `.env.example`
Edit `js/config.js` and set:
```javascript
const DEFAULT_SUPABASE_URL = 'https://YOUR_PROJECT_ID.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
```

> **Security Note:** Never expose the `service_role` secret key in frontend code. Only use the public `anon` key.

---

## 4. Supabase Setup (Database & SQL Migration)

1. Go to your [Supabase Dashboard](https://supabase.com/dashboard).
2. Open your project.
3. In the left sidebar, click **SQL Editor**.
4. Open the file `sql/001_create_profiles.sql` from this project, copy its contents, paste them into the SQL Editor, and click **Run**.

This migration creates:
- `public.profiles` table linked to `auth.users(id)`.
- Row Level Security (RLS) enabled.
- Read/Update policies ensuring users can only read and update their own data.
- Strict security preventing students from elevating their own role to admin.
- Automated trigger `handle_new_user()` that creates a profile row whenever a new user signs up.

---

## 5. Supabase Auth & Email Verification Settings

In your Supabase Dashboard:

### A. Redirect URLs
1. Go to **Authentication** > **URL Configuration**.
2. Set **Site URL** to your app's URL:
   - For local development: `http://localhost:5500/meya-meya.html` (or your local URL).
3. Under **Redirect URLs**, add:
   - `http://localhost:5500/meya-meya.html#auth_callback`
   - `http://localhost:5500/meya-meya.html#reset_password`
   - `http://127.0.0.1:5500/meya-meya.html#auth_callback`
   - `http://127.0.0.1:5500/meya-meya.html#reset_password`

### B. Email Templates
Go to **Authentication** > **Email Templates**:
- **Confirm signup**:
  - Subject: `مية مية | تأكيد حسابك / Confirm your Meya Meya account`
  - Body:
    ```html
    <h2>مرحباً بك في منصة مية مية (Meya Meya)</h2>
    <p>شكراً لإنشاء حسابك. اضغط على الزر التالي لتأكيد بريدك الإلكتروني والبدء في الدراسة:</p>
    <p><a href="{{ .ConfirmationURL }}" style="background:#2F6BFF;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;display:inline-block;font-weight:bold;">تأكيد الحساب / Confirm Account</a></p>
    <p>إذا لم تكن قد أنشأت هذا الحساب، يمكنك تجاهل هذا البريد بأمان.</p>
    ```
- **Reset Password**:
  - Subject: `مية مية | استعادة كلمة المرور / Reset your password`
  - Body:
    ```html
    <h2>استعادة كلمة المرور - مية مية</h2>
    <p>لقد تلقينا طلباً لإعادة تعيين كلمة المرور لحسابك. اضغط على الرابط التالي:</p>
    <p><a href="{{ .ConfirmationURL }}" style="background:#2F6BFF;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;display:inline-block;font-weight:bold;">إعادة تعيين كلمة المرور / Reset Password</a></p>
    ```

### C. SMTP for Production
By default, Supabase's built-in email service is rate-limited to 3-4 emails per hour for development. For production:
1. Go to **Project Settings** > **Authentication** > **SMTP Settings**.
2. Enable **Custom SMTP**.
3. Fill in your SMTP provider details (e.g. Resend, SendGrid, Amazon SES, or Brevo):
   - Host: e.g. `smtp.resend.com`
   - Port: `465` or `587`
   - User: `resend` (or your SMTP username)
   - Password: your SMTP API Key
   - Sender Name: `Meya Meya | مية مية`
   - Sender Email: `noreply@yourdomain.com`

---

## 6. Features Implemented

1. **Sign Up (`regS`):**
   - Full Name, Email, Password, Confirm Password.
   - Show/Hide password toggle buttons.
   - Password strength visual meter.
   - Client-side validation: Required fields, valid email format, minimum 8 characters with uppercase, lowercase, and numbers, password match validation.
   - Account creation via Supabase Auth with metadata (`full_name`, `role: 'student'`).
   - Redirect to email verification page when email confirmation is active.

2. **Email Verification (`verify_email`, `email_verified`, `email_verification_failed`):**
   - Professional verification pending page showing the user's email.
   - Resend verification button with an active 60-second cooldown timer.
   - Handling for expired / invalid links.
   - Success screen when email is confirmed.

3. **Login (`login`):**
   - Email & Password fields with Show/Hide toggle.
   - Remember Me option.
   - Forgot Password link.
   - Real authentication via Supabase.
   - Clear friendly error messages in Arabic and English (handling invalid credentials, unverified email, rate limits).
   - Demo mode quick-buttons preserved for instant testing without registration.

4. **Forgot & Reset Password (`forgot`, `reset_password`):**
   - Request reset link via email.
   - Reset password form with password confirmation and strength indicator.
   - Secure password update via Supabase.

5. **Session Management & Protected Routes:**
   - Persistent login state stored in localStorage.
   - Header displays authenticated user's name and role badge.
   - Automatic redirect: Unauthenticated users visiting dashboard, courses, assignments, or exams are blocked and redirected to Login with a notice.
   - Authenticated users attempting to visit Login or SignUp are redirected to their dashboard.

6. **Bilingual Experience (Arabic RTL & English LTR):**
   - Full Arabic (default) and English translations for every single auth element, form label, error message, button, and alert.
   - Instant language switcher in top bar.
   - Switching languages does **NOT** reset form fields or lose input data.
   - Direction dynamically switches between RTL and LTR.

7. **Design & Responsive UI:**
   - 100% matched to the original Meya Meya visual design and CSS variables.
   - Dark mode support.
   - Responsive design for mobile, tablet, and desktop.
   - Accessible ARIA labels and keyboard navigation.

---

## 7. File Structure

```
meya_meya/
├── meya-meya.html           # Main application with complete Supabase auth integration
├── meya-meya-simple.html    # Original simple standalone reference file
├── .env.example             # Example environment variable file
├── README.md                # Comprehensive documentation and setup guide
├── css/
│   └── auth.css             # Authentication UI styles matching platform design
├── js/
│   ├── meya-auth.js         # Unified zero-friction auth bundle (works with file:// and http://)
│   ├── config.js            # Supabase URL & Key configuration module
│   ├── supabase.js          # Supabase client initializer module
│   ├── i18n.js              # Bilingual auth translations dictionary
│   ├── validators.js        # Form validation rules (email, password strength, match)
│   ├── auth-service.js      # Supabase Auth API calls (signUp, signIn, signOut, reset, resend)
│   ├── auth-state.js        # User session manager and route protection
│   └── auth-pages.js        # Auth UI view templates and form event handlers
└── sql/
    └── 001_create_profiles.sql  # Supabase PostgreSQL schema with RLS & triggers
```
