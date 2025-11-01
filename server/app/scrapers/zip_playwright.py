import os
import uuid
import traceback
import asyncio
import json
from datetime import datetime
from typing import List, Dict

from playwright.async_api import async_playwright, Page, Browser, TimeoutError as PlaywrightTimeoutError

from app.utils.common import TECH_KEYWORDS, LOCATION, PAGES_PER_KEYWORD, MAX_DAYS
from app.db.connect_database import get_db_connection
from app.db.cleanup import cleanup
from app.utils.write_jobs import write_jobs_csv
from app.utils.skills_engine import load_all_skills, extract_flat_skills, extract_skills_by_category
import hashlib

SKILLS = load_all_skills()
HEADLESS_PATH = os.getenv("HEADLESS_PATH")


def insert_job_to_db(job: dict):
    """Insert job with proper error handling"""
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        print(f"➡️ Inserting: {job['title'][:50]} | {job.get('company', 'N/A')}")
        
        cur.execute("""
            INSERT INTO jobs (
                id, title, company, job_location, job_state, salary, site,
                date, applied, saved, url, job_description, search_term,
                category, priority, status, inserted_at, last_verified,
                skills, skills_by_category, user_id
            ) VALUES (
                %s, %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s,
                %s, %s, %s
            )
            ON CONFLICT (url) DO NOTHING
            RETURNING id
        """, (
            str(uuid.uuid4()),
            job["title"],
            job.get("company", "N/A"),
            job.get("job_location", LOCATION),
            job.get("job_state", LOCATION.lower()),
            job.get("salary", "N/A"),
            job["site"],
            job["date"],
            job.get("applied", False),
            job.get("saved", False),
            job["url"],
            job.get("job_description", ""),
            job.get("search_term", ""),
            job.get("category"),
            job.get("priority", 0),
            job.get("status", "new"),
            datetime.utcnow(),
            job.get("last_verified"),
            json.dumps(job.get("skills", [])),
            json.dumps(job.get("skills_by_category", {})),
            job.get("user_id")
        ))
        
        result = cur.fetchone()
        conn.commit()
        
        if result:
            print(f"✅ Inserted job ID: {result[0]}")
            return True
        else:
            print(f"⚠️ Duplicate job (skipped)")
            return False
            
    except Exception as e:
        print(f"❌ DB insert error: {e}")
        traceback.print_exc()
        return False
    finally:
        cur.close()
        conn.close()


