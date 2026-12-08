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
