import os
import logging
import uuid
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from dotenv import load_dotenv

# Load environment configuration
load_dotenv()

# Import routes
from routes.auth import auth_bp, auth_confirmed_view
from routes.users import users_bp
from routes.learning import learning_bp
from routes.drive import drive_bp
from supabase_client import get_supabase_client

# Frontend files directory (parent folder)
FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


def configured_origins():
    raw = os.getenv("FRONTEND_ORIGINS", os.getenv("FRONTEND_ORIGIN", ""))
    return [origin.strip() for origin in raw.split(",") if origin.strip() and origin.strip() != "*"]

def create_app():
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 4194304
    app.logger.setLevel(logging.INFO)

    # Configure CORS for frontend access
    CORS(
        app,
        resources={r"/api/*": {"origins": configured_origins()}},
        supports_credentials=True,
        allow_headers=["Content-Type", "Authorization", "X-Requested-With"],
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"]
    )

    # Register Blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(users_bp)
    app.register_blueprint(learning_bp)
    app.register_blueprint(drive_bp)

    @app.before_request
    def attach_request_id():
        request.request_id = str(uuid.uuid4())

    @app.after_request
    def add_request_id(response):
        response.headers["X-Request-ID"] = request.request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/api/config")
    def public_config():
        if not os.environ["SUPABASE_PUBLISHABLE_KEY"].startswith("sb_publishable_"):
            return jsonify(error="Invalid public configuration"), 503
        return jsonify(contact=os.getenv("PUBLIC_CONTACT_EMAIL",""), grading=os.getenv("ENABLE_GRADING")=="1" and bool(os.getenv("GEMINI_API_KEY")), tracked=os.getenv("DRIVE_TRACKED_PLAYER") == "1", url=os.environ["SUPABASE_URL"], key=os.environ["SUPABASE_PUBLISHABLE_KEY"])

    # Dedicated email confirmation success page: /auth/confirmed
    @app.route("/auth/confirmed", methods=["GET"])
    def confirmed():
        return auth_confirmed_view()

    # Health check route
    @app.route("/api/health", methods=["GET"])
    def health_check():
        db_status = "unavailable"
        try:
            supabase = get_supabase_client()
            supabase.table("profiles").select("id").limit(1).execute()
            db_status = "ok"
            return jsonify({
                "status": "healthy" if db_status == "ok" else "degraded",
                "service": "Meya Meya Flask Backend",
                "supabase_url": str(supabase.supabase_url),
                "database": db_status,
                "version": "1.0.0"
            }), 200
        except Exception as e:
            return jsonify({
                "status": "degraded",
                "database": db_status,
                "error": "Database health check failed"
            }), 503

    @app.route("/api/ready", methods=["GET"])
    def readiness_check():
        try:
            get_supabase_client().table("profiles").select("id").limit(1).execute()
            return jsonify({"ready": True, "database": "ok"}), 200
        except Exception:
            return jsonify({"ready": False, "database": "unavailable"}), 503

    @app.get("/sw.js")
    def service_worker():
        return send_from_directory(os.path.join(FRONTEND_DIR, "js"), "sw.js", max_age=0)

    # Serve Frontend UI directly from Flask for full mobile & desktop compatibility
    @app.route("/", methods=["GET"])
    @app.route("/index.html", methods=["GET"])
    @app.route("/meya-meya.html", methods=["GET"])
    def serve_index():
        return send_from_directory(FRONTEND_DIR, "index.html")

    @app.route("/css/<path:filename>", methods=["GET"])
    def serve_css(filename):
        return send_from_directory(os.path.join(FRONTEND_DIR, "css"), filename)

    @app.route("/js/<path:filename>", methods=["GET"])
    def serve_js(filename):
        return send_from_directory(os.path.join(FRONTEND_DIR, "js"), filename)

    # Custom Error Handlers returning clean JSON
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": "NOT_FOUND", "message": "Endpoint not found"}), 404

    @app.errorhandler(405)
    def method_not_allowed(e):
        return jsonify({"error": "METHOD_NOT_ALLOWED", "message": "HTTP method not allowed"}), 405

    @app.errorhandler(500)
    def internal_error(e):
        app.logger.error("Request failed id=%s endpoint=%s", request.request_id, request.endpoint)
        return jsonify({"error": "SERVER_ERROR", "message": "An internal server error occurred"}), 500

    return app

app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    debug = os.getenv("FLASK_DEBUG", "0").lower() in ("1", "true", "yes")
    print(f"🚀 Meya Meya Flask Backend running on http://0.0.0.0:{port}")
    print(f"👉 Local Access:   http://localhost:{port}")
    print(f"👉 Mobile/LAN Access: http://10.0.0.104:{port}")
    app.run(host="0.0.0.0", port=port, debug=debug)
