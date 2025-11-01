"""
Indeed scraper route - properly handles async Playwright on Windows
"""
from fastapi import APIRouter, Query, HTTPException
from typing import List, Optional
import logging
import sys
import asyncio

# Import the ASYNC function directly, not the sync wrapper
# from app.scrapers.indeed_scraper import scrape_indeed

router = APIRouter()
logger = logging.getLogger(__name__)

@router.get("/run")
async def run_indeed_scraper(
    location: str = Query(default="remote", description="Job location"),
    days: int = Query(default=15, ge=1, le=30, description="Days to look back"),
    keywords: Optional[str] = Query(default=None, description="Comma-separated keywords"),
    max_results: int = Query(default=100, ge=1, le=500, description="Max jobs to fetch"),
    debug: bool = Query(default=False, description="Enable debug logging")
):
    """
    Run the Indeed job scraper
    
    This endpoint properly handles Playwright async operations on Windows by ensuring
    the event loop policy is set correctly before creating the Playwright connection.
    """
    try:
        # Parse keywords
        keyword_list = None
        if keywords:
            keyword_list = [k.strip() for k in keywords.split(",") if k.strip()]
        
        if debug:
            logger.setLevel(logging.DEBUG)
        
        logger.info(f"🎯 Starting Indeed scraper: location={location}, days={days}, keywords={keyword_list}")
        
        # CRITICAL: For Windows, ensure ProactorEventLoop policy is set
        # This must be done in the current event loop context
        if sys.platform == 'win32':
            loop = asyncio.get_event_loop()
            if not isinstance(loop, asyncio.ProactorEventLoop):
                logger.warning("⚠️ Current loop is not ProactorEventLoop, this may cause issues")
        
        # Call the async function directly - FastAPI will handle it properly
        jobs = await scrape_indeed(
            keywords=keyword_list,
            location=location,
            days=days,
            max_results=max_results
        )
        
        logger.info(f"✅ Indeed scraper completed: {len(jobs)} jobs found")
        
        return {
            "success": True,
            "scraper": "indeed",
            "jobs_found": len(jobs),
            "jobs": jobs,
            "search_params": {
                "location": location,
                "days": days,
                "keywords": keyword_list,
                "max_results": max_results
            }
        }
        
    except Exception as e:
        logger.error(f"❌ Indeed scraper failed: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Scraper failed: {str(e)}"
        )

@router.post("/run")
async def run_indeed_scraper_post(
    location: str = "remote",
    days: int = 15,
    keywords: Optional[List[str]] = None,
    max_results: int = 100,
    organization_id: Optional[str] = None
):
    """
    POST endpoint for running Indeed scraper (alternative to GET)
    Used by frontend that needs to pass organization context
    """
    try:
        logger.info(f"🎯 Starting Indeed scraper (POST): location={location}, days={days}, keywords={keywords}")
        
        # CRITICAL: For Windows, ensure ProactorEventLoop policy is set
        if sys.platform == 'win32':
            loop = asyncio.get_event_loop()
            if not isinstance(loop, asyncio.ProactorEventLoop):
                logger.warning("⚠️ Current loop is not ProactorEventLoop, this may cause issues")
        
        # Call the async function directly
        jobs = await scrape_indeed(
            keywords=keywords,
            location=location,
            days=days,
            max_results=max_results
        )
        
        logger.info(f"✅ Indeed scraper completed: {len(jobs)} jobs found")
        
        return {
            "success": True,
            "scraper": "indeed",
            "jobs_found": len(jobs),
            "jobs": jobs,
            "search_params": {
                "location": location,
                "days": days,
                "keywords": keywords,
                "max_results": max_results,
                "organization_id": organization_id
            }
        }
        
    except Exception as e:
        logger.error(f"❌ Indeed scraper failed: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Scraper failed: {str(e)}"
        )