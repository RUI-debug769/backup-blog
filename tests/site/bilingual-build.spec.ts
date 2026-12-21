import { expect, test } from "@playwright/test";

const translatedPost = "/posts/2026-11-20-prompt-evolution-recap/";
const chineseOnlyPost = "/posts/2026-12-07-novelrag/";

test.skip(
	process.env.PLAYWRIGHT_BILINGUAL_BUILD !== "true",
	"Requires the merged production output from pnpm build:bilingual",
);

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route("**/*", (route) =>
		new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort(),
	);
});

for (const edition of [
	{ base: "", label: "搜索", path: "/posts/" },
	{ base: "/en", label: "Search", path: "/en/posts/" },
]) {
	test(`finds the published article in the ${edition.label} index`, async ({ page }) => {
		await page.goto(`${edition.base}/#blog`);
		await page.locator(".top-app-bar__search-shell button").click();
		await page.locator("#search-input-desktop").fill("Seedream");
		const result = page.locator("#search-panel").getByRole("link")
			.filter({ hasText: /八次迭代|eight iterations/i }).first();
		await expect(result).toBeVisible();
		await expect(result).toHaveAttribute("href", `${edition.base}${translatedPost}`);
		await result.click();
		await expect(page).toHaveURL(new RegExp(`${edition.path}2026-11-20-prompt-evolution-recap/?$`));
	});
}

test("switches translations and provides a fallback for the untranslated article", async ({ page }) => {
	await page.goto("/#blog");
	await expect(page.locator("#featured-posts a")).toHaveCount(3);
	await page.locator(`#featured-posts a[href="${chineseOnlyPost}"]`).click();
	await expect(page).toHaveURL(new RegExp(`${chineseOnlyPost}$`));
	await expect(page.locator("#swup-container h1")).toContainText("NovelRAG");
	await expect(page.locator("[data-translation-unavailable]")).toBeVisible();
	const languageLink = page.locator("[data-language-switch]");
	await expect(languageLink).toHaveAttribute("href", "/en/archive/");
	await languageLink.click();
	await expect(page).toHaveURL(/\/en\/archive\/$/);
	await page.goto(translatedPost);
	await expect(page.locator("link[rel=alternate][hreflang=en]")).toHaveAttribute("href",
		`https://murdok.me/en${translatedPost}`);
	await page.locator("[data-language-switch]").click();
	await expect(page.locator("#swup-container h1")).toContainText("Eight Iterations");
	await expect(page.locator("[data-translation-unavailable]")).toBeHidden();
	await expect(page.locator("link[rel=alternate][hreflang=zh-CN]")).toHaveAttribute("href",
		`https://murdok.me${translatedPost}`);
});

test("keeps English report navigation in English", async ({ page }) => {
	await page.goto("/en/reports/");
	const firstReport = page.locator(".reports-item").first();
	const href = await firstReport.getAttribute("href");
	expect(href).toMatch(/^\/en\/reports\/[^/]+\/$/);
	await firstReport.click();
	await expect(page).toHaveURL(new RegExp(`${href}$`));
	await expect(page.locator(".report-article__head h1")).toContainText(/AI Frontier/);
	await expect(page.locator(".rw-panel")).toHaveCount(0);
	await page.locator(".report-back").click();
	await expect(page).toHaveURL(/\/en\/reports\/$/);
});

test("shows the reading shortcut on a phone and plays the intro on demand", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.setViewportSize({ width: 412, height: 839 });
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "connection", { value: { saveData: true } });
	});
	await page.goto(chineseOnlyPost);
	await expect(page.locator("#intro")).toBeHidden();
	await page.goto("/", { referer: page.url() });
	const reading = page.getByRole("link", { name: "开始阅读" });
	await expect(reading).toBeInViewport();
	const replay = page.getByRole("button", { name: "播放开场" });
	await replay.click();
	await expect(page.locator("#intro")).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(page.locator("#intro")).toBeHidden();
	await expect(page).toHaveURL(/\/room\/$/);
	await expect(page.getByRole("link", { name: /^Skip/ })).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(new URL("/", page.url()).href);
	await reading.click();
	await expect(page.locator("#featured-posts")).toBeInViewport();
});

