from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List, Dict, Literal
import os
from dotenv import load_dotenv
from sentence_transformers import SentenceTransformer
from supabase import create_client, Client
import numpy as np
import openai
# import anthropic
from anthropic import Anthropic
import json


load_dotenv()

app = FastAPI(title="Enhanced Resume Job Matcher API")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class EnhancedResumeJobMatcher:
    def __init__(self, supabase_url: str, supabase_key: str):
        """Initialize matcher with Supabase and AI clients"""
        self.supabase: Client = create_client(supabase_url, supabase_key)
        
        # Load sentence transformer model
        self.model = SentenceTransformer('all-MiniLM-L6-v2')
        print(f"✅ Loaded embedding model: {self.model.get_sentence_embedding_dimension()} dims")
        
        # Initialize AI clients
        self.openai_client = openai.OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
        self.anthropic_client = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))
    
    def extract_text_from_resume(self, resume_data: Dict) -> str:
        """Extract comprehensive text from resume"""
        text_parts = []
        
        if resume_data.get('clean_text'):
            text_parts.append(resume_data['clean_text'])
        elif resume_data.get('raw_text'):
            text_parts.append(resume_data['raw_text'])
        elif resume_data.get('resume_text'):
            text_parts.append(resume_data['resume_text'])
        
        return " ".join(text_parts)
    
    def extract_text_from_job(self, job: Dict) -> str:
        """Extract comprehensive text from job posting"""
        text_parts = []
        
        if job.get('title'):
            text_parts.append(f"Title: {job['title']} {job['title']}")
        
        if job.get('company'):
            text_parts.append(f"Company: {job['company']}")
        
        if job.get('job_description'):
            text_parts.append(f"Description: {job['job_description']}")
        
        if job.get('skills'):
            if isinstance(job['skills'], dict):
                skills_text = " ".join(str(v) for v in job['skills'].values())
            else:
                skills_text = str(job['skills'])
            text_parts.append(f"Skills: {skills_text}")
        
        if job.get('job_location'):
            text_parts.append(f"Location: {job['job_location']}")
        
        return " ".join(text_parts)
    
    def compute_embeddings(self, texts: List[str]) -> np.ndarray:
        """Compute embeddings for texts"""
        return self.model.encode(texts, convert_to_numpy=True)
    
    def cosine_similarity(self, emb1: np.ndarray, emb2: np.ndarray) -> float:
        """Calculate cosine similarity"""
        return float(np.dot(emb1, emb2) / (np.linalg.norm(emb1) * np.linalg.norm(emb2)))
    
    def extract_skills(self, text: str, provider: Literal["openai", "anthropic"] = "anthropic") -> Dict:
        """Extract skills from resume/job using LLM"""
        prompt = f"""Extract all technical skills, soft skills, and qualifications from the following text.
Return as JSON with keys: technical_skills (list), soft_skills (list), qualifications (list), years_experience (number or null).

Text:
{text[:3000]}"""
        
        try:
            if provider == "openai":
                response = self.openai_client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=[{"role": "user", "content": prompt}],
                    response_format={"type": "json_object"}
                )
                content = response.choices[0].message.content
                if not content:
                    raise ValueError("OpenAI response content is empty")

                return json.loads(content)
            else:
                response = self.anthropic_client.messages.create(
                    model="claude-sonnet-4-20250514",
                    max_tokens=1024,
                    messages=[{"role": "user", "content": prompt}]
                )
                import json
                return json.loads(response.content[0].text)
        except Exception as e:
            print(f"Error extracting skills: {e}")
            return {"technical_skills": [], "soft_skills": [], "qualifications": []}
    
    def match_resume_to_jobs(self, 
                            resume_text: str,
                            top_k: int = 10,
                            min_similarity: float = 0.3,
                            filters: Optional[Dict] = None) -> List[Dict]:
        """Match resume to jobs using sentence transformers"""
        
        # Fetch jobs from Supabase
        query = self.supabase.table('jobs').select('*')
        
        if filters:
            if filters.get('status'):
                query = query.eq('status', filters['status'])
            if filters.get('company'):
                query = query.eq('company', filters['company'])
            if filters.get('location'):
                query = query.ilike('job_location', f"%{filters['location']}%")
        
        response = query.limit(100).execute()
        jobs = response.data
        
        if not jobs:
            return []
        
        print(f"✅ Found {len(jobs)} jobs to match")
        
        # Extract text and compute embeddings
        job_texts = [self.extract_text_from_job(job) for job in jobs]
        resume_embedding = self.compute_embeddings([resume_text])[0]
        job_embeddings = self.compute_embeddings(job_texts)
        
        # Calculate similarities
        matches = []
        for job, job_emb in zip(jobs, job_embeddings):
            similarity = self.cosine_similarity(resume_embedding, job_emb)
            
            if similarity >= min_similarity:
                matches.append({
                    'job': job,
                    'similarity_score': float(similarity),
                    'match_percentage': float(similarity * 100)
                })
        
        # Sort by similarity
        matches.sort(key=lambda x: x['similarity_score'], reverse=True)
        
        return matches[:top_k]
    
    def generate_cover_letter(self,
                            resume_text: str,
                            job: Dict,
                            user_name: str = "Applicant",
                            provider: Literal["openai", "anthropic"] = "anthropic",
                            tone: str = "professional") -> str:
        """Generate cover letter using OpenAI or Anthropic"""
        
        job_title = job.get('title', 'the position')
        company = job.get('company', 'your company')
        job_description = job.get('job_description', '')
        
        prompt = f"""Write a compelling cover letter for the following job application.

Job Title: {job_title}
Company: {company}
Job Description: {job_description[:1500]}

Candidate Resume Summary:
{resume_text[:2000]}

Requirements:
- Address to hiring manager at {company}
- Highlight relevant experience and skills from resume that match job requirements
- Show enthusiasm for the role and company
- Keep it concise (3-4 paragraphs)
- Use a {tone} tone
- Include candidate name: {user_name}
- Do not make up information not in the resume

Format as a proper business letter."""
        
        try:
            if provider == "openai":
                response = self.openai_client.chat.completions.create(
                    model="gpt-4o",
                    messages=[
                        {"role": "system", "content": "You are an expert career coach and cover letter writer."},
                        {"role": "user", "content": prompt}
                    ],
                    temperature=0.7
                )
                content = response.choices[0].message.content
                if not content:
                    raise ValueError("Response content is empty")

                return json.loads(content)
            else:
                response = self.anthropic_client.messages.create(
                    model="claude-sonnet-4-20250514",
                    max_tokens=2048,
                    messages=[{"role": "user", "content": prompt}]
                )
                return response.content[0].text
        except Exception as e:
            print(f"Error generating cover letter: {e}")
            return f"Error generating cover letter: {str(e)}"
    
    def analyze_match_quality(self,
                            resume_text: str,
                            job: Dict,
                            provider: Literal["openai", "anthropic"] = "anthropic") -> Dict:
        """Use LLM to provide detailed match analysis"""
        
        prompt = f"""Analyze how well this resume matches the job posting.

Job Title: {job.get('title')}
Company: {job.get('company')}
Job Description: {job.get('job_description', '')[:1500]}

Resume:
{resume_text[:2000]}

Provide analysis in JSON format with:
{{
  "overall_match": "excellent/good/fair/poor",
  "match_score": 0-100,
  "matched_skills": ["skill1", "skill2"],
  "missing_skills": ["skill1", "skill2"],
  "strengths": ["strength1", "strength2"],
  "gaps": ["gap1", "gap2"],
  "recommendations": ["tip1", "tip2"]
}}"""
        
        try:
            if provider == "openai":
                response = self.openai_client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=[{"role": "user", "content": prompt}],
                    response_format={"type": "json_object"}
                )
                content = response.choices[0].message.content
                if not content:
                    raise ValueError("Response content is empty")

                return json.loads(content)
            else:
                response = self.anthropic_client.messages.create(
                    model="claude-sonnet-4-20250514",
                    max_tokens=1024,
                    messages=[{"role": "user", "content": prompt}]
                )
                import json
                return json.loads(response.content[0].text)
        except Exception as e:
            print(f"Error analyzing match: {e}")
            return {"error": str(e)}


