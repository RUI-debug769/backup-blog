"""Read-only smoke test on the public site using Apple's SafariDriver."""
import os
from io import BytesIO
from urllib.parse import urlparse
from PIL import Image
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.common.exceptions import JavascriptException, StaleElementReferenceException
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC


def verify(driver, prefix):
    base = os.getenv("READER_ORIGIN", "https://murdok.me") + prefix
    # Safari can discard the old document between a click and the next poll.
    wait = WebDriverWait(driver, 45, poll_frequency=0.2,
                         ignored_exceptions=(JavascriptException, StaleElementReferenceException))
    js = driver.execute_script

    def visible(selector):
        return wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, selector)))

    driver.get(base + "/room/?check=full#intro")
    wait.until(lambda _: js("return location.search === '?check=full' && !!document.querySelector('#intro')"))
    print("Room state", js("""
        return [location.pathname, document.readyState, document.documentElement.className,
        matchMedia('(prefers-reduced-motion: reduce)').matches, performance.now(),
        document.querySelector('#intro')?.className, document.querySelector('[data-intro-image]')?.currentSrc]
    """), flush=True)
    visible(".intro-enter")
    wait.until(EC.invisibility_of_element_located((By.ID, "intro")))
    visible("quine-room")
    print(prefix, "intro complete", flush=True)
    driver.get(base + "/room/?check=skip#intro")
    wait.until(lambda _: js("return location.search === '?check=skip' && !!document.querySelector('#intro')"))
    visible(".intro-enter").click()
    visible("#post-list")
    article = visible("#featured-posts a")
    path = urlparse(article.get_attribute("href")).path
    assert path.startswith(prefix + "/posts/"), path
    article.click()
    wait.until(lambda d: urlparse(d.current_url).path == path)
    visible("#copy-post-link")
    print(prefix, path, flush=True)

    driver.get(base + "/wiki/")
    visible(".wiki-graph-link").click()
    canvas = visible("#wiki-graph")
    js("arguments[0].scrollIntoView({block:'center', behavior:'instant'})", canvas)
    wait.until(lambda _: js("return document.readyState !== 'loading' && !!document.querySelector('#wiki-data')"))

    wait.until(lambda _: js("return document.readyState === 'complete'"))
    stage = visible(".graph-stage")
    def painted(_):
        pixels = Image.open(BytesIO(stage.screenshot_as_png)).convert("RGB")
        colors = pixels.getcolors(maxcolors=pixels.width * pixels.height)
        return sum(count for count, (r,g,b) in colors
                   if (115 < r < 165 and 130 < g < 185 and b > 225)
                   or (55 < r < 115 and 180 < g < 235 and 170 < b < 225)) > 150

    print("Graph surface", js("""
        return [arguments[0].width, arguments[0].height,
                document.querySelectorAll('.graph-stage svg circle').length]
    """, canvas), flush=True)
    wait.until(painted)
    print(prefix, "graph", js("""
        const data = JSON.parse(document.querySelector('#wiki-data').textContent);
        return [data.nodes.length, data.edges.length, data.broken];
    """), flush=True)

    driver.get(base + "/books/")
    visible("#books-search")
    wait.until(lambda _: js("return document.readyState !== 'loading' && !!document.querySelector('.book-card')"))
    field = visible("#books-search")
    # The live shelf paginates at 36 cards. Derive expectations from the complete edition.
    cards = driver.execute_async_script("""
        const done = arguments[arguments.length - 1];
        fetch(location.pathname).then(r => r.text()).then(html => {
          const full = new DOMParser().parseFromString(html, 'text/html');
          done(Array.from(full.querySelectorAll('.book-card'), e => e.dataset.search));
        }).catch(() => done([]));
    """)
    assert cards, "Missing shelf data"
    terms = [word for card in cards for word in card.split() if word.isascii() and word.isalnum() and len(word)>1]
    counts = {word: sum(word in card for card in cards) for word in terms}
    one = next(word for word in terms if counts[word] == 1)
    many = next(word for word in terms if 1 < counts[word] < 36)
    for query in ["missingqa39281", one, many]:
        field.clear()
        field.send_keys(query)
        n = counts.get(query, 0)
        label = f"匹配 {n} 本" if not prefix else f"{n} " + ("match" if n == 1 else "matches")
        wait.until(lambda d: d.find_element(By.ID, "books-matches").text.strip() == label)
        wait.until(lambda _: js("return document.querySelectorAll('.book-card').length") == n)
        print(prefix, label, flush=True)


if __name__ == "__main__":
    options = webdriver.SafariOptions()
    options.page_load_strategy = "none"
    with webdriver.Safari(options=options) as browser:
        print(browser.capabilities["browserName"], browser.capabilities["browserVersion"], flush=True)
        for language in ("", "/en"):
            try:
                verify(browser, language)
            except Exception:
                print(browser.execute_script("return [document.querySelector('#wiki-graph')?.width,document.querySelector('#wiki-graph')?.height]"),flush=True)
                print(browser.execute_script("return [location.href,document.readyState,document.title,document.body?.innerText.slice(0,250)]"), flush=True)
                raise