test("opens a wordless comic from the homepage, then waits in the room for Skip", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "connection", { value: { saveData: true } });
	});
	await page.goto("/", { referer: "https://example.com/", waitUntil: "commit" });
	await expect(page).toHaveURL(/\/room\/$/);
	const comic = page.locator(".scene-manga .sr-manga");
	await expect(comic).toBeVisible({ timeout: 12_000 });
	await expect(comic).toHaveText("");
	await expect(comic.locator("img")).toHaveAttribute("src", /intro-manga-ink\.webp$/);
	await expect(page.getByRole("link", { name: /^Skip/ })).toHaveCount(0);
	await expect(page.locator("#intro")).toBeHidden();
	const mode = page.getByRole("button", { name: "启用 3D" });
	await expect(mode.getByText("3D", { exact: true })).toBeVisible();
	const skip = page.getByRole("link", { name: /^Skip/ });
	const skipBounds = await skip.boundingBox();
	const modeBounds = await mode.boundingBox();
	expect(modeBounds?.width).toBe(skipBounds?.width);
	expect(modeBounds?.height).toBe(skipBounds?.height);
	await expect(skip).not.toBeFocused();
	await skip.click();
	await expect(page).toHaveURL(new URL("/", page.url()).href);
	await expect(page.getByRole("link", { name: "开始阅读" })).toBeVisible();
	await page.reload();
	await expect(page.locator("#intro")).toHaveCount(0);
});

test("direct room URLs use the portrait comic on a phone and reveal the same room", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.setViewportSize({ width: 390, height: 844 });
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "connection", { value: { saveData: true } });
	});
	await page.goto("/room/");
	const image = page.locator(".scene-manga [data-intro-image]");
	await expect(image).toBeVisible({ timeout: 12_000 });
	await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.currentSrc))
		.toMatch(/intro-manga-ink-mobile\.webp$/);
	await expect(page.locator("#intro")).toBeHidden();
	await expect(page).toHaveURL(/\/room\/$/);
	await expect(page.getByRole("link", { name: /^Skip/ })).toBeVisible();
});

test("opens the localized room directly when motion is reduced", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/en/", { waitUntil: "commit" });
	await expect(page).toHaveURL(/\/en\/room\/$/);
	await expect(page.locator("quine-room")).toBeVisible();
	await expect(page.locator("#intro")).toBeHidden();
	await page.getByRole("link", { name: /^Skip/ }).click();
	await expect(page).toHaveURL(/\/en\/$/);
});

for (const base of ["", "/en"]) {
	test(`opens imported titles with spaces and returns to the essay index in ${base || "zh"}`, async ({ page }) => {
		await page.goto(base + "/thinking/胡适-怎么学习/");
		const article = page.locator(".thinking-article");
		const feynman = article.getByRole("link", { name: "Richard Feynman-怎么学习", exact: true });
		const path = base + "/thinking/" + encodeURIComponent("richard-feynman-怎么学习") + "/";
		await expect(feynman).toHaveAttribute("href", path);
		await feynman.click();
		await expect(article.locator("h1")).toContainText("Richard Feynman");
		await expect(page).toHaveURL(new URL(path, page.url()).href);
		await article.getByRole("link", { name: "00 INDEX", exact: true }).first().click();
		await expect(page.locator(".thinking-people").first()).toBeVisible();
		await expect(page).toHaveURL(new URL(base + "/thinking/", page.url()).href);
	});

	test(`follows essay references and old bookmarks in ${base || "zh"}`, async ({ page }) => {
		await page.goto(base + "/thinking/胡适-怎么学习/");
		const reference = page.locator(".thinking-article a").filter({hasText: "Dehaene-怎么学习"}).first();
		await reference.click();
		await expect(page.locator(".thinking-article h1")).toContainText("Dehaene");
		const destination = page.url();
		await page.goto(destination.replace("/dehaene-", "/Dehaene-"));
		await expect(page).toHaveURL(destination);
	});

	test(`opens the graph twice through the wiki in ${base || "zh"}`, async ({ page }) => {
		await page.goto(base + "/wiki/");
		await page.waitForFunction(() => Boolean(window.swup));
		await page.evaluate(() => document.documentElement.dataset.routeTest = "wiki");
		for (let visit = 0; visit < 2; visit++) {
			await page.locator(".wiki-graph-link").click();
			await expect.poll(() => page.locator("#wiki-graph").evaluate((canvas: HTMLCanvasElement) =>
				canvas.width !== 300 && canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data.some(v => v > 0)
			)).toBe(true);
			await expect(page.locator("html")).toHaveAttribute("data-route-test", "wiki");
			if (!visit) await page.locator(".graph-meta a").click();
		}
		const details = page.locator("main details").first();
		await details.locator(":scope > summary").focus();
		await page.keyboard.press("Enter");
		const node = details.locator("details").filter({has: page.locator("a")}).first();
		await node.locator("summary").focus();
		await page.keyboard.press("Enter");
		const link = node.locator("a").first();
		await link.focus();
		const target = new URL((await link.getAttribute("href"))!, page.url());
		await page.keyboard.press("Enter");
		await expect(page).toHaveURL(target.href);
	});

	test(`filters the shelf from the mobile drawer in ${base || "zh"}`, async ({ page }) => {
		await page.setViewportSize({width:390,height:844});
		await page.goto(base + "/wiki/");
		await page.waitForFunction(() => Boolean(window.swup));
		await page.evaluate(() => document.documentElement.dataset.routeTest = "drawer");
		const trigger = page.locator("#nav-drawer-switch");
		await trigger.click();
		const drawer = page.locator(".site-drawer__panel");
		await expect(drawer.locator("button,a").first()).toBeFocused();
		await page.keyboard.press("Shift+Tab");
		await expect(drawer.locator("button:visible,a:visible").last()).toBeFocused();
		await page.keyboard.press("Escape");
		await expect(trigger).toBeFocused();
		await trigger.click();
		await drawer.getByRole("button", {name:base ? /Life/i : "生活"}).click();
		await drawer.locator(`a[href="${base}/books/"]`).click();
		const search = page.locator("#books-search");
		await expect(page.locator("#books-matches")).toContainText(/\d+/);
		await expect(page.locator("html")).toHaveAttribute("data-route-test", "drawer");
		await search.fill("zzMissingBook");
		await expect(page.locator("#books-empty")).toBeVisible();
		await expect(page.locator(".book-card")).toHaveCount(0);
		// Keep Swup from starting on this reload, reproducing a reader pressing
		// Back while the deferred navigation module is still downloading.
		await page.route(/\/Swup\.modern\.[^/]+\.js$/, route => route.abort());
		await page.reload({ waitUntil: "domcontentloaded" });
		await expect(search).toHaveValue("zzMissingBook");
		await expect(page.locator("#books-empty")).toBeVisible();
		await search.fill("");
		const genre = page.locator('[data-kind="genre"]').nth(1);
		await genre.click();
		await expect(genre).toHaveAttribute("aria-pressed", "true");
		await page.locator('[data-kind="status"][data-filter="reading"]').click();
		await expect(page).toHaveURL(/status=reading/);
		await expect.poll(() => page.evaluate(() => Boolean(window.swup))).toBe(false);
		await page.goBack({ waitUntil: "commit" });
		await expect(page.locator(".wiki-graph-link")).toBeVisible();
		await page.goForward();
		await expect(page.locator('[data-filter="reading"]')).toHaveAttribute("aria-pressed","true");
	});
}

