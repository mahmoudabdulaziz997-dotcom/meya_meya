import os
from dotenv import load_dotenv
from supabase import create_client, Client

# Load environment variables from .env file
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY")

if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
    raise ValueError("Missing Supabase environment variables in backend/.env")

# Initialize global Supabase Client
supabase: Client = create_client(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
)

def get_supabase_client() -> Client:
    """Return the initialized Supabase client."""
    return supabase

def get_authenticated_client(access_token: str) -> Client:
    """
    Create a scoped client with user's JWT access token
    to respect Row Level Security (RLS) policies.
    """
    client: Client = create_client(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    if access_token:
        # Attach Bearer token to headers
        client.postgrest.auth(access_token)
    return client
