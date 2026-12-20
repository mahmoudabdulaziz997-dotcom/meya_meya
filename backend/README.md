# Meya Meya (مية مية) - Python Flask Backend with Supabase

Professional Python Flask backend integrating Supabase Authentication and PostgreSQL database for the Meya Meya educational platform.

---

## 1. Project Structure

```text
backend/
│
├── app.py                  # Main Flask application and blueprint registration
├── supabase_client.py      # Supabase Client initialization using official Python SDK
├── requirements.txt        # Python package dependencies
├── .env                    # Environment variables (Supabase URL, publishable key, origin)
├── .gitignore              # Ignores .env, virtualenv, and Python cache files
│
├── routes/
│   ├── __init__.py
│   ├── auth.py             # Auth endpoints: signup, login, logout, me, reset, resend
│   └── users.py            # User profile endpoints respecting RLS
│
└── README.md               # Backend documentation and API reference
```

---

## 2. Requirements & Setup

### Prerequisites
- Python 3.9+ installed on your system.

### Installation
From the `backend/` directory:

```bash
# 1. Create a Python virtual environment
python -m venv venv

# 2. Activate the virtual environment
# On Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# On Windows (CMD):
.\venv\Scripts\activate.bat
# On macOS / Linux:
source venv/bin/activate

# 3. Install required packages
pip install -r requirements.txt
```

---

## 3. Environment Variables (`.env`)

The `.env` file contains your configuration:

```env
SUPABASE_URL=https://aiaidquebhettcqjrzlb.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_u_rVCjXIzKg5TsTEJN1acg_6MccRHh9
FLASK_ENV=development
FRONTEND_ORIGIN=http://localhost:5173
PORT=5000
```

---

## 4. Run the Flask Server

```bash
python app.py
```

The server will start on: `http://localhost:5000`

Test health endpoint:
```bash
curl http://localhost:5000/api/health
```

---

## 5. API Endpoints Reference

### Authentication Endpoints (`/api/auth`)

| Method | Endpoint | Description | Protected |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Register student with name, email, password | No |
| `POST` | `/api/auth/login` | Authenticate user with email and password | No |
| `POST` | `/api/auth/logout` | Sign out user session | No |
| `POST` | `/api/auth/resend-verification` | Resend email verification link | No |
| `POST` | `/api/auth/forgot-password` | Send password reset email | No |
| `POST` | `/api/auth/reset-password` | Update password with recovery token | Yes (Bearer Token) |
| `GET` | `/api/auth/me` | Get current authenticated user details | Yes (Bearer Token) |

### User Profile Endpoints (`/api/users`)

| Method | Endpoint | Description | Protected |
|---|---|---|---|
| `GET` | `/api/users/profile` | Read profile data from Supabase `profiles` table | Yes (Bearer Token) |
| `PUT` | `/api/users/profile` | Update full name (role elevation blocked) | Yes (Bearer Token) |

---

## 6. Security Features

- **Row Level Security (RLS):** Authenticated requests use user JWTs so users can only access and update their own data.
- **Role Protection:** Default role is always `student`. Attempts to modify role via public endpoints are rejected with `403 Forbidden`.
- **Password Strength:** Enforces minimum 8 characters with lowercase, uppercase, and numbers.
- **CORS Configured:** Allows cross-origin requests from frontend hosts (`http://localhost:5173`, `http://localhost:5500`, etc.).