test("recovers mobile search after a module request fails", async ({ page }) => {
	await page.setViewportSize({width:390,height:844});
	let offline = true;
	await page.route("**/pagefind/pagefind.js*", route => offline ? route.abort() : route.continue());
	await page.goto("/wiki/");
	await page.locator("#search-switch").click();
	const search = page.locator("#search-panel input");
	await search.fill("Novel");
	await expect(page.locator("#search-panel [role=status]")).toContainText("暂时不可用");
	offline = false;
	await search.fill("NovelRAG");
	await expect(page.locator("#search-panel a").first()).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(page.locator("#search-switch")).toBeFocused();
	await page.locator("#search-switch").click();
	await page.mouse.click(2, 400);
	await expect(page.locator("#search-switch")).toBeFocused();
});

test("dismisses the hovered desktop submenu with Escape", async ({page}) => {
	await page.goto("/wiki/");
	const group = page.locator("[data-nav-group]").filter({has:page.locator(".top-app-bar__submenu")}).first();
	const trigger = group.locator(":scope > button");
	await trigger.hover();
	await expect(trigger).toHaveAttribute("aria-expanded", "true");
	await trigger.focus();
	await page.keyboard.press("Escape");
	await expect(trigger).toHaveAttribute("aria-expanded","false");
	await expect(group.locator(".top-app-bar__submenu")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(trigger).toHaveAttribute("aria-expanded","true");
});

test("search exposes loading, a bounded first batch, more results and empty feedback", async ({page}) => {
	await page.setViewportSize({width:390,height:844});
	await page.goto("/wiki/");
	await page.locator("#search-switch").click();
	await page.evaluate(async () => {
		await window.__loadPagefind?.();
		window.pagefind = {
			search: async (query) => ({
				results: Array.from({length:query === "empty" ? 0 : 20}, (_,index) => ({
					data: async () => {
						document.body.dataset.summaries = String(Number(document.body.dataset.summaries || 0) + 1);
						await new Promise(resolve => setTimeout(resolve, 250));
						return {url:"/wiki/",meta:{title:query + index},excerpt:""};
					}
				}))
			})
		};
	});
	const panel = page.locator("#search-panel");
	const input = panel.locator("input");
	await input.fill("first");
	await expect(panel.getByRole("status")).toContainText("正在搜索");
	await expect(panel.getByRole("link")).toHaveCount(8);
	await expect(page.locator("body")).toHaveAttribute("data-summaries","8");
	await panel.getByRole("button").click();
	await expect(panel.getByRole("link")).toHaveCount(16);
	await input.fill("old");
	await expect(page.locator("body")).toHaveAttribute("data-summaries","24");
	await input.fill("empty");
	await expect(panel.getByRole("status")).toContainText("没有找到");
	await expect(panel.getByRole("link")).toHaveCount(0);
});

test("preserves shelf choices in a shared URL and both language editions", async ({page,context}) => {
	await page.goto("/books/");
	await page.locator('[data-filter="reading"]').click();
	await page.locator('[data-kind="genre"]').nth(1).click();
	const count = await page.locator("#books-matches").innerText();
	const url = page.url();
	const copy = await context.newPage();
	await copy.route("**/*", route => new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort());
	await copy.goto(url);
	await expect(copy.locator("#books-matches")).toHaveText(count);
	await copy.locator("#language-switch").click();
	await expect(copy).toHaveURL(url.replace("/books/","/en/books/"));
	await expect(copy.locator('[data-kind="genre"][data-filter="all"]')).toHaveText("All topics");
	await expect(copy.locator('[data-filter="reading"]')).toHaveAttribute("aria-pressed", "true");
	await copy.locator('[data-kind="genre"][data-filter="all"]').click();
	await copy.locator('[data-kind="status"][data-filter="all"]').click();
	await expect(copy).toHaveURL(new URL("/en/books/",url).href);
	await expect(copy.locator(".book-card")).toHaveCount(36);
	await copy.locator("#books-more").click();
	await expect(copy.locator(".book-card")).toHaveCount(72);
});

test("enters the blog directly from the active intro", async ({page}) => {
	await page.emulateMedia({reducedMotion:"no-preference"});
	await page.setViewportSize({width:390,height:844});
	await page.goto("/room/#intro", {waitUntil:"domcontentloaded"});
	await page.locator(".intro-enter").click();
	await expect(page.locator("#featured-posts")).toBeAttached();
	await expect(page).toHaveURL(/\/(#blog)?$/);
});

test("desktop opening shortcut reaches the actual article list in both editions", async ({page}) => {
	await page.setViewportSize({width:1440,height:920});
	await page.emulateMedia({reducedMotion:"no-preference"});
	for (const prefix of ["", "/en"]) {
		await page.goto(`${prefix}/room/#intro`, {waitUntil:"domcontentloaded"});
		await page.locator(".intro-enter").click();
		await expect(page.locator("#post-list")).toBeVisible();
		const article = page.locator("#post-list .m3-blog-postcard__title").first();
		const href=await article.getAttribute("href");
		await article.click();
		await expect(page).toHaveURL(new RegExp(`${href}$`));
	}
});

test("both editions share one readable bilingual epigraph", async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	let first: string[] | undefined;
	for (const base of ["", "/en"]) {
		await page.goto(base + translatedPost, { waitUntil: "domcontentloaded" });
		const figure = page.locator("figure.post-epigraph");
		await expect(figure).toHaveCount(1);
		await expect(figure.locator("p[lang=en]")).toBeVisible();
		await expect(figure.locator("p[lang=zh-CN]")).toBeVisible();
		await expect(figure.locator("figcaption")).toContainText("Arthur Conan Doyle");
		const lines = await figure.locator("p").allTextContents();
		if (first) expect(lines).toEqual(first);
		first = lines;
		expect(await figure.evaluate(async (el) => {
			const faces = await document.fonts.load("32px Italianno");
			const kai = await document.fonts.load("22px MurdoKai", "你");
			return kai.length > 0 && faces.length > 0 && el.scrollWidth <= el.clientWidth;
		})).toBe(true);
	}
});

for (const base of ["", "/en"]) {
	test(`collection pages work in ${base || "/zh"}`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(base + "/albums/rebuilding/");
		await expect(page.locator(".page-header__title")).toHaveText(base ? "Moving the Blog" : "博客搬家手记");
		await expect(page.locator(".album-gallery__item")).toHaveCount(3);
		await page.goto(base + "/anime/?q=" + encodeURIComponent("新世纪福音战士") + "&status=obsolete");
		const cards = page.locator(".anime-card");
		await expect(cards).toHaveCount(1);
		await expect(cards.first()).toContainText("新世纪福音战士");
		await page.goto(base + "/friends/");
		await expect(page.locator(".friend-card")).toHaveCount(3);
		await expect(page.locator(".friend-card").first()).toContainText(base ? "Shenliu" : "深流科技");
		await expect(page.locator(".friend-card").first().locator("img")).toHaveAttribute("src", new RegExp("shenliu"));
	});
}

test("copies an untitled code block from the toolbar on a phone", async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.addInitScript(() => {
		Object.defineProperty(navigator.clipboard, "writeText", {
			value: async (text: string) => document.body.setAttribute("data-copy-test", text),
		});
	});
	await page.goto("/posts/2026-12-14-agent-workflow-verification/");
	const frame = page.locator(".expressive-code figure.frame").first();
	const toolbar = frame.locator(":scope > figcaption.header");
	const button = toolbar.locator(".copy-btn");
	await expect(button).toBeVisible();
	await button.click();
	const text = await frame.locator("pre code .code").allTextContents();
	await expect(page.locator("body")).toHaveAttribute("data-copy-test", text.map((line) => line === "\n" ? "" : line).join("\n"));
	expect(await button.evaluate((item) => {
		const bounds = item.getBoundingClientRect();
		const header = item.parentElement!.getBoundingClientRect();
		const icon = item.querySelector("svg.copy-icon")!.getBoundingClientRect();
		return bounds.right <= header.right
			&& header.right - bounds.right < 16
			&& bounds.top >= header.top
			&& bounds.bottom <= header.bottom
			&& Math.abs(icon.x + icon.width / 2 - bounds.x - bounds.width / 2) < 2;
	})).toBe(true);
});

