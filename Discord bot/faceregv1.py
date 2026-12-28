from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options

# Configure Chrome options
chrome_options = Options()
chrome_options.add_argument("--headless")  # Run without GUI
chrome_options.add_argument("--disable-gpu")  # Disable GPU rendering
chrome_options.add_argument("--no-sandbox")  # Required for VPS
chrome_options.add_argument("--disable-dev-shm-usage")  # Prevent memory overload
chrome_options.add_argument("--blink-settings=imagesEnabled=false")  # Disable images
chrome_options.add_argument("--single-process")  # Use a single process
chrome_options.add_argument("--disable-extensions")  # Disable extensions
chrome_options.add_argument("--disable-software-rasterizer")  # Reduce CPU usage

# Initialize WebDriver
service = Service("/usr/bin/chromedriver")  # Path to ChromeDriver
driver = webdriver.Chrome(service=service, options=chrome_options)
driver.set_window_size(1080, 1000)

# Open the website and take a screenshot
url = "https://docs.google.com/spreadsheets/d/1l3TyaoA_T3fRaKcJgZBItkudtOhPYL2Lf4KSIF-CcGM/edit?gid=1035393725#gid=1035393725"
driver.get(url)
driver.save_screenshot("screenshot.png")

driver.quit()
print("Screenshot saved as screenshot.png")