async def crawl_ziprecruiter_playwright(
    location: str = LOCATION,
    pages: int = PAGES_PER_KEYWORD,
    days: int = MAX_DAYS,
    headless: bool = True
) -> List[Dict]:
    """
    Crawl ZipRecruiter using Playwright
    Two-phase approach: Extract all card data first, then process each job
    """
    base_url = "https://www.ziprecruiter.com"
    jobs = []
    seen_urls = set()
    inserted_count = 0
    
    browser = None
    playwright_instance = None

    try:
        print("🚀 Initializing Playwright browser...")
        playwright_instance = await async_playwright().start()
        
        launch_options = {
            "headless": headless,
            "args": [
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu"
            ]
        }
        
        if HEADLESS_PATH and os.path.isfile(HEADLESS_PATH):
            launch_options["executable_path"] = HEADLESS_PATH
        
        browser = await playwright_instance.chromium.launch(**launch_options)
        context = await browser.new_context(
            viewport={"width": 1920, "height": 1080},
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        )
        page = await context.new_page()
        print("✅ Playwright browser initialized\n")

        for keyword in TECH_KEYWORDS:
            print(f"🔍 Searching for '{keyword}' in '{location}'")

            for page_num in range(1, pages + 1):
                print(f"📄 Loading page {page_num}...")
                
                # ZipRecruiter URL format
                search_query = keyword.replace(" ", "+")
                location_query = location.replace(" ", "+")
                # ZipRecruiter uses 'page' parameter (1-indexed)
                url = f"{base_url}/jobs-search?search={search_query}&location={location_query}&page={page_num}"

                try:
                    await page.goto(url, wait_until="domcontentloaded", timeout=30000)
                    await page.wait_for_timeout(4000)
                    
                    # Try multiple possible selectors
                    found = False
                    for selector in ["article.job_result", ".job-listing", "div[data-job-id]"]:
                        try:
                            await page.wait_for_selector(selector, timeout=10000)
                            found = True
                            break
                        except:
                            continue
                    
                    if not found:
                        print(f"⚠️ No job cards selector found on page {page_num}")
                        continue
                    
                    await page.wait_for_timeout(2000)
                    
                except Exception as e:
                    print(f"⚠️ Error loading page {page_num}: {e}")
                    continue

                # PHASE 1: Extract ALL card data while on search results page
                cards = []
                for selector in ["article.job_result", ".job-listing", "div[data-job-id]", "article[class*='job']"]:
                    cards = await page.query_selector_all(selector)
                    if cards:
                        print(f"✅ Found {len(cards)} job cards using: {selector}")
                        break
                
                if not cards:
                    print(f"⚠️ No job cards found on page {page_num}")
                    continue

                card_data = []
                
                for idx, card in enumerate(cards):
                    try:
                        # Extract title
                        title = ""
                        for selector in ["h2.job_title a", "h2 a", ".job-title", "a.job_link", "h2"]:
                            title_elem = await card.query_selector(selector)
                            if title_elem:
                                title = (await title_elem.inner_text()).strip()
                                if title:
                                    break
                        
                        if not title:
                            continue

                        # Extract URL
                        job_url = ""
                        for selector in ["h2 a", "a[href*='/jobs/']", "a.job-title", "a.job_link", "a"]:
                            link_elem = await card.query_selector(selector)
                            if link_elem:
                                job_url = await link_elem.get_attribute("href") or ""
                                if job_url and "/jobs/" in job_url:
                                    break
                        
                        if not job_url:
                            continue
                        
                        if not job_url.startswith("http"):
                            job_url = base_url + job_url

                        # Skip duplicates
                        if job_url in seen_urls:
                            continue
                        seen_urls.add(job_url)

                        job_id = hashlib.md5(job_url.encode()).hexdigest()

                        # Extract company
                        company = "N/A"
                        for selector in [".hiring_company_text", ".company-name", ".company", "a[class*='company']"]:
                            company_elem = await card.query_selector(selector)
                            if company_elem:
                                company = (await company_elem.inner_text()).strip()
                                if company:
                                    break

                        # Extract location
                        location_text = location
                        for selector in [".location", ".job_location", "span[class*='location']", "address"]:
                            location_elem = await card.query_selector(selector)
                            if location_elem:
                                location_text = (await location_elem.inner_text()).strip()
                                if location_text:
                                    break

                        # Extract salary
                        salary = "N/A"
                        for selector in [".job_salary", ".salary", "span[class*='salary']", ".compensation"]:
                            salary_elem = await card.query_selector(selector)
                            if salary_elem:
                                salary_text = (await salary_elem.inner_text()).strip()
                                if salary_text and ("$" in salary_text or "k" in salary_text.lower()):
                                    salary = salary_text
                                    break

                        # Store extracted data
                        card_data.append({
                            "id": job_id,
                            "title": title,
                            "url": job_url,
                            "company": company,
                            "location": location_text,
                            "salary": salary,
                            "keyword": keyword
                        })

                    except Exception as e:
                        print(f"  ⚠️ Error extracting card {idx+1} data: {e}")
                        continue

                print(f"📦 Extracted {len(card_data)} job cards data\n")

                # PHASE 2: Process each job (navigate to detail pages)
                for idx, data in enumerate(card_data):
                    try:
                        print(f"  🔎 Processing ({idx+1}/{len(card_data)}): {data['title'][:50]}")
                        print(f"  🏢 Company: {data['company']}")
                        print(f"  📍 Location: {data['location']}")
                        if data['salary'] != "N/A":
                            print(f"  💰 Salary: {data['salary']}")

                        # Navigate to job detail page
                        description = ""
                        try:
                            await page.goto(data['url'], wait_until="domcontentloaded", timeout=30000)
                            await page.wait_for_timeout(3000)

                            # Extract description
                            desc_selectors = [
                                ".job_description",
                                "#job_description",
                                ".jobDescriptionSection",
                                ".jobDescriptionContent",
                                "div[class*='description']",
                                "[id*='description']"
                            ]
                            
                            for selector in desc_selectors:
                                try:
                                    desc_elem = await page.query_selector(selector)
                                    if desc_elem:
                                        description = await desc_elem.inner_text()
                                        if description and len(description) > 100:
                                            print(f"  ✅ Description: {len(description)} chars")
                                            break
                                except:
                                    continue

                        except Exception as e:
                            print(f"  ⚠️ Error loading detail page: {e}")

                        # Extract skills
                        flat_skills = []
                        categorized_skills = {}
                        if description and SKILLS:
                            flat_skills = extract_flat_skills(description, SKILLS.get("flat", []))
                            categorized_skills = extract_skills_by_category(
                                description,
                                SKILLS.get("matrix", {})
                            )
                            if flat_skills:
                                print(f"  📊 Skills extracted: {len(flat_skills)}")

                        # Build job object
                        job = {
                            "id": data['id'],
                            "title": data['title'],
                            "company": data['company'],
                            "job_location": data['location'],
                            "job_state": data['location'].lower(),
                            "date": datetime.today().date(),
                            "site": "ZipRecruiter",
                            "job_description": description,
                            "salary": data['salary'],
                            "url": data['url'],
                            "applied": False,
                            "saved": False,
                            "search_term": data['keyword'],
                            "skills": flat_skills,
                            "skills_by_category": categorized_skills,
                            "priority": min(len(flat_skills), 10),
                            "status": "new",
                            "category": None,
                            "inserted_at": datetime.utcnow(),
                            "last_verified": None,
                            "user_id": None
                        }

                        # Insert to database
                        if insert_job_to_db(job):
                            inserted_count += 1

                        jobs.append(job)

                    except Exception as e:
                        print(f"  ❌ Error processing job {idx+1}: {e}")
                        traceback.print_exc()
                        continue

                # Delay between pages
                await page.wait_for_timeout(3000)

    except Exception as e:
        print(f"❌ Critical error in Playwright crawler: {e}")
        traceback.print_exc()
    
    finally:
        try:
            if page:
                await page.close()
            if context:
                await context.close()
            if browser:
                await browser.close()
            if playwright_instance:
                await playwright_instance.stop()
        except Exception as e:
            print(f"⚠️ Error during cleanup: {e}")

        if jobs:
            write_jobs_csv(jobs, folder_name="job_data", label="ziprecruiter_playwright")
        
        cleanup(days)
        print(f"\n✅ Playwright scraper: {len(jobs)} jobs found, {inserted_count} inserted to DB")

    return jobs


if __name__ == "__main__":
    if os.name == 'nt':
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
    
    jobs = asyncio.run(crawl_ziprecruiter_playwright())
    print(f"\n🎉 Total jobs collected: {len(jobs)}")
    if jobs:
        print(f"Sample: {jobs[0]['title']} at {jobs[0]['company']}")
        print(f"Skills: {jobs[0]['skills'][:5]}")