async function beforeModules(page: import("@playwright/test").Page, path: string, interact: () => Promise<void>) {
	const errors: string[] = [];
	page.on("pageerror", error => errors.push(error.message));
	let release!: () => void;
	const pending = new Promise<void>((resolve) => { release = resolve; });
	let held = 0;
	await page.route("**/*", async (route) => {
		if (route.request().resourceType() === "script") {
			held++;
			await pending;
		}
		await route.fallback();
	});
	try {
		await page.goto(path, { waitUntil: "commit" });
		await interact();
		expect(held).toBeGreaterThan(0);
	} finally {
		release();
	}
	await page.waitForFunction(() => !!window.swup);
	expect(errors).toEqual([]);
}

test.describe("first mobile Wiki visit", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

	for (const base of ["", "/en"]) {
		test(`first tap opens navigation before modules load in ${base || "zh"}`, async ({ page }) => {
			const button = page.locator("#nav-drawer-switch");
			const panel = page.locator(".site-drawer__panel");
			const books = panel.locator(`a[href="${base}/books/"]`);
			await beforeModules(page, base + "/wiki/", async () => {
				await button.tap();
				await expect(panel).toBeVisible();
				expect(await page.evaluate(() => !!window.swup)).toBe(false);
				await expect(button).toHaveAttribute("aria-expanded", "true");
				await panel.getByRole("button", { name: base ? /Life/ : /生活/ }).tap();
				await expect(books).toBeVisible();
			});
			await expect(books).toBeVisible();
			await books.tap();
			await expect(page.locator("#books-search")).toBeVisible();
			await expect(panel).toBeHidden();
			await expect(button).toHaveAttribute("aria-expanded", "false");
			await button.tap();
			await expect(books).toHaveAttribute("aria-current", "page");
			await page.keyboard.press("Escape");
			await expect(panel).toBeHidden();
			await expect(button).toBeFocused();
		});
	}
});

