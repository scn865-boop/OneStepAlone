from fastapi import APIRouter, Query
from supabase import create_client
import os

router = APIRouter()

# Supabase client setup
url = os.getenv("SUPABASE_URL")
key = os.getenv("SUPABASE_ANON_KEY")
supabase = create_client(url, key)

@router.get("/resume/list")
async def list_resumes(user_id: str = Query(...)):
    """
    Returns all resumes for a given user.
    """
    try:
        response = supabase.table("resumes").select("*").eq("user_id", user_id).execute()
        return response.data
    except Exception as e:
        print("❌ Failed to fetch resumes:", e)
        return []