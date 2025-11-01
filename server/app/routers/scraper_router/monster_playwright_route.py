from fastapi import APIRouter, Query
from typing import Dict
# from app.models.scraper_models import ScraperRequest, ScraperResponse
from app.scrapers.monster_playwright import crawl_monster_playwright
from app.utils.common import LOCATION, PAGES_PER_KEYWORD
from app.utils.write_jobs import write_jobs_csv
import time
from pydantic import BaseModel
from typing import List, Optional
router = APIRouter()
class ScraperRequest(BaseModel):
    location: str = "remote"
    days: int = 15
    pages: int = 1               # ✅ Add this
    headless: bool = True        # ✅ Add this
    keywords: List[str] = []
    debug: bool = False
    priority: str = "medium"
    max_results: int = 100
    scraper_type: str = "selenium"

class ScraperResponse(BaseModel):
    success: bool
    jobs_found: int
    jobs_saved: int
    duration_seconds: float
    message: str
    status: str
    scraper_name: str
    scraper_type: str


class ScraperStatusResponse(BaseModel):
    scraper: str
    status: str
    active_jobs: int
    last_run: Optional[str]
    endpoints: Dict[str, str]
    features: List[str]
    available_scrapers: List[str]
@router.get("/run", summary="Scrape Monster jobs using Playwright")
async def run_monster_playwright(
    location: str = Query(LOCATION),
    pages: int = Query(PAGES_PER_KEYWORD)
):
    jobs = await crawl_monster_playwright(location=location, pages=pages)
    return {
        "total_jobs": len(jobs),
        "status": "Monster Playwright scrape complete"
    }

@router.post("/monster/run", response_model=ScraperResponse)
async def run_monster(request: ScraperRequest) -> Dict:
    """Run Monster Playwright scraper"""
    start_time = time.time()

    try:
        print(f"🚀 Starting Monster scraper...")
        jobs = await crawl_monster_playwright(
            location=request.location,
            pages=request.pages,
            days=request.days,
            headless=request.headless
        )

        if jobs:
            write_jobs_csv(jobs, folder_name="job_data", label="monster_playwright")

        duration = time.time() - start_time

        return {
            "success": True,
            "jobs_found": len(jobs),
            "jobs_saved": len(jobs),
            "duration_seconds": round(duration, 2),
            "message": f"Successfully crawled {len(jobs)} jobs from Monster",
            "status": "completed",
            "scraper_name": "monster_playwright",
            "scraper_type": request.scraper_type
        }

    except Exception as e:
        duration = time.time() - start_time
        return {
            "success": False,
            "jobs_found": 0,
            "jobs_saved": 0,
            "duration_seconds": round(duration, 2),
            "message": f"Error: {str(e)}",
            "status": "failed",
            "scraper_name": "monster_playwright",
            "scraper_type": request.scraper_type
        }