test.describe("mobile cold start", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

	for (const base of ["", "/en"]) {
		const lang = base || "zh";
		test(`opens settings once, then closes on the next tap in ${lang}`, async ({ page }) => {
			const settings = page.locator("#display-settings-switch");
			const panel = page.locator("#display-setting");
			await beforeModules(page, base + "/about/", () => settings.tap());
			await expect(panel).not.toHaveClass(/float-panel-closed/);
			await expect(panel).toBeVisible();
			await settings.tap();
			await expect(panel).toHaveClass(/float-panel-closed/);
		});

		test(`respects the last shelf filter and an explicitly cleared query in ${lang}`, async ({ page }) => {
			const status = page.locator('.books-chip[data-filter="reading"]');
			const search = page.locator("#books-search");
			await beforeModules(page, base + "/books/?q=old", async () => {
				await search.fill("new");
				await search.fill("");
				await page.locator('.books-chip[data-filter="completed"]').tap();
				await status.tap();
			});
			await expect(status).toHaveAttribute("aria-pressed", "true");
			await expect(search).toHaveValue("");
			await expect(page).toHaveURL(/\/books\/\?status=reading$/);
			await expect(page.locator('#books-grid .book-card[data-status="reading"]').first()).toBeVisible();
		});

		for (const route of ["projects", "friends", "anime", "moments", "albums"]) {
			test(`keeps the first search in ${lang}/${route}`, async ({ page }) => {
				const search = page.locator('#swup-container astro-island input[type="search"]');
				await beforeModules(page, base + "/" + route + "/?q=initial", async () => {
					await search.fill("changed");
					await search.fill("coldstart");
				});
				await expect(page).toHaveURL(/[?&]q=coldstart(?:&|$)/);
				await expect(search).toHaveValue("coldstart");
				await expect(page.locator("#swup-container :is(.catalog__empty, .friend-section__empty, .album-section__empty, .anime-section__empty, .moment-section__empty)")).toBeVisible();
			});
		}

		test(`honors the visible archive state before restoring preferences in ${lang}`, async ({ page }) => {
			await page.addInitScript(() => {
				localStorage.setItem("shirone:archive-collapsed", JSON.stringify({ year: { "2026": true } }));
			});
			const header = page.locator(".m3-blog-archive__header").first();
			await beforeModules(page, base + "/archive/", async () => {
				await expect(header).toContainText("2026");
				await expect(header).toHaveAttribute("aria-expanded", "true");
				await header.tap();
			});
			await expect(header).toHaveAttribute("aria-expanded", "false");
			await header.tap();
			await expect(header).toHaveAttribute("aria-expanded", "true");
		});

		test(`keeps the first gallery selection when the URL restores it in ${lang}`, async ({ page }) => {
			const tag = page.locator(".album-section .m3-chip").filter({ hasText: "meta" });
			await beforeModules(page, base + "/albums/?albumTag=meta", async () => {
				await expect(tag).toHaveAttribute("aria-pressed", "false");
				await tag.tap();
			});
			await expect(tag).toHaveAttribute("aria-pressed", "true");
			await expect(page).toHaveURL(/albumTag=meta/);
			await tag.tap();
			await expect(tag).toHaveAttribute("aria-pressed", "false");
			await expect(page).not.toHaveURL(/albumTag=/);
		});

		test(`switches archive grouping in ${lang}`, async ({ page }) => {
			const label = page.locator('.archive-panel label:has(input[value="tag"])');
			await beforeModules(page, base + "/archive/", () => label.tap());
			await expect(label).toHaveClass(/selected/);
			await expect(page.locator(".m3-blog-archive__header").first()).not.toContainText("2026");
		});

		test(`keeps the gallery filter in ${lang}`, async ({ page }) => {
			const chip = page.locator(".album-section .m3-chip").first();
			await beforeModules(page, base + "/albums/", () => chip.tap());
			await expect(chip).toHaveAttribute("aria-pressed", "true");
			await expect(page).toHaveURL(/albumTag=meta/);
		});

		test(`changes anime layout in ${lang}`, async ({ page }) => {
			const list = page.locator(".anime-section__layout-btn").last();
			await beforeModules(page, base + "/anime/", () => list.tap());
			await expect(list).toHaveAttribute("aria-pressed", "true");
		});

		test(`cancels pending settings on a second tap in ${lang}`, async ({ page }) => {
			const settings = page.locator("#display-settings-switch");
			await beforeModules(page, base + "/wiki/", async () => {
				await settings.tap();
				await settings.tap();
			});
			await expect(page.locator("#display-setting")).toHaveClass(/float-panel-closed/);
			await expect(settings).not.toHaveAttribute("aria-busy", "true");
		});

		test(`opens the first photo in ${lang}`, async ({ page }) => {
			await beforeModules(page, base + "/albums/rebuilding/", () => page.locator(".album-gallery__item").first().tap());
			await expect(page.locator(".fancybox__container")).toBeVisible();
		});

		test(`handles article copy and share in ${lang}`, async ({ page, context }) => {
			await context.grantPermissions(["clipboard-read", "clipboard-write"]);
			const read = () => page.evaluate(() => navigator.clipboard.readText());
			await beforeModules(page, base + translatedPost, async () => {
				await page.locator("#copy-post-link").tap();
				expect(await read()).toBe(page.url());
				const frame = page.locator(".expressive-code figure.frame").first();
				await frame.locator(".copy-btn").tap();
				const lines = await frame.locator("pre code .code:not(summary *)").allTextContents();
				expect(await read()).toBe(lines.map(line => line === "\n" ? "" : line).join("\n"));
				await page.locator("[data-article-share] button").tap();
			});
			await expect(page.locator("dialog.m3-dialog[open]")).toBeVisible();
		});

		test(`preserves a link application and its first copy in ${lang}`, async ({ page, context }) => {
			await context.grantPermissions(["clipboard-read", "clipboard-write"]);
			const form = page.locator(".application");
			await beforeModules(page, base + "/friends/", async () => {
				await form.locator('[data-field="site"]').fill("Early tap");
				await form.locator('[data-field="url"]').fill("https://example.org/");
				await form.locator("button").tap();
				expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('site: "Early tap"');
			});
			await expect(form.locator("pre")).toContainText('url: "https://example.org/"');
			await expect(form.locator('[data-field="site"]')).toHaveValue("Early tap");
		});

		test(`closes the notice and edits pagination immediately in ${lang}`, async ({ page }) => {
			await beforeModules(page, base + "/2/", async () => {
				const close = page.locator(".announcement-close-btn:visible").first();
				await close.tap();
				await expect(close).toHaveCount(0);
				await page.locator(".m3-blog-pagination__jump").tap();
				await expect(page.locator(".m3-blog-pagination__jump-input")).toBeFocused();
				await page.keyboard.press("Escape");
				await expect(page.locator(".m3-blog-pagination__jump")).toBeVisible();
			});
			await expect(page.locator(".announcement-close-btn:visible")).toHaveCount(0);
		});

		test(`keeps the first mute request until the player is ready in ${lang}`, async ({ page }) => {
			const mute = page.locator("[data-music-player] button[aria-pressed]").first();
			await beforeModules(page, base + "/about/", () => mute.tap({timeout: 3500}));
			await expect(mute).toHaveAttribute("aria-pressed", "true");
		});

		test(`opens the mobile contents panel in ${lang}`, async ({ page }) => {
			const panel = page.locator("#floating-toc-panel");
			await beforeModules(page, base + translatedPost, () => page.locator("#fab-toc-btn button").tap());
			await expect(panel).toHaveClass(/is-open/);
			await panel.locator("#floating-toc-close-btn").tap();
			await expect(panel).not.toHaveClass(/is-open/);
		});

		for (const feed of ["rss", "atom"]) {
			test(`copies the ${lang}/${feed} URL within the first gesture`, async ({ page, context }) => {
				await context.grantPermissions(["clipboard-read", "clipboard-write"]);
				await beforeModules(page, base + "/" + feed + "/", async () => {
					await page.locator("[data-feed-copy-btn]").tap();
					expect(await page.evaluate(() => navigator.clipboard.readText()))
						.toBe(new URL(base + "/" + feed + ".xml", page.url()).href);
				});
			});
		}

		test(`keeps settings closed on navigation and handles the next page in ${lang}`, async ({ page }) => {
			const settings = page.locator("#display-settings-switch");
			const menu = page.locator("#nav-drawer-switch");
			await beforeModules(page, base + "/about/", async () => {
				await settings.tap();
				await menu.tap();
			});
			await expect(page.locator("#display-setting")).toHaveClass(/float-panel-closed/);
			await page.locator('.site-drawer__panel [data-drawer-key="friends"]').tap();
			await expect(page.locator("#swup-container .friend-section")).toBeVisible();
			await expect(page.locator(".site-drawer__panel")).toBeHidden();
			await settings.tap();
			await expect(page.locator("#display-setting")).not.toHaveClass(/float-panel-closed/);
			await settings.tap();
			await expect(page.locator("#display-setting")).toHaveClass(/float-panel-closed/);
		});
	}
});

