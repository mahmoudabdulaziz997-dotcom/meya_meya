from flask import Blueprint, request, jsonify
from routes.auth import token_required
from supabase_client import get_supabase_client, get_authenticated_client

users_bp = Blueprint("users", __name__, url_prefix="/api/users")

@users_bp.route("/profile", methods=["GET"])
@token_required
def get_profile():
    """
    Fetch user profile from Supabase 'profiles' table using user's scoped token (RLS).
    """
    user = request.current_user
    token = request.access_token

    # Use authenticated client to enforce Supabase Row Level Security (RLS)
    client = get_authenticated_client(token)

    try:
        res = client.table("profiles").select("*").eq("id", user.id).single().execute()
        profile_data = res.data if res else None
        
        # Fallback to user metadata if profile row isn't found
        if not profile_data:
            meta = user.user_metadata or {}
            profile_data = {
                "id": user.id,
                "email": user.email,
                "full_name": meta.get("full_name", ""),
                "role": meta.get("role", "student"),
                "created_at": user.created_at
            }

        return jsonify({
            "success": True,
            "profile": profile_data
        }), 200

    except Exception as e:
        # If table doesn't exist yet or query fails, return metadata safely
        meta = user.user_metadata or {}
        return jsonify({
            "success": True,
            "profile": {
                "id": user.id,
                "email": user.email,
                "full_name": meta.get("full_name", ""),
                "role": meta.get("role", "student"),
                "created_at": user.created_at
            },
            "notice": "Profiles table queried with RLS fallback"
        }), 200


@users_bp.route("/profile", methods=["PUT"])
@token_required
def update_profile():
    """
    Update user profile data.
    Ensures students cannot elevate or modify their own role.
    """
    user = request.current_user
    token = request.access_token
    data = request.get_json(silent=True) or {}

    new_name = data.get("full_name", "").strip()
    if not new_name or len(new_name) < 3:
        return jsonify({
            "error": "VALIDATION_ERROR",
            "message": "Full name must be at least 3 characters"
        }), 400

    # Ensure role cannot be elevated by user
    if "role" in data:
        return jsonify({
            "error": "FORBIDDEN",
            "message": "Modifying user role is not allowed"
        }), 403

    client = get_authenticated_client(token)

    try:
        update_res = client.table("profiles").update({
            "full_name": new_name
        }).eq("id", user.id).execute()

        # Also update user metadata in Supabase Auth
        supabase = get_supabase_client()
        supabase.auth.update_user({
            "data": {"full_name": new_name}
        })

        return jsonify({
            "success": True,
            "message": "Profile updated successfully",
            "profile": update_res.data[0] if update_res.data else {"full_name": new_name}
        }), 200

    except Exception as e:
        return jsonify({
            "error": "UPDATE_FAILED",
            "message": str(e)
        }), 400
