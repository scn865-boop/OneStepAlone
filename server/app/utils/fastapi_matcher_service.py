from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List, Dict
import os
from dotenv import load_dotenv
from resume_job_matcher import ResumeJobMatcher

load_dotenv()

SUPABASE_URL = os.getenv("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise ValueError("Supabase credentials are missing")

matcher = ResumeJobMatcher(supabase_url=SUPABASE_URL, supabase_key=SUPABASE_KEY)

app = FastAPI(title="Resume Job Matcher API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class MatchRequest(BaseModel):
    user_id: str
    resume_id: Optional[str] = None
    resume_text: Optional[str] = None
    top_k: int = 10
    min_similarity: float = 0.3
    filters: Optional[Dict] = None
    save_to_db: bool = False

class MatchResponse(BaseModel):
    success: bool
    matches: List[Dict]
    count: int

@app.get("/")
async def root():
    return {"message": "Resume Job Matcher API", "status": "running"}

@app.post("/match-resume", response_model=MatchResponse)
async def match_resume(request: MatchRequest):
    try:
        if request.resume_text:
            resume_text = request.resume_text
        elif request.resume_id:
            response = matcher.supabase.table('resumes').select('*').eq('id', request.resume_id).single().execute()
            resume_data = response.data
            if not resume_data:
                raise HTTPException(status_code=404, detail="Resume not found")
            resume_text = matcher.extract_text_from_resume("", resume_data)
        else:
            raise HTTPException(status_code=400, detail="Either resume_id or resume_text required")

        matches = matcher.match_resume_to_jobs(
            resume_text=resume_text,
            top_k=request.top_k,
            filters=request.filters,
            min_similarity=request.min_similarity
        )

        if request.save_to_db and request.resume_id:
            matcher.save_matches_to_supabase(
                user_id=request.user_id,
                resume_id=request.resume_id,
                matches=matches
            )

        return {
            "success": True,
            "matches": matches,
            "count": len(matches)
        }

    except Exception as e:
        print(f"Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/batch-match")
async def batch_match_resumes(user_id: str, top_k: int = 5):
    try:
        response = matcher.supabase.table('resumes').select('*').eq('user_id', user_id).execute()
        resumes = response.data

        if not resumes:
            raise HTTPException(status_code=404, detail="No resumes found for user")

        all_matches = {}

        for resume in resumes:
            resume_text = matcher.extract_text_from_resume("", resume)
            matches = matcher.match_resume_to_jobs(
                resume_text=resume_text,
                top_k=top_k,
                min_similarity=0.3
            )
            all_matches[resume['id']] = matches

            matcher.save_matches_to_supabase(
                user_id=user_id,
                resume_id=resume['id'],
                matches=matches
            )

        return {
            "success": True,
            "resumes_processed": len(resumes),
            "matches": all_matches
        }

    except Exception as e:
        print(f"Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "model": "all-MiniLM-L6-v2",
        "embedding_dimension": matcher.model.get_sentence_embedding_dimension()
    }