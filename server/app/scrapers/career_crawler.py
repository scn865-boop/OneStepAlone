import time
import uuid
import traceback
from datetime import datetime

from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import InvalidSessionIdException
from app.scrapers.selenium_browser import configure_driver
from app.utils.common import TECH_KEYWORDS, LOCATION, PAGES_PER_KEYWORD, MAX_DAYS
from app.db.sync_jobs import insert_job_to_db
from app.db.cleanup import cleanup
from app.utils.write_jobs import write_jobs_csv
from app.utils.skills_engine import (
    load_all_skills,
    extract_flat_skills,
    extract_skills_by_category
)

SKILLS = load_all_skills()

def crawl_career_builder(location=LOCATION, pages=PAGES_PER_KEYWORD, days=MAX_DAYS):
    base_url = "https://www.careerbuilder.com"
    driver = configure_driver()
    jobs = []
    seen_urls = set()

    def safe_quit(d):
        if d is not None:
            try:
                d.quit()
            except Exception:
                pass

    def safe_restart():
        safe_quit(driver)
        return configure_driver()

    try:
        for keyword in TECH_KEYWORDS:
            print(f"\n🔍 Crawling '{keyword}' in '{location}'")
            for page in range(1, pages + 1):
                url = f"{base_url}/jobs?keywords={'+'.join(keyword.split())}&location={location}&page_number={page}"

                if driver is None or not getattr(driver, "session_id", None):
                    print("💥 Restarting WebDriver session...")
                    driver = safe_restart()

                try:
                    if driver is not None:
                        driver.get(url)
                        time.sleep(2)
                        WebDriverWait(driver, 10).until(
                            EC.presence_of_element_located((By.CSS_SELECTOR, "li.data-results-content-parent"))
                        )
                    else:
                        print("💥 Driver is None before .get(), skipping page")
                        continue
                except Exception as e:
                    print(f"⚠️ Error loading search page {page} for '{keyword}': {e}")
                    continue

                try:
                    if driver is not None:
                        cards = driver.find_elements(By.CSS_SELECTOR, "li.data-results-content-parent")
                    else:
                        print("💥 Driver is None before .find_elements(), skipping page")
                        continue
                except Exception as e:
                    print(f"⚠️ Failed to find job cards: {e}")
                    continue

                print(f"📄 Found {len(cards)} job cards on page {page}")

                for card in cards:
                    try:
                        if driver is None or not getattr(driver, "session_id", None):
                            raise InvalidSessionIdException("Dead session during card loop")

                        title = card.find_element(By.CSS_SELECTOR, ".data-results-title").text.strip()
                        spans = card.find_elements(By.CSS_SELECTOR, ".data-details span")
                        company = spans[0].text.strip() if spans else "N/A"
                        job_location = spans[1].text.strip() if len(spans) > 1 else location
                        job_state = job_location.lower()
                        href = card.find_element(By.CSS_SELECTOR, "a.job-listing-item").get_attribute("href") or ""
                        if not href or href in seen_urls:
                            continue
                        seen_urls.add(href)
                        job_url = href if href.startswith("http") else base_url + href

                        job = {
                            "id": str(uuid.uuid4()),
                            "title": title,
                            "company": company,
                            "job_location": job_location,
                            "job_state": job_state,
                            "date": datetime.today().date(),
                            "site": "CareerBuilder",
                            "job_description": "",
                            "salary": "N/A",
                            "url": job_url,
                            "applied": False,
                            "search_term": keyword,
                            "skills": [],
                            "skills_by_category": {},
                            "priority": 0,
                            "status": "new",
                            "category": None,
                            "inserted_at": datetime.utcnow(),
                            "last_verified": None,
                            "user_id": None
                        }

                        insert_job_to_db(job)
                        jobs.append(job)

                    except InvalidSessionIdException:
                        print("💥 Rebuilding driver mid-loop...")
                        driver = safe_restart()
                        break
                    except Exception as e:
                        print(f"❌ Error parsing job: {e}")
                        traceback.print_exc()
                        continue

    finally:
        safe_quit(driver)

        if jobs:
            write_jobs_csv(jobs, folder_name="job_data", label="careerbuilder")
        cleanup(days)
        print(f"\n✅ CareerBuilder crawler collected {len(jobs)} jobs.")

    return jobs

if __name__ == "__main__":
    crawl_career_builder()
