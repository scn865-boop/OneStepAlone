# resume_job_matcher.py
"""
Resume to Job Matching using Sentence Transformers and Supabase
Requires: pip install sentence-transformers supabase numpy
"""

from sentence_transformers import SentenceTransformer
from supabase import create_client, Client
import numpy as np
from typing import List, Dict, Optional, Any
import os

class ResumeJobMatcher:
    def __init__(self, supabase_url: str, supabase_key: str):
        """
        Initialize the matcher with Supabase credentials
        """
        self.supabase: Client = create_client(supabase_url, supabase_key)
        
        # Load sentence transformer model
        # Options: 'all-MiniLM-L6-v2' (fast, 384 dims), 'all-mpnet-base-v2' (better, 768 dims)
        self.model = SentenceTransformer('all-MiniLM-L6-v2')
        print(f"✅ Loaded model with embedding dimension: {self.model.get_sentence_embedding_dimension()}")
    
    def extract_text_from_resume(self, resume_text: str, resume_data: Optional[Dict] = None) -> str:
        if resume_text:
            return resume_text

        if not resume_data:
            raise ValueError("resume_data must be provided if resume_text is empty")

        text_parts = []

        if resume_data.get('skills'):
            text_parts.append(f"Skills: {resume_data['skills']}")

        if resume_data.get('education'):
            text_parts.append(f"Education: {resume_data['education']}")

        if resume_data.get('raw_text'):
            text_parts.append(resume_data['raw_text'])

        if resume_data.get('clean_text'):
            text_parts.append(resume_data['clean_text'])

        return " ".join(text_parts)
    
    def extract_text_from_job(self, job: Dict) -> str:
        """
        Extract relevant text from job posting for matching
        """
        text_parts = []
        
        # Add job title (weighted more heavily by repeating)
        if job.get('title'):
            text_parts.append(f"Job Title: {job['title']} {job['title']}")
        
        # Add company
        if job.get('company'):
            text_parts.append(f"Company: {job['company']}")
        
        # Add job description
        if job.get('job_description'):
            text_parts.append(f"Description: {job['job_description']}")
        
        # Add skills if available
        if job.get('skills'):
            if isinstance(job['skills'], dict):
                skills_text = " ".join(str(v) for v in job['skills'].values())
            else:
                skills_text = str(job['skills'])
            text_parts.append(f"Required Skills: {skills_text}")
        
        # Add location
        if job.get('job_location'):
            text_parts.append(f"Location: {job['job_location']}")
        
        return " ".join(text_parts)
    
    def get_jobs_from_supabase(self, 
                               limit: int = 100, 
                               filters: Optional[Dict] = None) -> List[Dict]:
        """
        Fetch jobs from Supabase with optional filters
        """
        query = self.supabase.table('jobs').select('*')
        
        if filters:
            if filters.get('status'):
                query = query.eq('status', filters['status'])
            if filters.get('company'):
                query = query.eq('company', filters['company'])
            if filters.get('location'):
                query = query.ilike('job_location', f"%{filters['location']}%")
        
        query = query.limit(limit)
        response = query.execute()
        
        return response.data
    
    def compute_embeddings(self, texts: List[str]) -> np.ndarray:
        """
        Compute embeddings for a list of texts
        """
        embeddings = self.model.encode(texts, convert_to_numpy=True)
        return embeddings
    
    def cosine_similarity(self, embedding1: np.ndarray, embedding2: np.ndarray) -> float:
        """
        Calculate cosine similarity between two embeddings
        """
        return np.dot(embedding1, embedding2) / (
            np.linalg.norm(embedding1) * np.linalg.norm(embedding2)
        )
    
    def match_resume_to_jobs(self, 
                            resume_text: str,
                            top_k: int = 10,
                            filters: Optional[Dict] = None,
                            min_similarity: float = 0.0) -> List[Dict]:
        """
        Match a resume to jobs in Supabase
        
        Args:
            resume_text: The resume text to match
            top_k: Number of top matches to return
            filters: Optional filters for job search
            min_similarity: Minimum similarity threshold (0-1)
        
        Returns:
            List of matched jobs with similarity scores
        """
        print("📄 Fetching jobs from Supabase...")
        jobs = self.get_jobs_from_supabase(filters=filters)
        
        if not jobs:
            print("⚠️ No jobs found in database")
            return []
        
        print(f"✅ Found {len(jobs)} jobs")
        
        # Extract text from jobs
        print("🔤 Extracting text from jobs...")
        job_texts = [self.extract_text_from_job(job) for job in jobs]
        
        # Compute embeddings
        print("🧮 Computing embeddings...")
        resume_embedding = self.compute_embeddings([resume_text])[0]
        job_embeddings = self.compute_embeddings(job_texts)
        
        # Calculate similarities
        print("📊 Calculating similarities...")
        similarities = [
            self.cosine_similarity(resume_embedding, job_emb)
            for job_emb in job_embeddings
        ]
        
        # Combine jobs with their similarity scores
        job_matches = []
        for job, similarity in zip(jobs, similarities):
            if similarity >= min_similarity:
                job_matches.append({
                    'job': job,
                    'similarity_score': float(similarity),
                    'match_percentage': float(similarity * 100)
                })
        
        # Sort by similarity (descending)
        job_matches.sort(key=lambda x: x['similarity_score'], reverse=True)
        
        # Return top K matches
        return job_matches[:top_k]
    
    def save_matches_to_supabase(
        self,
        user_id: str,
        resume_id: str,
        matches: List[Dict]
    ) -> Optional[List[Any]]:


        """
        Save match results to Supabase resume_comparisons table
        """
        comparisons = []
        
        for match in matches:
            job = match['job']
            comparison = {
                'user_id': user_id,
                'resume_id': resume_id,
                'job_id': job['id'],
                'match_score': int(match['match_percentage']),
                'matched_skills': {},  # You can extract this if needed
                'missing_skills': {},  # You can extract this if needed
            }
            comparisons.append(comparison)
        
        if comparisons:
            response = self.supabase.table('resume_comparisons').insert(comparisons).execute()
            print(f"✅ Saved {len(comparisons)} comparisons to database")
            return response.data
        
        return None