SUPABASE_URL = os.getenv("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise ValueError("Supabase credentials are missing")

matcher = EnhancedResumeJobMatcher(SUPABASE_URL, SUPABASE_KEY)
# Pydantic models
class MatchRequest(BaseModel):
    user_id: str
    resume_id: Optional[str] = None
    resume_text: Optional[str] = None
    top_k: int = 10
    min_similarity: float = 0.3
    filters: Optional[Dict] = None


class CoverLetterRequest(BaseModel):
    resume_id: Optional[str] = None
    resume_text: Optional[str] = None
    job_id: str
    user_name: str = "Applicant"
    provider: Literal["openai", "anthropic"] = "anthropic"
    tone: str = "professional"


class AnalyzeMatchRequest(BaseModel):
    resume_id: Optional[str] = None
    resume_text: Optional[str] = None
    job_id: str
    provider: Literal["openai", "anthropic"] = "anthropic"


# API Endpoints
@app.get("/")
async def root():
    return {"message": "Enhanced Resume Job Matcher API", "status": "running"}


@app.post("/match-resume")
async def match_resume(request: MatchRequest):
    """Match resume to jobs using sentence transformers"""
    try:
        # Get resume text
        if request.resume_text:
            resume_text = request.resume_text
        elif request.resume_id:
            response = matcher.supabase.table('resumes').select('*').eq('id', request.resume_id).single().execute()
            resume_data = response.data
            
            if not resume_data:
                raise HTTPException(status_code=404, detail="Resume not found")
            
            resume_text = matcher.extract_text_from_resume(resume_data)
        else:
            raise HTTPException(status_code=400, detail="Either resume_id or resume_text required")
        
        # Match resume to jobs
        matches = matcher.match_resume_to_jobs(
            resume_text=resume_text,
            top_k=request.top_k,
            min_similarity=request.min_similarity,
            filters=request.filters
        )
        
        return {
            "success": True,
            "matches": matches,
            "count": len(matches)
        }
    
    except Exception as e:
        print(f"Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/generate-cover-letter")
async def generate_cover_letter(request: CoverLetterRequest):
    """Generate cover letter for a job using LLM"""
    try:
        # Get resume text
        if request.resume_text:
            resume_text = request.resume_text
        elif request.resume_id:
            response = matcher.supabase.table('resumes').select('*').eq('id', request.resume_id).single().execute()
            resume_data = response.data
            
            if not resume_data:
                raise HTTPException(status_code=404, detail="Resume not found")
            
            resume_text = matcher.extract_text_from_resume(resume_data)
        else:
            raise HTTPException(status_code=400, detail="Either resume_id or resume_text required")
        
        # Get job details
        job_response = matcher.supabase.table('jobs').select('*').eq('id', request.job_id).single().execute()
        job = job_response.data
        
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
        
        # Generate cover letter
        cover_letter = matcher.generate_cover_letter(
            resume_text=resume_text,
            job=job,
            user_name=request.user_name,
            provider=request.provider,
            tone=request.tone
        )
        
        return {
            "success": True,
            "cover_letter": cover_letter,
            "job_title": job.get('title'),
            "company": job.get('company'),
            "provider": request.provider
        }
    
    except Exception as e:
        print(f"Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/analyze-match")
async def analyze_match(request: AnalyzeMatchRequest):
    """Get detailed match analysis using LLM"""
    try:
        # Get resume text
        if request.resume_text:
            resume_text = request.resume_text
        elif request.resume_id:
            response = matcher.supabase.table('resumes').select('*').eq('id', request.resume_id).single().execute()
            resume_data = response.data
            
            if not resume_data:
                raise HTTPException(status_code=404, detail="Resume not found")
            
            resume_text = matcher.extract_text_from_resume(resume_data)
        else:
            raise HTTPException(status_code=400, detail="Either resume_id or resume_text required")
        
        # Get job details
        job_response = matcher.supabase.table('jobs').select('*').eq('id', request.job_id).single().execute()
        job = job_response.data
        
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
        
        # Analyze match
        analysis = matcher.analyze_match_quality(
            resume_text=resume_text,
            job=job,
            provider=request.provider
        )
        
        return {
            "success": True,
            "analysis": analysis,
            "job_title": job.get('title'),
            "company": job.get('company')
        }
    
    except Exception as e:
        print(f"Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "model": "all-MiniLM-L6-v2",
        "embedding_dimension": matcher.model.get_sentence_embedding_dimension(),
        "ai_providers": {
            "openai": bool(os.getenv("OPENAI_API_KEY")),
            "anthropic": bool(os.getenv("ANTHROPIC_API_KEY"))
        }
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)