test.describe("mobile tag identity", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "no-preference" });

	for (const base of ["", "/en"]) {
		test(`the initially visible tag keeps its label and hit area in ${base || "zh"}`, async ({ page }) => {
			const chips = page.locator(".moment-section__chips .m3-chip");
			let tags: string[] = [];
			await beforeModules(page, base + "/moments/", async () => {
				await expect(chips.first()).toBeVisible();
				tags = await chips.allTextContents();
				const moving = await page.locator("#content-wrapper").evaluate(el =>
					el.getAnimations().some(animation => animation.effect instanceof KeyframeEffect
						&& animation.effect.getKeyframes().some(frame => frame.transform && frame.transform !== "none")));
				expect(moving).toBe(false);
				await chips.first().tap();
			});
			await expect(chips.first()).toHaveAttribute("aria-pressed", "true");
			expect(await chips.allTextContents()).toEqual(tags);
			expect(new URL(page.url()).searchParams.get("tag")).toBe(tags[0].trim());
		});
	}
});

test("desktop decoration waits for load and uses sized images in both editions", async ({page}) => {
	await page.emulateMedia({reducedMotion:"no-preference"});
	for (const lang of ["", "/en"]) {
		let release!: () => void;
		const pending = new Promise<void>(resolve => { release = resolve; });
		const delayed = /\/assets\/chars\/ai\.[a-f0-9]+\.webp$/;
		await page.route(delayed, async route => { await pending; await route.continue(); });
		const pixi = page.waitForRequest("**/live2d/js/pixi.min.js");
		const image = page.waitForRequest(delayed);
		await page.goto(lang + "/wiki/", {waitUntil:"domcontentloaded"});
		await image;
		await expect(page.locator('img[src="/assets/chars/murdo.webp"]').first()).toHaveAttribute("srcset", /256w, .*512w/);
		expect(await page.evaluate(() => document.readyState)).toBe("interactive");
		expect(await page.locator('script[src*="live2d/js"]').count()).toBe(0);
		release();
		await pixi;
		await page.unroute(delayed);
	}
});

