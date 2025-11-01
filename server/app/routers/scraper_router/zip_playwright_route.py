# from fastapi import APIRouter, Query
# from app.scrapers.zip_playwright import scrape_zip_with_playwright
# from app.utils.write_jobs import write_jobs_csv

# router = APIRouter()

# @router.get("/run", summary="Scrape ZipRecruiter using Playwright")
# async def run_zip_playwright(location: str = Query("remote"), days: int = Query(15)):
#     jobs = await scrape_zip_with_playwright(location, days)
#     write_jobs_csv(jobs, folder_name="job_data", label="zip_playwright")
#     return {
#         "zip_scraper": len(jobs),
#         "status": "ZipRecruiter Playwright scrape complete"
#     }
import sys
import asyncio
from fastapi import APIRouter, Query, HTTPException

# Ensure event loop policy is set for Windows
if sys.platform == 'win32':
    try:
        policy = asyncio.get_event_loop_policy()
        if not isinstance(policy, asyncio.WindowsSelectorEventLoopPolicy):
            asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
            print("✅ Zip Playwright Route: Set Windows event loop policy")
    except Exception as e:
        print(f"⚠️ Warning setting event loop policy in route: {e}")

router = APIRouter()

@router.get("/run")
async def run_zip_playwright(
    location: str = Query(default="remote", description="Job location"),
    days: int = Query(default=15, description="Days back to search")
):
    """
    Run ZipRecruiter Playwright scraper
    
    Args:
        location: Job location (default: "remote")
        days: Number of days back to search (default: 15)
    
    Returns:
        JSON with job results
    """
    try:
        from app.scrapers.zip_playwright import crawl_ziprecruiter_playwright
        
        print(f"🔍 Starting ZipRecruiter Playwright scraper...")
        print(f"   Location: {location}")
        print(f"   Days: {days}")
        
        jobs = await crawl_ziprecruiter_playwright(location=location, days=days)
        
        return {
            "status": "success",
            "message": f"Successfully scraped {len(jobs)} jobs from ZipRecruiter",
            "jobs_count": len(jobs),
            "location": location,
            "days": days,
            "jobs": jobs
        }
    
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        print(f"❌ Error in ZipRecruiter Playwright scraper: {e}")
        print(error_trace)
        
        raise HTTPException(
            status_code=500,
            detail={
                "error": str(e),
                "message": "Failed to scrape ZipRecruiter with Playwright",
                "trace": error_trace
            }
        )

@router.get("/test")
async def test_playwright():
    try:
        from playwright.async_api import async_playwright
        
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            await browser.close()
        
        return {
            "status": "success",
            "message": "Playwright initialized successfully",
            "event_loop_policy": str(asyncio.get_event_loop_policy())
        }
    except Exception as e:
        return {
            "status": "error",
            "message": str(e),
            "event_loop_policy": str(asyncio.get_event_loop_policy())
        }
        