import base64
import hashlib
import json
import re
from cryptography.fernet import Fernet, InvalidToken
import os
from functools import wraps

import requests
from flask import Blueprint, Response, jsonify, request
from supabase_client import get_authenticated_client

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


def owned(lesson):
    client, role = client_and_role()
    rows = client.table("lessons").select("courses!inner(teacher_id)").eq("id", lesson).execute().data
    return rows and (role == "admin" or rows[0]["courses"]["teacher_id"] == request.current_user.id)


def cipher():
    key = hashlib.sha256(os.environ["GOOGLE_DRIVE_CLIENT_SECRET"].encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))


@drive_bp.post("/upload-session")
@token_required
@teacher_or_admin
def upload_session():
    """Create a Google Drive resumable session; only return an encrypted, user-scoped handle."""
    data = request.get_json(silent=True) or {}
    name, mime_type, size = data.get("name"), data.get("mime_type"), data.get("size")
    lesson = data.get("lesson_id")
    if not lesson or not owned(lesson):
        return jsonify(error="FORBIDDEN"), 403
    if mime_type not in ("video/mp4","video/webm","application/pdf","image/png","image/jpeg"):
        return jsonify(error="TYPE"), 400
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
            json={"name": name, "mimeType": mime_type, "appProperties": {"lesson": lesson, "teacher": request.current_user.id}}, timeout=20
        )
        response.raise_for_status()
        session_url = response.headers.get("Location")
        if not session_url:
            return jsonify({"error": "DRIVE_SESSION_ERROR", "message": "Google Drive did not return an upload session"}), 502
        payload = json.dumps([session_url, request.current_user.id, lesson, size, mime_type]).encode()
        return jsonify(handle=cipher().encrypt(payload).decode(), chunk_size=4194304)
    except requests.RequestException:
        return jsonify(error="DRIVE_SESSION_ERROR"), 502


@drive_bp.put("/chunk")
@token_required
@teacher_or_admin
def chunk():
    try:
        payload = cipher().decrypt(request.headers.get("X-Upload", "").encode(), ttl=86400)
        url, uid, lesson, size, mime = json.loads(payload)
    except (InvalidToken, KeyError):
        return jsonify(error="EXPIRED"), 400
    if uid != request.current_user.id or not owned(lesson):
        return jsonify(error="FORBIDDEN"), 403
    start = request.args.get("start", type=int)
    length = request.content_length or 0
    if start is None or start < 0 or length > 4194304 or start + length > size:
        return jsonify(error="RANGE"), 400
    span = f"{start}-{start+length-1}" if length else "*"
    try:
        result = requests.put(url, headers={"Content-Range": f"bytes {span}/{size}", "Content-Type": mime},
                              data=request.get_data(), timeout=65, allow_redirects=False)
        if result.status_code == 308:
            return jsonify(offset=int(result.headers.get("Range","-1").split("-")[-1])+1 if result.headers.get("Range") else 0)
        if result.status_code in (200, 201):
            return jsonify(file_id=result.json()["id"])
    except requests.RequestException:
        pass
    return jsonify(error="RETRY"), 502


@drive_bp.post("/register-file")
@token_required
@teacher_or_admin
def register_file():
    data = request.get_json(silent=True) or {}
    lesson, file_id = data.get("lesson_id"), data.get("file_id","")
    if not lesson or not re.fullmatch(r"[\w-]+",file_id) or not owned(lesson):
        return jsonify(error="FORBIDDEN"), 403
    try:
        response = requests.get("https://www.googleapis.com/drive/v3/files/"+file_id,
            params={"fields":"name,mimeType,size,appProperties,permissions(type),trashed"},
            headers={"Authorization":"Bearer "+access_token()}, timeout=20)
        response.raise_for_status()
        info = response.json()
    except (requests.RequestException, TypeError):
        return jsonify(error="DRIVE_METADATA"), 502
    if (info.get("appProperties") != {"lesson":lesson,"teacher":request.current_user.id}
            or info.get("trashed") or not info.get("permissions")
            or any(p["type"]!="user" for p in info["permissions"])):
        return jsonify(error="PRIVATE_FILE_REQUIRED"), 403
    client, _ = client_and_role()
    mime = info["mimeType"]
    if data.get("kind") == "solution":
        if not mime.startswith("video/"):
            return jsonify(error="VIDEO_REQUIRED"), 400
        client.table("materials").insert(dict(lesson_id=lesson, title=info["name"], kind="solution",
            storage_file_id=file_id, storage_file_name=info["name"], mime_type=mime, size_bytes=info["size"])).execute()
    elif mime.startswith("video/"):
        client.table("lessons").update(dict(video_provider="google_drive", video_file_id=file_id,
            video_file_name=info["name"], video_mime_type=mime, video_size_bytes=info["size"])).eq("id",lesson).execute()
    else:
        client.table("materials").insert(dict(lesson_id=lesson,title=info["name"],kind="pdf" if mime=="application/pdf" else "image",
            storage_file_id=file_id,storage_file_name=info["name"],mime_type=mime,size_bytes=info["size"])).execute()
    return jsonify(success=True)


