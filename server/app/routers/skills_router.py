# app/routers/skills_router.py
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List
import logging
logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["skills"])


class ResumeMatchRequest(BaseModel):
    resume_text: str


class CompareResumeRequest(BaseModel):
    resume_text: str
    job_description: str


class JobDesc(BaseModel):
    text: str


@router.post("/flat-skills/extract")
def flat_skill_extract(payload: JobDesc):
    """Extract flat skills and categorized skills from job description text"""
    from fastapi import Request
    from app.utils.skills_engine import extract_flat_skills, extract_skills_by_category
    
    # Get skills from app state (set in main.py)
    try:
        from main import app
        SKILLS = app.state.skills
    except Exception as e:
        logger.error(f"Failed to get skills from app state: {e}")
        raise HTTPException(status_code=500, detail="Skills data not loaded")
    
    flat = extract_flat_skills(payload.text, SKILLS["flat"])
    categorized = extract_skills_by_category(payload.text, SKILLS["matrix"])
    
    return {
        "flat_skills": flat,
        "skills_by_category": categorized
    }


@router.post("/compare-resume")
def compare_resume(payload: CompareResumeRequest):
    """Compare a resume against a job description to find matched and missing skills"""
    from app.utils.skills_engine import extract_skills
    from main import app
    
    try:
        SKILLS = app.state.skills
    except Exception as e:
        logger.error(f"Failed to get skills from app state: {e}")
        raise HTTPException(status_code=500, detail="Skills data not loaded")
    
    resume_skills = extract_skills(payload.resume_text, SKILLS["combined_flat"])
    job_skills = extract_skills(payload.job_description, SKILLS["combined_flat"])
    
    matched = sorted(set(resume_skills) & set(job_skills))
    missing = sorted(set(job_skills) - set(resume_skills))
    score = round(100 * len(matched) / max(len(job_skills), 1))
    
    return {
        "matchScore": score,
        "matchedSkills": matched,
        "missingSkills": missing
    }


@router.post("/match-top-jobs")
def match_top_jobs(payload: ResumeMatchRequest):
    """Find top 10 matching jobs for a given resume"""
    from app.db.connect_database import supabase
    from app.utils.skills_engine import extract_skills
    from main import app
    
    try:
        SKILLS = app.state.skills
    except Exception as e:
        logger.error(f"Failed to get skills from app state: {e}")
        raise HTTPException(status_code=500, detail="Skills data not loaded")
    
    resume_skills = extract_skills(payload.resume_text, SKILLS["combined_flat"])
    jobs_response = supabase.table("jobs").select("id", "title", "company", "job_description").execute()
    jobs = jobs_response.data or []

    scored_jobs = []
    for job in jobs:
        job_text = job.get("job_description", "")
        job_skills = extract_skills(job_text, SKILLS["combined_flat"])
        overlap = set(resume_skills) & set(job_skills)
        missing = sorted(set(job_skills) - set(resume_skills))
        score = len(overlap)
        
        scored_jobs.append({
            "id": job["id"],
            "title": job["title"],
            "company": job["company"],
            "match_score": score,
            "matched_skills": sorted(overlap),
            "missing_skills": missing,
            "job_skills": sorted(job_skills),
            "resume_skills": sorted(resume_skills),
            "job_description": job_text
        })

    return sorted(scored_jobs, key=lambda x: x["match_score"], reverse=True)[:10]