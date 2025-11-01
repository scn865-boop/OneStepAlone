import os
import time
import uuid
from datetime import datetime
from dotenv import load_dotenv
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException, NoSuchElementException, StaleElementReferenceException
from app.utils.skills_engine import (
    load_all_skills,
    extract_flat_skills,
    extract_skills_by_category
)
from app.db.sync_jobs import insert_job_to_db
from app.utils.write_jobs import write_jobs_csv

load_dotenv()
SKILLS = load_all_skills()
HEADLESS_PATH = os.getenv("HEADLESS_PATH")

def scrape_zip_with_selenium(location="remote", days=15, max_jobs=50):
    all_jobs = []
    processed_urls = set()
    
    chrome_options = Options()
    chrome_options.add_argument("--headless=new")
    chrome_options.add_argument("--no-sandbox")
    chrome_options.add_argument("--disable-dev-shm-usage")
    chrome_options.add_argument("--disable-gpu")
    chrome_options.add_argument("--window-size=1920,1080")
    chrome_options.add_argument("--disable-blink-features=AutomationControlled")
    chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
    chrome_options.add_experimental_option('useAutomationExtension', False)
    chrome_options.add_argument("--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
    
    if HEADLESS_PATH:
        chrome_options.binary_location = HEADLESS_PATH
    
    driver = None
    try:
        driver = webdriver.Chrome(options=chrome_options)
        wait = WebDriverWait(driver, 20)
        
        print(f"🔍 Navigating to ZipRecruiter...")
        driver.get("https://www.ziprecruiter.com/Search-Jobs-Near-Me")
        time.sleep(3)
        
        # Fill search form
        try:
            search_box = wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "input[name='search'], input[id='search'], input[placeholder*='job title']")))
            search_box.clear()
            search_box.send_keys("software engineer")
            print("✅ Entered search term")
            
            location_box = driver.find_element(By.CSS_SELECTOR, "input[name='location'], input[id='location'], input[placeholder*='location']")
            location_box.clear()
            location_box.send_keys(location)
            print(f"✅ Entered location: {location}")
            time.sleep(1)
            
            search_box.send_keys(Keys.RETURN)
            print("🔍 Submitted search")
            time.sleep(5)
            
        except Exception as e:
            print(f"⚠️ Search form error: {e}. Using direct URL...")
            driver.get(f"https://www.ziprecruiter.com/jobs-search?search=software+engineer&location={location}")
            time.sleep(5)
        
        # Wait for React to render
        try:
            wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "#react-serp-root, [class*='job'], article")))
            print("✅ Page loaded")
        except TimeoutException:
            print("⚠️ Timeout waiting for page")
        
        # Scroll to load more jobs
        for _ in range(3):
            driver.execute_script("window.scrollTo(0, document.body.scrollHeight);")
            time.sleep(2)
        
        # Find all job links
        job_links = []
        link_selectors = [
            "a[href*='/jobs/']",
            "a[href*='/job/']",
            "#react-serp-root a[href*='job']",
            "article a",
            "[data-testid*='job'] a"
        ]
        
        for selector in link_selectors:
            try:
                elements = driver.find_elements(By.CSS_SELECTOR, selector)
                for el in elements:
                    try:
                        href = el.get_attribute('href')
                        if href and ('/jobs/' in href or '/job/' in href):
                            # Skip navigation links
                            skip_keywords = ['post-a-job', 'search-jobs', 'employer', 'about', 'contact', 'help', 'login', 'register', 'signup', 'companies', 'salaries']
                            if not any(skip in href.lower() for skip in skip_keywords):
                                if href not in processed_urls:
                                    job_links.append(href)
                                    processed_urls.add(href)
                    except StaleElementReferenceException:
                        continue
                    except Exception as e:
                        continue
                
                if len(job_links) >= max_jobs:
                    break
            except Exception as e:
                print(f"⚠️ Selector {selector} error: {e}")
                continue
        
        # Remove duplicates
        job_links = list(dict.fromkeys(job_links))[:max_jobs]
        print(f"✅ Found {len(job_links)} unique job links")
        
        if not job_links:
            print("❌ No job links found")
            driver.save_screenshot("debug_zip_selenium.png")
            print("📸 Screenshot saved")
            return all_jobs
        
        # Process each job
        for idx, link in enumerate(job_links):
            try:
                print(f"\n🔍 [{idx+1}/{len(job_links)}] Processing: {link}")
                
                # Open in new tab
                driver.execute_script("window.open('');")
                driver.switch_to.window(driver.window_handles[-1])
                
                try:
                    driver.get(link)
                    time.sleep(3)
                    
                    # Extract job details
                    job_title = "N/A"
                    company_name = "Unknown"
                    location_text = location
                    salary = "N/A"
                    description = "Description not available"
                    
                    # Title
                    title_selectors = ["h1", "h2[class*='title']", "[class*='job-title']", "[class*='jobTitle']"]
                    for sel in title_selectors:
                        try:
                            title_el = driver.find_element(By.CSS_SELECTOR, sel)
                            text = title_el.text.strip()
                            if text and len(text) > 3:
                                job_title = text
                                break
                        except:
                            continue
                    
                    # Company
                    company_selectors = [
                        "[class*='company'] a",
                        "[class*='company']",
                        "[class*='hiring-company']",
                        "[class*='employer']",
                        "a[href*='company']"
                    ]
                    for sel in company_selectors:
                        try:
                            company_el = driver.find_element(By.CSS_SELECTOR, sel)
                            text = company_el.text.strip()
                            if text and len(text) > 1 and text != job_title:
                                company_name = text
                                break
                        except:
                            continue
                    
                    # Location
                    location_selectors = ["[class*='location']", "[class*='job-location']"]
                    for sel in location_selectors:
                        try:
                            loc_el = driver.find_element(By.CSS_SELECTOR, sel)
                            text = loc_el.text.strip()
                            if text:
                                location_text = text
                                break
                        except:
                            continue
                    
                    # Salary
                    salary_selectors = ["[class*='salary']", "[class*='compensation']", "[class*='pay']"]
                    for sel in salary_selectors:
                        try:
                            sal_el = driver.find_element(By.CSS_SELECTOR, sel)
                            text = sal_el.text.strip()
                            if text and ('$' in text or 'k' in text.lower() or 'hour' in text.lower()):
                                salary = text
                                break
                        except:
                            continue
                    
                    # Description
                    desc_selectors = [
                        "div.job_description",
                        "[class*='job-description']",
                        "[class*='jobDescription']",
                        "[class*='description']",
                        "main [class*='content']",
                        "article"
                    ]
                    for sel in desc_selectors:
                        try:
                            desc_el = driver.find_element(By.CSS_SELECTOR, sel)
                            text = desc_el.text.strip()
                            if len(text) > 100:
                                description = text
                                break
                        except:
                            continue
                    
                    print(f"📝 {job_title} at {company_name}")
                    
                    # Extract skills
                    flat_skills = extract_flat_skills(description, SKILLS["flat"])
                    skills_by_category = extract_skills_by_category(description, SKILLS["matrix"])
                    
                    # Create job object
                    job = {
                        "id": str(uuid.uuid4()),
                        "title": job_title,
                        "company": company_name,
                        "job_location": location_text,
                        "job_state": location,
                        "salary": salary,
                        "site": "ZipRecruiter",
                        "date": datetime.utcnow().date().isoformat(),
                        "applied": False,
                        "saved": False,
                        "url": link,
                        "job_description": description,
                        "search_term": "software engineer",
                        "category": None,
                        "priority": None,
                        "status": "new",
                        "inserted_at": datetime.utcnow(),
                        "last_verified": None,
                        "skills": flat_skills,
                        "skills_by_category": skills_by_category,
                        "user_id": None
                    }
                    
                    insert_job_to_db(job)
                    all_jobs.append(job)
                    print(f"✅ Added job #{len(all_jobs)}")
                    
                except Exception as e:
                    print(f"⚠️ Error processing job: {e}")
                finally:
                    # Close tab and return to main window
                    driver.close()
                    driver.switch_to.window(driver.window_handles[0])
                    time.sleep(1)
                
            except Exception as e:
                print(f"⚠️ Failed job {idx+1}: {e}")
                # Ensure we're back on main window
                while len(driver.window_handles) > 1:
                    driver.close()
                    driver.switch_to.window(driver.window_handles[0])
                continue
        
        print(f"\n✅ Selenium scraper completed. Found {len(all_jobs)} jobs")
        write_jobs_csv(all_jobs, folder_name="job_data", label="zip_selenium")
        return all_jobs
        
    except Exception as e:
        print(f"❌ Selenium scraper error: {e}")
        import traceback
        traceback.print_exc()
        return all_jobs
    finally:
        if driver:
            try:
                driver.quit()
            except:
                pass

if __name__ == "__main__":
    jobs = scrape_zip_with_selenium(location="remote", days=15, max_jobs=50)
    print(f"\n🎉 Total jobs scraped: {len(jobs)}")