@drive_bp.post("/viewer")
@token_required
def grant_viewer():
    """Opt-in: grant only the signed-in student's verified Google address."""
    if os.getenv("GOOGLE_DRIVE_AUTO_VIEWER") != "1":
        return jsonify(error="MANUAL_ACCESS"), 409
    student = request.current_user
    client, role = client_and_role()
    if role != "student" or not student.email or not student.email_confirmed_at:
        return jsonify(error="FORBIDDEN"), 403
    data = request.get_json(silent=True) or {}
    lesson, file_id = data.get("lesson_id"), data.get("file_id")
    if not isinstance(file_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", file_id) or not lesson:
        return jsonify(error="INVALID_FILE"), 400
    # RLS limits lessons to current enrollments. Never accept a recipient from the browser.
    rows = (client.table("lessons")
            .select("video_file_id,courses!inner(teacher_id),materials(storage_file_id)")
            .eq("id", lesson).execute().data)
    if not rows or file_id not in [rows[0]["video_file_id"], *[m["storage_file_id"] for m in rows[0]["materials"]]]:
        return jsonify(error="FORBIDDEN"), 403
    url = "https://www.googleapis.com/drive/v3/files/" + file_id
    try:
        token = access_token()
        if not token:
            return jsonify(error="DRIVE_NOT_CONFIGURED"), 503
        headers = {"Authorization": "Bearer " + token}
        response = requests.get(url, headers=headers, timeout=15,
                                params={"fields": "appProperties,trashed,permissions(type,emailAddress)"})
        response.raise_for_status()
        info = response.json()
        expected = {"teacher": rows[0]["courses"]["teacher_id"], "lesson": lesson}
        permissions = info.get("permissions") or []
        if (info.get("appProperties") != expected or info.get("trashed") or not permissions
                or any(p["type"] != "user" for p in permissions)):
            return jsonify(error="PRIVATE_FILE_REQUIRED"), 403
        if not any((p.get("emailAddress") or "").lower() == student.email.lower() for p in permissions):
            requests.post(url + "/permissions", headers=headers, timeout=20,
                          params={"sendNotificationEmail": "false"},
                          json={"role": "reader", "type": "user", "emailAddress": student.email}).raise_for_status()
    except requests.RequestException:
        return jsonify(error="ACCESS_FAILED"), 502
    return jsonify(success=True)


@drive_bp.post("/playback")
@token_required
def playback():
    """Issue a short-lived, same-origin cookie. No bearer credentials in URLs."""
    if os.getenv("DRIVE_TRACKED_PLAYER") != "1" or not os.getenv("GOOGLE_DRIVE_CLIENT_SECRET"):
        return jsonify(error="NOT_CONFIGURED"), 503
    response = jsonify(success=True)
    value = cipher().encrypt(("play:" + request.access_token).encode()).decode()
    response.set_cookie("mm_play", value, max_age=900, secure=True, httponly=True,
                        samesite="Strict", path="/api/drive/media/")
    return response


@drive_bp.delete("/media/session")
def end_playback():
    response = jsonify(success=True)
    response.delete_cookie("mm_play", path="/api/drive/media/")
    return response


@drive_bp.get("/media/<uuid:lesson>/<file_id>")
def media(lesson, file_id):
    if os.getenv("DRIVE_TRACKED_PLAYER") != "1" or not re.fullmatch("[A-Za-z0-9_-]+", file_id):
        return "", 404
    try:
        payload = cipher().decrypt(request.cookies.get("mm_play", "").encode(), ttl=900).decode()
        if not payload.startswith("play:"):
            return "", 401
    except (InvalidToken, KeyError):
        return "", 401
    lesson = str(lesson)
    try:
        client = get_authenticated_client(payload[5:])
        rows = (client.table("lessons").select("video_file_id,courses!inner(teacher_id),materials(kind,storage_file_id)")
                .eq("id", lesson).execute().data)
    except Exception:
        return "", 403
    if not rows or file_id not in [rows[0]["video_file_id"], *[m["storage_file_id"] for m in rows[0]["materials"] if m["kind"]=="solution"]]:
        return "", 403
    byte_range = request.headers.get("Range", "bytes=0-")
    if not re.fullmatch(r"bytes=[0-9]+-[0-9]*", byte_range):
        return "", 416
    try:
        token = access_token()
        if not token:
            return "", 503
        headers = {"Authorization": "Bearer " + token}
        url = "https://www.googleapis.com/drive/v3/files/" + file_id
        meta = requests.get(url, headers=headers, params={"fields":"appProperties,mimeType,trashed,permissions(type)"}, timeout=15)
        meta.raise_for_status()
        info = meta.json()
        if (info.get("appProperties") != dict(lesson=lesson, teacher=rows[0]["courses"]["teacher_id"])
                or info.get("mimeType") not in ("video/mp4","video/webm") or info.get("trashed")
                or not info.get("permissions") or any(p["type"]!="user" for p in info["permissions"])):
            return "", 403
        upstream = requests.get(url, params={"alt":"media"}, headers={**headers, "Range":byte_range},
                                stream=True, timeout=35)
        if upstream.status_code not in (200,206):
            upstream.close()
            return "", 416 if upstream.status_code==416 else 502
        response = Response(upstream.iter_content(128*1024), status=upstream.status_code,
                            content_type=info["mimeType"])
        response.call_on_close(upstream.close)
        for key in ("Content-Range","Content-Length","Accept-Ranges"):
            if key in upstream.headers:
                response.headers[key] = upstream.headers[key]
        response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
        return response
    except requests.RequestException:
        return "", 502
