import time
from selenium.webdriver.common.by import By
from app.utils.chrome_driver_helper import create_stable_chrome_driver, safe_quit_driver
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    context = browser.new_context(
        user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.5993.90 Safari/537.36",
        viewport={"width": 1280, "height": 800}
    )
    page = context.new_page()
    page.goto("https://www.indeed.com/jobs?q=software+developer&l=remote")
    page.wait_for_timeout(5000)
def extract_field(card, selectors, label):
    for selector in selectors:
        try:
            elem = card.find_element(By.CSS_SELECTOR, selector)
            text = elem.text.strip()
            if text:
                print(f"✅ {selector:40s} → '{text[:60]}'")
                return text
            else:
                print(f"⚠️ {selector:40s} → (empty)")
        except:
            print(f"❌ {selector:40s} → Not found")
    return ""
def analyze_indeed_structure():
    """Analyze Indeed page structure and find all selectors"""
    driver = None
    try:
        print("🚀 Initializing Chrome WebDriver...")
        driver = create_stable_chrome_driver(headless=False, timeout=60)
        if not driver:
            print("❌ Failed to initialize WebDriver")
            return

        url = "https://www.indeed.com/jobs?q=software+developer&l=remote"
        print(f"\n📄 Loading: {url}")
        driver.get(url)
        time.sleep(5)
        if "cloudflare" in driver.page_source.lower() or "additional verification" in driver.page_source.lower():
            print("🛑 Blocked by Cloudflare — saving page for inspection")
            driver.save_screenshot("cloudflare_block.png")
            with open("cloudflare_page.html", "w", encoding="utf-8") as f:
                f.write(driver.page_source)
            return
        print("\n" + "="*80)
        print("ANALYZING INDEED PAGE STRUCTURE")
        print("="*80)

        container_selectors = [
            "div.job_seen_beacon",
            "td.resultContent"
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
            driver.save_screenshot("indeed_debug.png")
            with open("indeed_page_source.html", "w", encoding="utf-8") as f:
                f.write(driver.page_source)
            return

        best_selector, cards = found_containers[0]
        print(f"\nUsing container selector: {best_selector}")
        print(f"Number of cards found: {len(cards)}")

        first_card = cards[0]

        title_text = ""
        title_selectors = [
            "h2.jobTitle span",
            "h2.jobTitle",
            "a[data-hide-spinner='true']",
            "span[title]"
        ]
        print("\n🏷️ ANALYZING TITLE SELECTORS:")
        for selector in title_selectors:
            try:
                elem = first_card.find_element(By.CSS_SELECTOR, selector)
                text = elem.text.strip()
                if text:
                    title_text = text
                    print(f"✅ {selector:40s} → '{text[:60]}'")
                else:
                    print(f"⚠️ {selector:40s} → (empty)")
            except:
                print(f"❌ {selector:40s} → Not found")

        job_url = ""
        link_selectors = [
            "a[data-hide-spinner='true']"
        ]
        print("\n🔗 ANALYZING LINK SELECTORS:")
        for selector in link_selectors:
            try:
                elem = first_card.find_element(By.CSS_SELECTOR, selector)
                href = elem.get_attribute("href")
                if href:
                    job_url = href
                    print(f"✅ {selector:40s} → '{href[:80]}'")
                else:
                    print(f"⚠️ {selector:40s} → (no href)")
            except:
                print(f"❌ {selector:40s} → Not found")


        company_selectors = [
            "[data-testid='company-name']",
            ".companyName",
            "span.companyName"
        ]


        company = extract_field(first_card, company_selectors, "Company")
        # company_text = extract_field(first_card, company_selectors, "company")
        if not company:
            try:
                company_text = first_card.find_element(
                    By.XPATH,
                    ".//span[contains(@class,'company')]"
                ).text.strip()
                print(f"🪄 Fallback company → '{company_text}'")
            except:
                print("⚠️ Fallback company not found")
        print("\n🏢 ANALYZING COMPANY SELECTORS:")
        for selector in company_selectors:
            try:
                elem = first_card.find_element(By.CSS_SELECTOR, selector)
                text = elem.text.strip()
                if text:
                    company_text = text
                    print(f"✅ {selector:40s} → '{text[:60]}'")
                else:
                    print(f"⚠️ {selector:40s} → (empty)")
            except:
                print(f"❌ {selector:40s} → Not found")

        location_selectors = [
            "[data-testid='text-location']",
            ".companyLocation",
            ".location"
        ]
        location = extract_field(first_card, location_selectors, "Location")
       # location_text = extract_field(first_card, location_selectors, "location")
        print("\n📍 ANALYZING LOCATION SELECTORS:")
        for selector in location_selectors:
            try:
                elem = first_card.find_element(By.CSS_SELECTOR, selector)
                text = elem.text.strip()
                if text:
                    location_text = text
                    print(f"✅ {selector:40s} → '{text[:60]}'")
                else:
                    print(f"⚠️ {selector:40s} → (empty)")
            except:
                print(f"❌ {selector:40s} → Not found")
        # 🔄 Fallbacks for company
        if not company_text:
            try:
                # Try extracting from aria-label
                anchor = first_card.find_element(By.CSS_SELECTOR, "a[data-hide-spinner='true']")
                aria_label = anchor.get_attribute("aria-label")
                if aria_label and "full details of" in aria_label:
                    company_text = aria_label.replace("full details of", "").strip()
                    print(f"🪄 Fallback company from aria-label → '{company_text}'")
            except:
                print("⚠️ Fallback company from aria-label not found")

        if not company_text:
            try:
                company_text = first_card.find_element(By.XPATH, ".//span[contains(@class,'company')]").text.strip()
                print(f"🪄 Fallback company from class → '{company_text}'")
            except:
                print("⚠️ Fallback company from class not found")

        if not company_text:
            try:
                company_text = first_card.find_element(By.XPATH, ".//span[contains(text(),'Hiring') or contains(text(),'Company')]").text.strip()
                print(f"🪄 Fallback company from text → '{company_text}'")
            except:
                print("⚠️ Fallback company from text not found")

        # 🔄 Fallbacks for location
        if not location_text:
            try:
                location_text = first_card.find_element(By.XPATH, ".//span[contains(text(),'Remote') or contains(text(),'Location')]").text.strip()
                print(f"🪄 Fallback location from text → '{location_text}'")
            except:
                print("⚠️ Fallback location from text not found")

        if not location_text:
            try:
                location_text = first_card.find_element(By.XPATH, ".//span[contains(@class,'location')]").text.strip()
                print(f"🪄 Fallback location from class → '{location_text}'")
            except:
                print("⚠️ Fallback location from class not found")

        print("\n📊 CARD HTML STRUCTURE:")
        print(first_card.get_attribute('outerHTML')[:1000])
        print("...")

        print("\n🧾 JOB SUMMARY:")
        print(f"Title: {title_text or '(missing)'}")
        print(f"Company: {company_text or '(missing)'}")
        print(f"Location: {location_text or '(missing)'}")
        print(f"Link: {job_url or '(missing)'}")

        print("\n" + "="*80)
        print("ANALYZING JOB DETAIL PAGE")
        print("="*80)

        try:
            if job_url:
                driver.get(job_url)
                time.sleep(4)

                desc_selectors = [
                    "div#jobDescriptionText",
                    "div[data-testid='job-description']",
                    "div.jobsearch-jobDescriptionText"
                ]
                print("\n📝 ANALYZING DESCRIPTION SELECTORS:")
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
            else:
                print("⚠️ No valid job URL to navigate to.")
        except Exception as e:
            print(f"⚠️ Could not navigate to detail page: {e}")

        print("\n" + "="*80)
        print("✅ ANALYSIS COMPLETE")
        print("="*80)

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
    analyze_indeed_structure()