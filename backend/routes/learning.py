from functools import wraps
from flask import Blueprint, jsonify, request

from routes.auth import token_required
from supabase_client import get_authenticated_client

learning_bp = Blueprint("learning", __name__, url_prefix="/api/learning")


def client_and_role():
    client = get_authenticated_client(request.access_token)
    profile = client.table("profiles").select("role").eq("id", request.current_user.id).maybe_single().execute()
    return client, ((profile.data or {}).get("role", "student") if profile else "student")


def roles(*allowed):
    def decorator(fn):
        @wraps(fn)
        def wrapped(*args, **kwargs):
            try:
                _, role = client_and_role()
            except Exception:
                return jsonify({"error": "PROFILE_UNAVAILABLE", "message": "User profile is not available"}), 503
            if role not in allowed:
                return jsonify({"error": "FORBIDDEN", "message": "You do not have permission for this action"}), 403
            request.current_role = role
            return fn(*args, **kwargs)
        return wrapped
    return decorator


def drive_preview(file_id):
    return f"https://drive.google.com/file/d/{file_id}/preview" if file_id else None


@learning_bp.get("/courses")
@token_required
def courses():
    client, _ = client_and_role()
    result = client.table("courses").select("*, subjects(*)").order("created_at", desc=True).execute()
    return jsonify({"success": True, "courses": result.data or []})


@learning_bp.get("/courses/<course_id>/lessons")
@token_required
def course_lessons(course_id):
    client, _ = client_and_role()
    result = client.table("lessons").select("*").eq("course_id", course_id).order("position").execute()
    lessons = result.data or []
    for item in lessons:
        item["video_url"] = drive_preview(item.get("video_file_id")) if item.get("video_provider") == "google_drive" else None
    return jsonify({"success": True, "lessons": lessons})


@learning_bp.get("/lessons/<lesson_id>")
@token_required
def lesson(lesson_id):
    client, _ = client_and_role()
    result = client.table("lessons").select("*, courses(*)").eq("id", lesson_id).maybe_single().execute()
    if not result or not result.data:
        return jsonify({"error": "NOT_FOUND", "message": "Lesson not found"}), 404
    item = result.data
    item["video_url"] = drive_preview(item.get("video_file_id")) if item.get("video_provider") == "google_drive" else None
    return jsonify({"success": True, "lesson": item})


@learning_bp.post("/lessons")
@token_required
@roles("teacher", "admin")
def create_lesson():
    data = request.get_json(silent=True) or {}
    if not data.get("course_id") or not data.get("title"):
        return jsonify({"error": "VALIDATION_ERROR", "message": "course_id and title are required"}), 400
    client, _ = client_and_role()
    fields = ("course_id", "title", "title_ar", "description", "position", "video_provider", "video_file_id", "video_file_name", "video_mime_type", "video_size_bytes", "video_duration_seconds")
    payload = {key: data[key] for key in fields if key in data}
    result = client.table("lessons").insert(payload).execute()
    item = (result.data or [None])[0]
    if item and item.get("video_provider") == "google_drive":
        item["video_url"] = drive_preview(item.get("video_file_id"))
    return jsonify({"success": True, "lesson": item}), 201


@learning_bp.post("/progress")
@token_required
@roles("student")
def save_progress():
    data = request.get_json(silent=True) or {}
    if not data.get("lesson_id"):
        return jsonify({"error": "VALIDATION_ERROR", "message": "lesson_id is required"}), 400
    client, _ = client_and_role()
    row = {"student_id": request.current_user.id, "lesson_id": data["lesson_id"], "completed": bool(data.get("completed", False)), "watched_seconds": max(0, int(data.get("watched_seconds", 0)))}
    result = client.table("student_progress").upsert(row, on_conflict="student_id,lesson_id").execute()
    return jsonify({"success": True, "progress": (result.data or [row])[0]})


@learning_bp.get("/children/<child_id>/summary")
@token_required
@roles("parent", "admin")
def child_summary(child_id):
    client, role = client_and_role()
    if role == "parent":
        link = client.table("parent_children").select("child_id").eq("parent_id", request.current_user.id).eq("child_id", child_id).maybe_single().execute()
        if not link or not link.data:
            return jsonify({"error": "FORBIDDEN", "message": "This child is not linked to your account"}), 403
    profile = client.table("profiles").select("id,full_name,email,role").eq("id", child_id).maybe_single().execute()
    if not profile or not profile.data:
        return jsonify({"error": "NOT_FOUND", "message": "Student not found"}), 404
    grades = client.table("grades").select("*").eq("student_id", child_id).order("created_at", desc=True).execute()
    progress = client.table("student_progress").select("*").eq("student_id", child_id).order("updated_at", desc=True).execute()
    return jsonify({"success": True, "child": profile.data, "grades": grades.data or [], "progress": progress.data or []})


@learning_bp.post("/export")
@token_required
@roles("teacher", "admin")
def export_rows():
    """Format the already RLS-filtered rows displayed by the teacher."""
    from io import BytesIO
    from flask import send_file
    from openpyxl import Workbook
    from openpyxl.cell import WriteOnlyCell
    from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
    rows = request.get_json(silent=True)
    if not isinstance(rows, list) or not 1 <= len(rows) <= 20000 or any(
            not isinstance(row, list) or len(row)>12 for row in rows):
        return jsonify(error="INVALID_REPORT"), 400
    book = Workbook(write_only=True)
    sheet = book.create_sheet("Meya Meya")
    for row in rows:
        cells = []
        for value in row:
            cell = WriteOnlyCell(sheet, value=ILLEGAL_CHARACTERS_RE.sub("",str(value))[:500])
            cell.data_type = "s"  # Never interpret learner names or titles as formulas.
            cells.append(cell)
        sheet.append(cells)
    result = BytesIO()
    book.save(result)
    result.seek(0)
    return send_file(result, download_name="progress.xlsx", as_attachment=True)

@learning_bp.post("/suggest/<uuid:submission>")
@token_required
@roles("teacher")
def suggest(submission):
    import os
    from grading import generate
    if os.getenv("ENABLE_GRADING") != "1" or not os.getenv("GEMINI_API_KEY"):
        return jsonify(error="DISABLED"), 503
    try:
        generate(get_authenticated_client(request.access_token), str(submission))
    except PermissionError:
        return jsonify(error="LIMIT"), 429
    except Exception:
        from flask import current_app
        current_app.logger.warning("Grading unavailable; manual review required")
        return jsonify(error="MANUAL_REVIEW"), 422
    return jsonify(success=True)
