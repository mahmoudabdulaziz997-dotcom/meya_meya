import os
from functools import wraps

import requests
from flask import Blueprint, jsonify, request

from routes.auth import token_required
from routes.learning import client_and_role

drive_bp = Blueprint("drive", __name__, url_prefix="/api/drive")
DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files"


def teacher_or_admin(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        try:
            _, role = client_and_role()
        except Exception:
            return jsonify({"error": "PROFILE_UNAVAILABLE", "message": "User profile is not available"}), 503
        if role not in ("teacher", "admin"):
            return jsonify({"error": "FORBIDDEN", "message": "Teacher permission is required"}), 403
        return fn(*args, **kwargs)
    return wrapped


def access_token():
    refresh = os.getenv("GOOGLE_DRIVE_REFRESH_TOKEN")
    client_id = os.getenv("GOOGLE_DRIVE_CLIENT_ID")
    client_secret = os.getenv("GOOGLE_DRIVE_CLIENT_SECRET")
    if not all((refresh, client_id, client_secret)):
        return None
    response = requests.post("https://oauth2.googleapis.com/token", data={
        "client_id": client_id, "client_secret": client_secret,
        "refresh_token": refresh, "grant_type": "refresh_token"
    }, timeout=20)
    response.raise_for_status()
    return response.json()["access_token"]


@drive_bp.get("/status")
@token_required
@teacher_or_admin
def status():
    configured = all(os.getenv(key) for key in ("GOOGLE_DRIVE_CLIENT_ID", "GOOGLE_DRIVE_CLIENT_SECRET", "GOOGLE_DRIVE_REFRESH_TOKEN"))
    return jsonify({"success": True, "configured": configured, "provider": "google_drive", "resumable": True})


@drive_bp.post("/upload-session")
@token_required
@teacher_or_admin
def upload_session():
    """Create a Google Drive resumable session; file bytes never pass through Flask."""
    data = request.get_json(silent=True) or {}
    name, mime_type, size = data.get("name"), data.get("mime_type"), data.get("size")
    if not name or not mime_type or not isinstance(size, int) or size < 1:
        return jsonify({"error": "VALIDATION_ERROR", "message": "name, mime_type and positive size are required"}), 400
    try:
        token = access_token()
        if not token:
            return jsonify({"error": "DRIVE_NOT_CONFIGURED", "message": "Google Drive OAuth is not configured on the server"}), 503
        response = requests.post(
            DRIVE_UPLOAD_URL,
            params={"uploadType": "resumable", "fields": "id,name,mimeType,size,webViewLink"},
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "X-Upload-Content-Type": mime_type, "X-Upload-Content-Length": str(size)},
            json={"name": name, "mimeType": mime_type}, timeout=20
        )
        response.raise_for_status()
        session_url = response.headers.get("Location")
        if not session_url:
            return jsonify({"error": "DRIVE_SESSION_ERROR", "message": "Google Drive did not return an upload session"}), 502
        return jsonify({"success": True, "session_url": session_url, "chunk_size": 8 * 1024 * 1024})
    except requests.RequestException as exc:
        return jsonify({"error": "DRIVE_SESSION_ERROR", "message": str(exc)}), 502


@drive_bp.post("/register-file")
@token_required
@teacher_or_admin
def register_file():
    data = request.get_json(silent=True) or {}
    if not data.get("lesson_id") or not data.get("file_id"):
        return jsonify({"error": "VALIDATION_ERROR", "message": "lesson_id and file_id are required"}), 400
    client, _ = client_and_role()
    fields = {"video_provider": "google_drive", "video_file_id": data["file_id"], "video_file_name": data.get("name"), "video_mime_type": data.get("mime_type"), "video_size_bytes": data.get("size")}
    result = client.table("lessons").update(fields).eq("id", data["lesson_id"]).execute()
    if not result.data:
        return jsonify({"error": "NOT_FOUND", "message": "Lesson not found or not owned by this teacher"}), 404
    return jsonify({"success": True, "lesson": result.data[0], "video_url": f"https://drive.google.com/file/d/{data['file_id']}/preview"})
