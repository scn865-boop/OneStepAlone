"""
Snagajob Selector Finder
This script helps you find the correct selectors for Snagajob job listings
"""

import undetected_chromedriver as uc
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
import time
import json

def find_selectors(headless=False):
    """Find and analyze selectors on Snagajob"""
    
    options = uc.ChromeOptions()
    if headless:
        options.add_argument("--headless=new")
        options.add_argument("--window-size=1920,1080")
    
    driver = uc.Chrome(options=options, headless=headless, use_subprocess=True)
    
    try:
        # Navigate to search results
        search_url = "https://www.snagajob.com/search?q=software+engineer&w=remote&radius=20&page=1"
        print(f"🔍 Loading: {search_url}")
        driver.get(search_url)
        time.sleep(5)
        
        # Wait for page to load
        WebDriverWait(driver, 15).until(
            EC.presence_of_element_located((By.TAG_NAME, "body"))
        )
        time.sleep(3)
        
        print("\n" + "="*60)
        print("ANALYZING PAGE STRUCTURE")
        print("="*60)
        
        # 1. Find all possible containers
        print("\n📦 SEARCHING FOR CONTAINERS:")
        containers = []
        container_selectors = [
            "div[class*='search']",
            "div.search-results",
            "div.job-results",
            "main",
            "div[role='main']",
            "div[class*='result']",
            "div[class*='list']"
        ]
        
        for sel in container_selectors:
            try:
                elements = driver.find_elements(By.CSS_SELECTOR, sel)
                if elements:
                    print(f"  ✅ {sel}: {len(elements)} found")
                    for i, el in enumerate(elements[:3]):
                        class_name = el.get_attribute('class')
                        print(f"     [{i}] class='{class_name}'")
                    containers.append(sel)
            except Exception as e:
                print(f"  ❌ {sel}: {e}")
        
        # 2. Find all possible job card selectors
        print("\n📋 SEARCHING FOR JOB CARDS:")
        job_card_selectors = [
            "button[data-test='job-card']",
            "div[data-test='job-card']",
            "button[class*='job-card']",
            "div[class*='job-card']",
            "div[class*='JobCard']",
            "[class*='JobCard']",
            "article",
            "[role='article']",
            "li[class*='job']",
            "div[class*='posting']",
            "a[href*='jobs']"
        ]
        
        job_cards_found = {}
        for sel in job_card_selectors:
            try:
                elements = driver.find_elements(By.CSS_SELECTOR, sel)
                if len(elements) > 1:
                    print(f"  ✅ {sel}: {len(elements)} cards")
                    job_cards_found[sel] = len(elements)
                    
                    # Show first card's details
                    if elements:
                        first_card = elements[0]
                        class_name = first_card.get_attribute('class')
                        tag_name = first_card.tag_name
                        text_preview = first_card.text[:100] if first_card.text else "No text"
                        print(f"     Tag: <{tag_name}>")
                        print(f"     Class: '{class_name}'")
                        print(f"     Text: '{text_preview}...'")
                        print()
            except Exception as e:
                pass
        
        # 3. Click first job card and analyze detail panel
        if job_cards_found:
            best_selector = max(job_cards_found.items(), key=lambda x: x[1])[0]
            print(f"\n🎯 Best job card selector: {best_selector}")
            
            try:
                cards = driver.find_elements(By.CSS_SELECTOR, best_selector)
                if cards:
                    print(f"\n👆 Clicking first job card...")
                    cards[0].click()
                    time.sleep(3)
                    
                    print("\n📄 ANALYZING JOB DETAIL PANEL:")
                    detail_selectors = [
                        "mat-drawer job-details",
                        "job-details",
                        "div.job-details",
                        "[class*='job-detail']",
                        "mat-drawer",
                        "aside",
                        "[class*='drawer']",
                        "[class*='panel']",
                        "[class*='sidebar']"
                    ]
                    
                    for sel in detail_selectors:
                        try:
                            elements = driver.find_elements(By.CSS_SELECTOR, sel)
                            if elements:
                                print(f"  ✅ {sel}: {len(elements)} found")
                                detail = elements[0]
                                print(f"     Class: '{detail.get_attribute('class')}'")
                                print(f"     Text length: {len(detail.text)} chars")
                                
                                # Find title in detail panel
                                title_sels = ["h1", "h2", "h3", ".job-title", "[class*='title']"]
                                for title_sel in title_sels:
                                    try:
                                        title_el = detail.find_element(By.CSS_SELECTOR, title_sel)
                                        if title_el.text:
                                            print(f"     Title ({title_sel}): '{title_el.text}'")
                                            break
                                    except:
                                        pass
                                
                                # Find company in detail panel
                                company_sels = [".company-name", ".job-company", "[class*='company']"]
                                for company_sel in company_sels:
                                    try:
                                        company_el = detail.find_element(By.CSS_SELECTOR, company_sel)
                                        if company_el.text:
                                            print(f"     Company ({company_sel}): '{company_el.text}'")
                                            break
                                    except:
                                        pass
                                print()
                        except Exception as e:
                            pass
            except Exception as e:
                print(f"  ⚠️ Could not click card: {e}")
        
        # 4. Check for "Apply Now" buttons
        print("\n🔘 CHECKING FOR APPLY BUTTONS:")
        apply_selectors = [
            "//button[contains(text(), 'Apply Now')]",
            "//button[contains(text(), 'Apply')]",
            "//a[contains(text(), 'Apply')]"
        ]
        
        for sel in apply_selectors:
            try:
                buttons = driver.find_elements(By.XPATH, sel)
                if buttons:
                    print(f"  ✅ {sel}: {len(buttons)} buttons")
            except:
                pass
        
        # 5. Save page source for manual inspection
        print("\n💾 Saving page source...")
        with open("snagajob_page_source.html", "w", encoding="utf-8") as f:
            f.write(driver.page_source)
        print("  ✅ Saved to: snagajob_page_source.html")
        
        # 6. Take screenshot
        print("\n📸 Taking screenshot...")
        driver.save_screenshot("snagajob_screenshot.png")
        print("  ✅ Saved to: snagajob_screenshot.png")
        
        # 7. Summary
        print("\n" + "="*60)
        print("SUMMARY")
        print("="*60)
        print(f"✅ Found {len(containers)} container types")
        print(f"✅ Found {len(job_cards_found)} job card selector types")
        if job_cards_found:
            print(f"🎯 Best selector: {best_selector} ({job_cards_found[best_selector]} cards)")
        
        # Save findings to JSON
        findings = {
            "containers": containers,
            "job_cards": job_cards_found,
            "best_selector": best_selector if job_cards_found else None,
            "url": search_url
        }
        
        with open("snagajob_selectors.json", "w") as f:
            json.dump(findings, f, indent=2)
        print("💾 Saved findings to: snagajob_selectors.json")
        
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()
    
    finally:
        if not headless:
            print("\n⏸️  Press Enter to close browser...")
            input()
        driver.quit()


if __name__ == "__main__":
    print("="*60)
    print("SNAGAJOB SELECTOR FINDER")
    print("="*60)
    print()
    print("Options:")
    print("1. Run in visible mode (recommended for first run)")
    print("2. Run in headless mode")
    print()
    choice = input("Choose option (1 or 2): ").strip()
    
    headless = choice == "2"
    find_selectors(headless=headless)