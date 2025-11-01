from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
import undetected_chromedriver as uc
import time
from datetime import datetime, timedelta
import traceback
import random
import logging
from selenium.webdriver import ActionChains
from app.utils.skills_engine import load_all_skills, extract_flat_skills, extract_skills_by_category
from app.db.sync_jobs import insert_job_to_db
from app.utils.write_jobs import write_jobs_csv
import hashlib

# Set up logging
logger = logging.getLogger(__name__)

TECH_KEYWORDS = [
    "software engineer", 
]

LOCATION = "remote"
PAGES_PER_KEYWORD = 2
MAX_DAYS = 5
SKILLS = load_all_skills()

def generate_job_hash(title, company, location):
    """Generate unique hash for a job to prevent duplicates"""
    unique_string = f"{title.lower().strip()}|{company.lower().strip()}|{location.lower().strip()}"
    return hashlib.md5(unique_string.encode()).hexdigest()

def configure_driver(headless=True):
    """Configure Chrome driver with headless option"""
    try:
        options = uc.ChromeOptions()
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        options.add_argument("--disable-blink-features=AutomationControlled")
        options.add_argument("--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        
        if headless:
            options.add_argument("--headless=new")
            options.add_argument("--disable-gpu")
            options.add_argument("--window-size=1920,1080")
            logger.info("✅ Configuring driver in HEADLESS mode")
        else:
            logger.info("✅ Configuring driver in VISIBLE mode")
        
        driver = uc.Chrome(options=options, headless=headless, use_subprocess=True)
        time.sleep(1)
        logger.info("✅ Driver configured successfully")
        return driver
        
    except Exception as e:
        logger.error(f"❌ Failed to configure driver: {e}")
        logger.error(traceback.format_exc())
        raise

def scrape_snag_jobs(location=LOCATION, keywords=None, headless=True, skip_captcha=True):
    driver = None
    all_jobs = []
    seen_jobs = set()  # Track job hashes to prevent duplicates
    
    try:
        logger.info(f"🚀 Starting Snagajob scraper (headless={headless}, location={location})")
        search_keywords = keywords if keywords else TECH_KEYWORDS
        logger.info(f"📝 Using keywords: {search_keywords}")
        driver = configure_driver(headless=headless)
        if not driver:
            raise Exception("Driver failed to initialize")

        actions = ActionChains(driver)
        cutoff_date = datetime.today().date() - timedelta(days=MAX_DAYS)
        logger.info(f"📅 Will filter jobs from: {cutoff_date}")
        
        if not skip_captcha and not headless:
            print("🔐 Solve CAPTCHA if needed, then press Enter to continue...")
            input("⏸️ Waiting for CAPTCHA resolution...")

        for keyword in search_keywords:
            try:
                logger.info(f"\n{'='*50}")
                logger.info(f"🔍 Searching for: '{keyword}'")
                logger.info(f"{'='*50}")
                
                for page_num in range(1, PAGES_PER_KEYWORD + 1):
                    try:
                        jobs_on_page = scrape_page(
                            driver=driver,
                            keyword=keyword,
                            page_num=page_num,
                            location=location,
                            actions=actions,
                            cutoff_date=cutoff_date,
                            seen_jobs=seen_jobs
                        )
                        all_jobs.extend(jobs_on_page)
                        logger.info(f"✅ Page {page_num}: Found {len(jobs_on_page)} NEW jobs (Total: {len(all_jobs)})")
                        
                    except Exception as e:
                        logger.error(f"❌ Error on page {page_num} for '{keyword}': {e}")
                        logger.error(traceback.format_exc())
                        continue
                        
            except Exception as e:
                logger.error(f"❌ Error processing keyword '{keyword}': {e}")
                logger.error(traceback.format_exc())
                continue

    except Exception as e:
        logger.error(f"❌ Critical error in scrape_snag_jobs: {e}")
        logger.error(traceback.format_exc())
        raise
        
    finally:
        if driver:
            try:
                driver.quit()
                logger.info("🛑 Driver closed successfully")
            except Exception as e:
                logger.error(f"⚠️ Error closing driver: {e}")
    
    if all_jobs:
        try:
            write_jobs_csv(all_jobs, folder_name="job_data", label="snag_selenium")
            logger.info(f"💾 Saved {len(all_jobs)} jobs to CSV")
        except Exception as e:
            logger.error(f"⚠️ Failed to write CSV: {e}")

    logger.info(f"\n{'='*50}")
    logger.info(f"📊 FINAL RESULTS: {len(all_jobs)} UNIQUE jobs scraped")
    logger.info(f"📊 Duplicates prevented: {len(seen_jobs) - len(all_jobs)}")
    logger.info(f"{'='*50}\n")
    
    return all_jobs


def scrape_page(driver, keyword, page_num, location, actions, cutoff_date, seen_jobs):
    """Scrape a single page of job results"""
    jobs = []
    
    search_url = f"https://www.snagajob.com/search?q={'+'.join(keyword.split())}&w={location}&radius=20&page={page_num}"
    logger.info(f"\n🌐 Loading: {search_url}")
    
    driver.get(search_url)
    time.sleep(random.uniform(3.0, 4.5))

    try:
        WebDriverWait(driver, 15).until(
            EC.presence_of_element_located((By.TAG_NAME, "body"))
        )
        time.sleep(2)
        logger.info("✅ Page loaded successfully")
    except Exception as e:
        logger.error(f"❌ Page failed to load: {e}")
        raise

    job_cards = find_job_cards(driver)
    
    if not job_cards:
        logger.warning(f"⚠️ No job cards found on page {page_num}")
        return jobs
    
    logger.info(f"🎯 Found {len(job_cards)} job cards")

    for i, card in enumerate(job_cards):
        try:
            logger.info(f"\n👀 Processing job {i+1}/{len(job_cards)}")
            job = extract_job_details(driver, card, actions, keyword, cutoff_date, seen_jobs)
            
            if job:
                jobs.append(job)
                logger.info(f"✅ Saved: '{job['title']}' at {job['company']}")
                logger.info(f"   Skills: {', '.join(job['skills'][:5])}")
            else:
                logger.info(f"⏭️ Skipped job {i+1} (duplicate or too old)")
                
        except Exception as e:
            logger.error(f"⚠️ Failed to extract job {i+1}: {e}")
            continue
    
    return jobs


def find_job_cards(driver):
    """Find job cards using multiple selector strategies"""
    logger.info("🔍 Searching for job cards...")
    
    # Try to find container first
    possible_containers = [
        "div[class*='search']",
        "div.search-results",
        "div.job-results",
        "main",
        "div[role='main']"
    ]
    
    results_container = None
    for container_sel in possible_containers:
        try:
            container = driver.find_element(By.CSS_SELECTOR, container_sel)
            results_container = container
            logger.info(f"✅ Found container: {container_sel}")
            break
        except:
            continue
    
    # Try to find job cards
    job_card_selectors = [
        "button[data-test='job-card']",
        "div[data-test='job-card']",
        "button[class*='job-card']",
        "div[class*='job-card']",
        "[class*='JobCard']",
        "article"
    ]
    
    job_cards = []
    for selector in job_card_selectors:
        try:
            if results_container:
                cards = results_container.find_elements(By.CSS_SELECTOR, selector)
            else:
                cards = driver.find_elements(By.CSS_SELECTOR, selector)
            
            # Only accept if we found MORE than 1 card (actual job listings)
            if len(cards) > 1:
                job_cards = cards
                logger.info(f"✅ Using selector: '{selector}' ({len(cards)} cards)")
                return job_cards
        except:
            continue
    
    # Fallback: Try "Apply Now" buttons
    if len(job_cards) <= 1:
        logger.info("🔄 Trying Apply Now button fallback...")
        try:
            apply_buttons = driver.find_elements(By.XPATH, "//button[contains(text(), 'Apply Now')]")
            logger.info(f"Found {len(apply_buttons)} Apply Now buttons")
            
            job_cards = []
            seen_cards = set()
            
            for btn in apply_buttons:
                try:
                    # Find parent container
                    parent = btn
                    for _ in range(5):
                        parent = parent.find_element(By.XPATH, "..")
                        try:
                            # Check if this parent looks like a job card
                            parent.find_element(By.XPATH, ".//*[contains(@class, 'job') or contains(@class, 'title')]")
                            
                            # Use element's location as unique identifier
                            card_id = f"{parent.location['x']},{parent.location['y']}"
                            if card_id not in seen_cards:
                                job_cards.append(parent)
                                seen_cards.add(card_id)
                            break
                        except:
                            continue
                except:
                    continue
            
            logger.info(f"✅ Found {len(job_cards)} unique cards via Apply buttons")
            
        except Exception as e:
            logger.error(f"❌ Apply button fallback failed: {e}")
    
    return job_cards


def extract_job_details(driver, card, actions, keyword, cutoff_date, seen_jobs):
    """Extract details from a single job card"""
    try:
        # Scroll to card
        driver.execute_script(
            "arguments[0].scrollIntoView({ behavior: 'smooth', block: 'center' });",
            card
        )
        time.sleep(random.uniform(0.8, 1.5))
        
        # Move to card and click
        actions.move_to_element(card).pause(random.uniform(0.5, 1.2)).perform()
        time.sleep(random.uniform(0.3, 0.8))
        
        try:
            card.click()
        except:
            driver.execute_script("arguments[0].click();", card)
        
        time.sleep(random.uniform(1.5, 2.5))
        
        # Wait for detail drawer
        try:
            drawer = WebDriverWait(driver, 15).until(
                EC.presence_of_element_located((By.CSS_SELECTOR, 
                    "mat-drawer job-details, job-details, div.job-details, [class*='job-detail']"))
            )
            time.sleep(random.uniform(1.5, 3.0))
        except Exception as e:
            logger.warning(f"⚠️ Drawer didn't load: {e}")
            return None
        
        # Extract basic info
        description = drawer.text
        job_url = driver.current_url
        title = safe_find_text(drawer, "h2, h3, .job-title, h1, [class*='title']", "Unknown")
        company = safe_find_text(drawer, ".company-name, .job-company, [class*='company']", "Unknown")
        
        # Check for duplicates BEFORE processing further
        job_hash = generate_job_hash(title, company, job_url)
        if job_hash in seen_jobs:
            logger.info(f"🔄 Duplicate detected: '{title}' at {company}")
            return None
        
        # Add to seen jobs
        seen_jobs.add(job_hash)
        
        # Extract location
        try:
            location_el = drawer.find_element(By.XPATH, "//div[contains(text(),'Location')]")
            location_text = location_el.text.split("Location")[-1].strip()
        except:
            location_text = "Remote"
        
        job_state = location_text.split(",")[-1].strip() if "," in location_text else "N/A"
        
        # Extract salary
        try:
            salary_el = drawer.find_element(By.XPATH, "//div[contains(text(),'Verified Pay') or contains(text(),'Pay')]")
            salary = salary_el.text.split("Verified Pay")[-1].split("Pay")[-1].strip()
        except:
            salary = "N/A"
        
        # Extract skills
        flat_skills = extract_flat_skills(description, SKILLS["flat"])
        categorized_skills = extract_skills_by_category(description, SKILLS["matrix"])
        
        # Create job object
        job = {
            "title": title,
            "company": company,
            "job_location": location_text,
            "job_state": job_state,
            "date": datetime.today().date(),
            "site": "Snagajob",
            "job_description": description,
            "salary": salary,
            "url": job_url,
            "applied": False,
            "saved": False,
            "search_term": keyword,
            "category": None,
            "priority": None,
            "status": None,
            "inserted_at": datetime.utcnow().isoformat(),
            "last_verified": None,
            "skills": flat_skills,
            "skills_by_category": categorized_skills,
            "user_id": None
        }
        
        # Check date and insert
        if job["date"] >= cutoff_date:
            insert_job_to_db(job)
            return job
        else:
            logger.info(f"⏳ Job too old: {title}")
            # Remove from seen_jobs since we're not saving it
            seen_jobs.discard(job_hash)
            return None
            
    except Exception as e:
        logger.error(f"❌ Failed to extract job details: {e}")
        logger.error(traceback.format_exc())
        return None


def safe_find_text(element, selector, default="Unknown"):
    """Safely find text with fallback"""
    try:
        return element.find_element(By.CSS_SELECTOR, selector).text
    except:
        return default
