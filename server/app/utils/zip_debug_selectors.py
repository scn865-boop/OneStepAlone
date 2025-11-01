import time
from selenium.webdriver.common.by import By
from app.utils.chrome_driver_helper import create_stable_chrome_driver, safe_quit_driver


def analyze_ziprecruiter_structure():
    """Analyze ZipRecruiter page structure and find all selectors"""
    driver = None
    try:
        print("🚀 Initializing Chrome WebDriver...")
        driver = create_stable_chrome_driver(headless=False, timeout=60)
        if not driver:
            print("❌ Failed to initialize WebDriver")
            return
        
        url = "https://www.ziprecruiter.com/jobs-search?search=software+developer&location=remote"
        print(f"\n📄 Loading: {url}")
        driver.get(url)
        time.sleep(5)
        
        print("\n" + "="*80)
        print("ANALYZING ZIPRECRUITER PAGE STRUCTURE")
        print("="*80)
        
        print("\n🔍 SEARCHING FOR JOB CARD CONTAINERS:")
        print("-" * 80)
        
        container_selectors = [
            "article.job_result",
            "[data-testid='job-card']",
            ".job-listing",
            "div[data-job-id]",
            "article[class*='job']",
            "li[class*='job']",
            "div[class*='job-card']",
            ".result",
            "[id^='job_']",
            "article",
            "li",
            "div[role='article']"
        ]
        
        found_containers = []
        for selector in container_selectors:
            try:
                elements = driver.find_elements(By.CSS_SELECTOR, selector)
                if elements:
                    print(f"✅ Found {len(elements)} elements with: {selector}")
                    found_containers.append((selector, elements))
                else:
                    print(f"❌ No elements found with: {selector}")
            except Exception as e:
                print(f"⚠️ Error with selector '{selector}': {e}")
        
        if not found_containers:
            print("\n❌ No job containers found! The page structure may have changed.")
            print("\n📸 Taking screenshot for manual inspection...")
            driver.save_screenshot("ziprecruiter_debug.png")
            print("Screenshot saved as: ziprecruiter_debug.png")
            
            print("\n📄 Saving page source for inspection...")
            with open("ziprecruiter_page_source.html", "w", encoding="utf-8") as f:
                f.write(driver.page_source)
            print("Page source saved as: ziprecruiter_page_source.html")
            return
        
        print("\n" + "="*80)
        print("ANALYZING FIRST JOB CARD IN DETAIL")
        print("="*80)
        
        best_selector, cards = found_containers[0]
        print(f"\nUsing container selector: {best_selector}")
        print(f"Number of cards found: {len(cards)}")
        
        if cards:
            first_card = cards[0]
            
            print("\n🏷️ ANALYZING TITLE SELECTORS:")
            print("-" * 80)
            
            title_selectors = [
                "h2.job_title a",
                "h2 a",
                "a.job-title",
                "[data-testid='job-title']",
                "h2",
                "h3",
                ".title",
                "a[href*='/jobs/']",
                ".job-link",
                "[class*='title']",
                "a.job_link"
            ]
            
            for selector in title_selectors:
                try:
                    elem = first_card.find_element(By.CSS_SELECTOR, selector)
                    text = elem.text.strip()
                    if text:
                        print(f"✅ {selector:40s} → '{text[:60]}'")
                    else:
                        print(f"⚠️ {selector:40s} → (empty)")
                except:
                    print(f"❌ {selector:40s} → Not found")
            
            print("\n🔗 ANALYZING LINK SELECTORS:")
            print("-" * 80)
            
            link_selectors = [
                "h2 a",
                "a[href*='/jobs/']",
                "a.job-title",
                "a.job-link",
                ".title a",
                "a[data-job-id]",
                "a"
            ]
            
            for selector in link_selectors:
                try:
                    elem = first_card.find_element(By.CSS_SELECTOR, selector)
                    href = elem.get_attribute("href")
                    if href:
                        print(f"✅ {selector:40s} → '{href[:80]}'")
                    else:
                        print(f"⚠️ {selector:40s} → (no href)")
                except:
                    print(f"❌ {selector:40s} → Not found")
            
            print("\n🏢 ANALYZING COMPANY SELECTORS:")
            print("-" * 80)
            
            company_selectors = [
                ".hiring_company_text",
                ".company-name",
                "[data-testid='company-name']",
                ".company",
                "span[class*='company']",
                "div[class*='company']",
                "a[class*='company']",
                ".job_company"
            ]
            
            for selector in company_selectors:
                try:
                    elem = first_card.find_element(By.CSS_SELECTOR, selector)
                    text = elem.text.strip()
                    if text:
                        print(f"✅ {selector:40s} → '{text[:60]}'")
                    else:
                        print(f"⚠️ {selector:40s} → (empty)")
                except:
                    print(f"❌ {selector:40s} → Not found")
            
            print("\n📍 ANALYZING LOCATION SELECTORS:")
            print("-" * 80)
            
            location_selectors = [
                ".location",
                "[data-testid='job-location']",
                "span[class*='location']",
                "div[class*='location']",
                ".job_location",
                "address"
            ]
            
            for selector in location_selectors:
                try:
                    elem = first_card.find_element(By.CSS_SELECTOR, selector)
                    text = elem.text.strip()
                    if text:
                        print(f"✅ {selector:40s} → '{text[:60]}'")
                    else:
                        print(f"⚠️ {selector:40s} → (empty)")
                except:
                    print(f"❌ {selector:40s} → Not found")
            
            print("\n💰 ANALYZING SALARY SELECTORS:")
            print("-" * 80)
            
            salary_selectors = [
                ".job_salary",
                ".salary",
                "[data-testid='salary']",
                "span[class*='salary']",
                "div[class*='salary']",
                ".compensation"
            ]
            
            for selector in salary_selectors:
                try:
                    elem = first_card.find_element(By.CSS_SELECTOR, selector)
                    text = elem.text.strip()
                    if text:
                        print(f"✅ {selector:40s} → '{text[:60]}'")
                    else:
                        print(f"⚠️ {selector:40s} → (empty)")
                except:
                    print(f"❌ {selector:40s} → Not found")
            
            print("\n📊 CARD HTML STRUCTURE:")
            print("-" * 80)
            print(first_card.get_attribute('outerHTML')[:1000])
            print("...")

            print("\n" + "="*80)
            print("ANALYZING JOB DETAIL PAGE")
            print("="*80)
            
            try:
                job_link = first_card.find_element(By.CSS_SELECTOR, "a[href*='/jobs/']")
                job_url = job_link.get_attribute("href")
                print(f"\n📄 Navigating to: {job_url}")

                driver.get(job_url)
                time.sleep(4)
                
                print("\n📝 ANALYZING DESCRIPTION SELECTORS:")
                print("-" * 80)
                
                desc_selectors = [
                    ".job_description",
                    "#job_description",
                    "[data-testid='job-description']",
                    ".job-description-content",
                    "div[class*='description']",
                    "div.jobDescriptionSection",
                    ".jobDescriptionContent",
                    "[id*='description']",
                    ".description"
                ]
                
                for selector in desc_selectors:
                    try:
                        elem = driver.find_element(By.CSS_SELECTOR, selector)
                        text = elem.text.strip()
                        if text:
                            print(f"✅ {selector:40s} → {len(text)} chars")
                            print(f"   Preview: {text[:100]}...")
                        else:
                            print(f"⚠️ {selector:40s} → (empty)")
                    except:
                        print(f"❌ {selector:40s} → Not found")
                
            except Exception as e:
                print(f"⚠️ Could not navigate to detail page: {e}")
        
        print("\n" + "="*80)
        print("✅ ANALYSIS COMPLETE")
        print("="*80)
        print("\nRecommended selectors based on analysis:")
        print("- Copy the ✅ selectors that worked into your scraper")
        print("- Check the saved files for manual inspection if needed")
        
    except Exception as e:
        print(f"\n❌ Error during analysis: {e}")
        import traceback
        traceback.print_exc()
    
    finally:
        print("\n⏸️ Pausing for 10 seconds to inspect browser...")
        time.sleep(10)
        
        if driver:
            print("🧹 Closing driver...")
            safe_quit_driver(driver)


if __name__ == "__main__":
    analyze_ziprecruiter_structure()