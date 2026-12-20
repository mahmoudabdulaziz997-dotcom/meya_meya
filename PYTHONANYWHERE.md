# Free PythonAnywhere deployment

This is the no-cost deployment option for the Flask application. It keeps the
existing Flask + Supabase architecture and serves the frontend from Flask.

## 1. Create the web app

1. Create a free PythonAnywhere account.
2. Open **Web** → **Add a new web app**.
3. Choose **Manual configuration** and Python 3.12.
4. Use the free `your-username.pythonanywhere.com` domain.

## 2. Clone the repository

In a Bash console:

```bash
cd ~
git clone https://github.com/mahmoudabdulaziz997-dotcom/meya_meya.git
cd ~/meya_meya/backend
python3.12 -m venv venv
./venv/bin/pip install -r requirements.txt
```

## 3. Configure the WSGI file

Replace `YOUR_USERNAME` with the PythonAnywhere username. In the Web tab,
open the generated WSGI file and use:

```python
import os
import sys

project_home = "/home/YOUR_USERNAME/meya_meya"
backend_home = os.path.join(project_home, "backend")
sys.path.insert(0, backend_home)

os.environ["SUPABASE_URL"] = "https://aiaidquebhettcqjrzlb.supabase.co"
os.environ["SUPABASE_PUBLISHABLE_KEY"] = "PASTE_YOUR_SUPABASE_PUBLISHABLE_KEY_HERE"
os.environ["FLASK_ENV"] = "production"
os.environ["FLASK_DEBUG"] = "0"
os.environ["APP_BASE_URL"] = "https://YOUR_USERNAME.pythonanywhere.com"
os.environ["FRONTEND_ORIGINS"] = "https://YOUR_USERNAME.pythonanywhere.com"
os.environ["TEACHER_SIGNUP_CODE"] = "SET_A_PRIVATE_CODE_HERE"

from wsgi import app as application
```

Never commit this WSGI file with real keys. Enter secrets only in the
PythonAnywhere configuration file.

## 4. Reload and test

Click **Reload** in the Web tab, then open:

```text
https://YOUR_USERNAME.pythonanywhere.com/api/health
```

The response should contain `"status": "healthy"` and `"database": "ok"`.

The free plan is suitable for an initial classroom test, but it has limited
resources and the free web app may expire after a period of inactivity. Keep
Supabase as the database and upgrade hosting only when student usage requires
it.
