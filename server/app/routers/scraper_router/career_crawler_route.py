from fastapi import APIRouter, Query
from typing import Dict
from app.scrapers.career_crawler import crawl_career_builder
from app.utils.write_jobs import write_jobs_csv

router = APIRouter()

@router.get("/careerbuilder/run", summary="Scrape and crawl CareerBuilder")
def run_careerbuilder(
    location: str = Query("remote"),
    days: int = Query(15),
    debug: bool = Query(False)
) -> Dict:
    # Run the scraper
    jobs = crawl_career_builder(location=location, days=days)

    # Write to CSV
    write_jobs_csv(jobs, folder_name="job_data", label="careerbuilder")

    return {
        "jobs_found": len(jobs),
        "status": "careerbuilder complete"
    }
# from fastapi import APIRouter, Query, BackgroundTasks
# from pydantic import BaseModel
# from typing import List, Dict, Optional
# import time
# import asyncio
# from concurrent.futures import ThreadPoolExecutor

# from app.scrapers.career_crawler import crawl_career_builder
# from app.scrapers.career_crawler_playwright import crawl_career_builder_playwright
# from app.utils.write_jobs import write_jobs_csv
# from app.utils.skills_engine import load_all_skills

# SKILLS = load_all_skills()
# router = APIRouter()

# # Thread pool for running sync scrapers
# executor = ThreadPoolExecutor(max_workers=2)


# class CareerBuilderScraperRequest(BaseModel):
#     location: str = "remote"
#     days: int = 15
#     keywords: List[str] = []
#     debug: bool = False
#     priority: str = "medium"
#     max_results: int = 100
#     scraper_type: str = "selenium" 


# class CareerBuilderScraperResponse(BaseModel):
#     success: bool
#     jobs_found: int
#     jobs_saved: int
#     duration_seconds: float
#     message: str
#     status: str
#     scraper_name: str
#     scraper_type: str


# class ScraperStatusResponse(BaseModel):
#     scraper: str
#     status: str
#     active_jobs: int
#     last_run: Optional[str]
#     endpoints: Dict[str, str]
#     features: List[str]
#     available_scrapers: List[str]


# def run_selenium_scraper_sync(location: str, pages: int, days: int) -> List[Dict]:
#     """Run Selenium scraper synchronously"""
#     return crawl_career_builder(location=location, pages=pages, days=days)


# async def run_playwright_scraper_async(location: str, pages: int, days: int, headless: bool = True) -> List[Dict]:
#     """Run Playwright scraper asynchronously"""
#     return await crawl_career_builder_playwright(location=location, pages=pages, days=days, headless=headless)


# @router.post("/run", response_model=CareerBuilderScraperResponse, summary="Run CareerBuilder Crawler")
# async def run_career_builder_crawler(request: CareerBuilderScraperRequest) -> Dict:
#     """
#     Run CareerBuilder scraper with either Selenium or Playwright
    
#     - **location**: Job location to search (e.g., "remote", "New York, NY")
#     - **days**: Number of days to keep jobs in database
#     - **max_results**: Maximum number of pages to scrape per keyword
#     - **scraper_type**: Use "selenium" or "playwright" scraper
#     """
#     start_time = time.time()
    
#     try:
#         print(f"🚀 Starting {request.scraper_type} scraper...")
        
#         if request.scraper_type == "playwright":
#             # Run Playwright scraper directly with asyncio
#             jobs = await run_playwright_scraper_async(
#                 request.location,
#                 request.max_results,
#                 request.days
#             )
#             scraper_name = "career_builder_playwright"
#         else:  # selenium
#             # Run Selenium scraper in thread pool to avoid blocking
#             loop = asyncio.get_event_loop()
#             jobs = await loop.run_in_executor(
#                 executor,
#                 run_selenium_scraper_sync,
#                 request.location,
#                 request.max_results,
#                 request.days
#             )
#             scraper_name = "career_builder_selenium"
        
#         # Save to CSV
#         if jobs:
#             write_jobs_csv(jobs, folder_name="job_data", label=scraper_name)
        
#         duration = time.time() - start_time
#         total_jobs_found = len(jobs)
        
#         return {
#             "success": True,
#             "jobs_found": total_jobs_found,
#             "jobs_saved": total_jobs_found,
#             "duration_seconds": round(duration, 2),
#             "message": f"Successfully crawled {total_jobs_found} jobs from CareerBuilder using {request.scraper_type}",
#             "status": "completed",
#             "scraper_name": scraper_name,
#             "scraper_type": request.scraper_type
#         }
    