# Example usage
def main():
    SUPABASE_URL = os.getenv("NEXT_PUBLIC_SUPABASE_URL")
    SUPABASE_KEY = os.getenv("NEXT_PUBLIC_SUPABASE_ANON_KEY")

    if not SUPABASE_URL or not SUPABASE_KEY:
        raise ValueError("Supabase credentials are missing")

    matcher = ResumeJobMatcher(SUPABASE_URL, SUPABASE_KEY)
    
    # Example resume text
    resume_text = """
    Software Engineer with 5 years of experience in Python, JavaScript, and React.
    Skilled in building scalable web applications and RESTful APIs.
    Experience with AWS, Docker, and Kubernetes.
    Strong background in machine learning and data science.
    Bachelor's degree in Computer Science.
    """
    
    # Match resume to jobs
    print("\n🔍 Starting job matching...")
    matches = matcher.match_resume_to_jobs(
        resume_text=resume_text,
        top_k=10,
        filters={'status': 'open'},  # Optional: only search open positions
        min_similarity=0.3  # Only show matches above 30% similarity
    )
    
    # Display results
    print(f"\n✅ Found {len(matches)} matching jobs:\n")
    for i, match in enumerate(matches, 1):
        job = match['job']
        print(f"{i}. {job['title']} at {job.get('company', 'Unknown Company')}")
        print(f"   Match: {match['match_percentage']:.1f}%")
        print(f"   Location: {job.get('job_location', 'Not specified')}")
        print(f"   URL: {job.get('url', 'N/A')}")
        print()
    
    # Optional: Save to database
    matcher.save_matches_to_supabase(
        user_id="user-uuid",
        resume_id="resume-uuid",
        matches=matches
    )


if __name__ == "__main__":
    main()