test("graph remains interactive if Safari cannot read its canvas", async ({page}) => {
	await page.addInitScript(() => {
		const read = CanvasRenderingContext2D.prototype.getImageData;
		CanvasRenderingContext2D.prototype.getImageData = function(...args) {
			if (this.canvas.id === "wiki-graph") throw new DOMException("Unavailable", "InvalidStateError");
			return read.apply(this, args);
		};
	});
	await page.goto("/wiki/");
	await page.locator(".wiki-graph-link").click();
	const dots = page.locator(".graph-stage svg circle");
	await expect(dots.first()).toBeVisible();
	const n = await page.locator("#wiki-data").evaluate(el => JSON.parse(el.textContent!).nodes.length);
	await expect(dots).toHaveCount(n);
	await dots.first().scrollIntoViewIfNeeded();
	const bounds = await dots.first().boundingBox();
	await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
	await expect(page.locator("#graph-tip")).toBeVisible();
});

for (const prefix of ["", "/en"]) {
	test(`slow connection prioritizes the comic and keeps 3D opt-in at ${prefix}/room/`, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "no-preference" });
		await page.addInitScript(() => {
			Object.defineProperty(navigator, "connection", { value: { effectiveType: "3g" } });
		});
		const urls: string[] = [];
		page.on("request", request => urls.push(request.url()));
		await page.goto(`${prefix}/room/#intro`, { waitUntil: "commit" });
		await expect(page.locator(".intro-enter")).toBeVisible();
		await expect(page.locator("quine-room")).toHaveAttribute("data-render", "still");
		await expect(page.locator(".scene-manga img")).toBeVisible({ timeout: 12_000 });
		expect(urls.filter(url => url.includes("intro-manga"))).toEqual([
			expect.stringMatching(/\/compact-[\da-f]+-intro-manga-ink\.webp$/),
		]);
		expect(urls.filter(url => /room-scene\.|\.glb$|first-frame-|\/room\.[\w-]+\.css/.test(url))).toEqual([]);
		await expect(page.locator("#intro")).toBeHidden();
		const scene = page.waitForRequest(/\/room-scene\./);
		await page.locator("[data-room-quality]").click();
		await scene;
	});
}