#     except Exception as e:
#         duration = time.time() - start_time
#         return {
#             "success": False,
#             "jobs_found": 0,
#             "jobs_saved": 0,
#             "duration_seconds": round(duration, 2),
#             "message": f"Error crawling CareerBuilder: {str(e)}",
#             "status": "failed",
#             "scraper_name": "career_builder",
#             "scraper_type": request.scraper_type
#         }


# @router.get("/run", response_model=CareerBuilderScraperResponse, summary="Run CareerBuilder Crawler (GET)")
# async def run_career_builder_crawler_get(
#     location: str = Query("remote", description="Job location to search"),
#     days: int = Query(15, ge=1, le=30, description="Number of days back to search"),
#     debug: bool = Query(False, description="Enable debug mode"),
#     keywords: str = Query("", description="Comma-separated keywords"),
#     max_results: int = Query(100, ge=1, le=500, description="Max results per keyword"),
#     scraper_type: str = Query("selenium", description="Scraper type: 'selenium' or 'playwright'")
# ) -> Dict:
#     """
#     Run CareerBuilder scraper via GET request
    
#     Example: /scrapers/careerbuilder/run?location=remote&scraper_type=selenium
#     """
#     keyword_list = [k.strip() for k in keywords.split(",") if k.strip()] if keywords else []
    
#     request = CareerBuilderScraperRequest(
#         location=location,
#         days=days,
#         keywords=keyword_list,
#         debug=debug,
#         max_results=max_results,
#         scraper_type=scraper_type
#     )
    
#     return await run_career_builder_crawler(request)


# @router.post("/run/selenium", response_model=CareerBuilderScraperResponse, summary="Run Selenium Scraper")
# async def run_selenium_only(request: CareerBuilderScraperRequest) -> Dict:
#     """Force use of Selenium scraper"""
#     request.scraper_type = "selenium"
#     return await run_career_builder_crawler(request)


# @router.post("/run/playwright", response_model=CareerBuilderScraperResponse, summary="Run Playwright Scraper")
# async def run_playwright_only(request: CareerBuilderScraperRequest) -> Dict:
#     """Force use of Playwright scraper"""
#     request.scraper_type = "playwright"
#     return await run_career_builder_crawler(request)


# @router.get("/status", response_model=ScraperStatusResponse, summary="Get CareerBuilder Crawler Status")
# async def get_career_builder_status() -> Dict:
#     """Get status of CareerBuilder scrapers"""
#     return {
#         "scraper": "career_builder",
#         "status": "active",
#         "active_jobs": 0,
#         "last_run": None,
#         "endpoints": {
#             "post": "/scrapers/careerbuilder/run",
#             "get": "/scrapers/careerbuilder/run?location=remote&scraper_type=selenium",
#             "selenium": "/scrapers/careerbuilder/run/selenium",
#             "playwright": "/scrapers/careerbuilder/run/playwright"
#         },
#         "features": [
#             "selenium_crawler",
#             "playwright_crawler",
#             "skill_extraction",
#             "description_extraction",
#             "csv_export",
#             "database_sync"
#         ],
#         "available_scrapers": ["selenium", "playwright"]
#     }


# @router.post("/test", summary="Test CareerBuilder Scraper (Quick)")
# async def test_scraper(scraper_type: str = Query("selenium", description="selenium or playwright")) -> Dict:
#     """
#     Quick test endpoint - scrapes only 1 page with 1 keyword
#     """
#     start_time = time.time()
    
#     try:
#         test_request = CareerBuilderScraperRequest(
#             location="remote",
#             days=7,
#             max_results=1,  # Only 1 page
#             scraper_type=scraper_type
#         )
        
#         result = await run_career_builder_crawler(test_request)
#         duration = time.time() - start_time
        
#         return {
#             "test_status": "completed",
#             "scraper_type": scraper_type,
#             "jobs_found": result["jobs_found"],
#             "duration_seconds": round(duration, 2),
#             "message": f"Test completed with {scraper_type} scraper"
#         }
    
#     except Exception as e:
#         return {
#             "test_status": "failed",
#             "scraper_type": scraper_type,
#             "jobs_found": 0,
#             "duration_seconds": round(time.time() - start_time, 2),
#             "message": f"Test failed: {str(e)}"
#         }


# # Background task support for async scraping
# @router.post("/run/async", summary="Run Scraper in Background")
# async def run_scraper_async(
#     background_tasks: BackgroundTasks,
#     request: CareerBuilderScraperRequest
# ) -> Dict:
#     """
#     Run scraper in background and return immediately
#     Useful for long-running scrapes from frontend
#     """
    
#     async def scraper_task_async():
#         """Background task wrapper for async execution"""
#         try:
#             if request.scraper_type == "playwright":
#                 jobs = await run_playwright_scraper_async(
#                     request.location, 
#                     request.max_results, 
#                     request.days
#                 )
#             else:
#                 # Run selenium in thread pool
#                 loop = asyncio.get_event_loop()
#                 jobs = await loop.run_in_executor(
#                     executor,
#                     run_selenium_scraper_sync,
#                     request.location,
#                     request.max_results,
#                     request.days
#                 )
            
#             if jobs:
#                 write_jobs_csv(jobs, folder_name="job_data", label=f"careerbuilder_{request.scraper_type}")
            
#             print(f"✅ Background scraper completed: {len(jobs)} jobs found")
#         except Exception as e:
#             print(f"❌ Background scraper failed: {e}")
    
#     # Add task to background
#     background_tasks.add_task(scraper_task_async)
    
#     return {
#         "success": True,
#         "message": f"CareerBuilder {request.scraper_type} scraper started in background",
#         "status": "running",
#         "scraper_type": request.scraper_type,
#         "note": "Check logs or database for results"
#     }
# from fastapi import APIRouter, Query
# from pydantic import BaseModel
# from typing import List, Dict
# import time
# from app.scrapers.career_crawler import crawl_career_builder
# from app.utils.write_jobs import write_jobs_csv
# from app.utils.skills_engine import load_all_skills

# SKILLS = load_all_skills()
# router = APIRouter()
# class CareerBuilderScraperRequest(BaseModel):
#     location: str = "remote"
#     days: int = 15
#     keywords: List[str] = []
#     debug: bool = False
#     priority: str = "medium"
#     max_results: int = 100
# class CareerBuilderScraperResponse(BaseModel):
#     success: bool
#     jobs_found: int
#     jobs_saved: int
#     duration_seconds: float
#     message: str
#     status: str
#     scraper_name: str = "career_builder"

# @router.post("/run", response_model=CareerBuilderScraperResponse, summary="Run CareerBuilder Crawler")
# async def run_career_builder_crawler(request: CareerBuilderScraperRequest) -> Dict:
#     start_time = time.time()

#     try:
#         jobs = crawl_career_builder(
#             location=request.location, 
#             pages=request.max_results, 
#             days=request.days
#         )
#         write_jobs_csv(jobs, folder_name="job_data", label="careerbuilder")

#         duration = time.time() - start_time
#         total_jobs_found = len(jobs)

#         return {
#             "success": True,
#             "jobs_found": total_jobs_found,
#             "jobs_saved": total_jobs_found,
#             "duration_seconds": round(duration, 2),
#             "message": f"Successfully crawled {total_jobs_found} jobs from CareerBuilder",
#             "status": "completed",
#             "scraper_name": "career_builder"
#         }

#     except Exception as e:
#         duration = time.time() - start_time
#         return {
#             "success": False,
#             "jobs_found": 0,
#             "jobs_saved": 0,
#             "duration_seconds": round(duration, 2),
#             "message": f"Error crawling CareerBuilder: {str(e)}",
#             "status": "failed",
#             "scraper_name": "career_builder"
#         }

# @router.get("/run", response_model=CareerBuilderScraperResponse, summary="Run CareerBuilder Crawler (GET)")
# async def run_career_builder_crawler_get(
#     location: str = Query("remote", description="Job location to search"),
#     days: int = Query(15, ge=1, le=30, description="Number of days back to search"),
#     debug: bool = Query(False, description="Enable debug mode"),
#     keywords: str = Query("", description="Comma-separated keywords"),
#     max_results: int = Query(100, ge=1, le=500, description="Max results per keyword")
# ) -> Dict:
#     keyword_list = [k.strip() for k in keywords.split(",") if k.strip()] if keywords else []

#     request = CareerBuilderScraperRequest(
#         location=location,
#         days=days,
#         keywords=keyword_list,
#         debug=debug,
#         max_results=max_results
#     )

#     return await run_career_builder_crawler(request)

# @router.get("/status", summary="Get CareerBuilder Crawler Status")
# async def get_career_builder_status() -> Dict:
#     return {
#         "scraper": "career_builder",
#         "status": "active",
#         "endpoints": {
#             "post": "/scrapers/career_builder/run",
#             "get": "/scrapers/career_builder/run?location=remote&days=15"
#         },
#         "features": [
#             "career_builder_crawler",
#             "csv_export"
#         ]
#     }