test("desktop software rendering keeps the full intro and waits for an explicit 3D request", async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "connection", { value: { effectiveType: "4g", downlink: 10 } });
		const original = HTMLCanvasElement.prototype.getContext;
		Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
			value(this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
				if (this.hasAttribute("data-room-first-canvas") && args[0] === "webgl2") {
					return {
						getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 0x9246 }),
						getParameter: () => "ANGLE (Google, SwiftShader Device)",
					};
				}
				return original.apply(this, args);
			},
		});
	});
	const urls: string[] = [];
	page.on("request", request => urls.push(request.url()));
	await page.goto("/en/room/#intro", { waitUntil: "commit" });
	await expect(page.locator(".scene-manga img")).toBeVisible({ timeout: 12_000 });
	await expect(page.locator("#intro")).toBeHidden();
	await expect(page.locator("quine-room")).toHaveAttribute("data-render", "still");
	expect(urls.filter(url => /room-scene\.|\.glb$/.test(url))).toEqual([]);
	const scene = page.waitForRequest(/\/room-scene\./);
	await page.locator("[data-room-quality]").click();
	await scene;
});

for (const prefix of ["", "/en"]) {
	test(`early skip paints the reading list with stylesheet requests blocked at ${prefix}/`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.emulateMedia({ reducedMotion: "no-preference" });
		await page.addInitScript(() => {
			Object.defineProperty(navigator, "connection", { value: { effectiveType: "4g" } });
		});
		const requested: string[] = [];
		page.on("request", request => requested.push(request.url()));
		await page.route("**/*.css", route => route.abort());
		await page.goto(`${prefix}/room/#intro`, { waitUntil: "commit" });
		await page.locator(".intro-enter").click({ noWaitAfter: true });
		await expect(page.locator("#post-list")).toBeVisible();
		await expect(page.locator("#main-grid")).toHaveCSS("display", "grid");
		expect(await page.evaluate(() => location.pathname)).toBe(`${prefix}/`);
		expect(await page.evaluate(() => document.querySelector("#post-list")!
			.compareDocumentPosition(document.querySelector("#sidebar")!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
		expect(requested.filter(url => /\/room-scene\.|\.glb$/.test(url))).toEqual([]);
		await expect(page.locator('head link[rel="stylesheet"][href*="/_astro/"]')).toHaveCount(0);
	});
}

test("a second tap cannot restart a pending skip, and a stalled navigation can be retried", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/en/room/#intro", { waitUntil: "commit" });
	const link = page.locator(".intro-enter");
	await expect(link).toBeVisible();
	// Keep the old document alive just as a stalled response would. Observe
	// the capture handler's decision before suppressing the actual navigation.
	const tap = () => link.evaluate(anchor => {
		let blocked = false;
		anchor.addEventListener("click", event => {
			blocked = event.defaultPrevented;
			event.preventDefault();
		}, { once: true });
		anchor.click();
		return blocked;
	});
	expect(await tap()).toBe(false);
	await expect(link).toHaveAttribute("aria-busy", "true");
	expect(await tap()).toBe(true);
	await expect(link).not.toHaveAttribute("aria-busy", "true");
	expect(await tap()).toBe(false);
});
