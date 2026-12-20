import { expect, test } from "@playwright/test";

test("reader changes from Studio persist across navigation and restore cleanly", async ({
	page,
	baseURL,
}) => {
	await page.route("**/*", (route) =>
		route
			.request()
			.url()
			.startsWith(baseURL ?? "http://127.0.0.1:4321")
			? route.continue()
			: route.abort(),
	);
	const initial = {
		version: 1,
		disabled: [
			"nav.books",
			"widget.categories",
			"reader.categoryBar",
			"reader.share",
		],
	};
	await page.route("**/studio/public-settings", (route) =>
		route.fulfill({ json: initial }),
	);
	await page.addInitScript(() => {
		const boot = async () => {
			const path = "/src/utils/studio-runtime.ts";
			const { initReaderSettings } = await import(path);
			initReaderSettings(location.origin);
		};
		document.addEventListener("DOMContentLoaded", () => void boot(), {
			once: true,
		});
	});
	await page.goto("/#blog", { waitUntil: "domcontentloaded" });
	await expect(page.locator('[data-nav-key="books"]')).toHaveAttribute(
		"data-runtime-hidden",
		"true",
	);
	await expect(page.locator('[data-drawer-key="books"]')).toHaveAttribute(
		"data-runtime-hidden",
		"true",
	);
	await expect(page.locator('[data-sidebar-widget="categories"]')).toBeHidden();
	await expect(page.locator("#category-bar-region")).toBeHidden();
	const post = page.locator("#post-list .m3-blog-postcard__title").first();
	const href = await post.getAttribute("href");
	await page.waitForFunction(() => Boolean(window.swup?.hooks));
	await post.click();
	await expect(page).toHaveURL(new RegExp(href! + "$"));
	await expect(page.locator("html")).toHaveAttribute(
		"data-reader-disabled",
		/reader.share/,
	);
	await expect(page.locator("[data-article-share]")).toBeHidden();
	await page.evaluate(() =>
		window.dispatchEvent(
			new StorageEvent("storage", {
				key: "murdo-reader-settings-v1",
				newValue: JSON.stringify({ version: 2, disabled: [] }),
			}),
		),
	);
	await expect(page.locator('[data-nav-key="books"]')).not.toHaveAttribute(
		"data-runtime-hidden",
		"true",
	);
	await expect(
		page.locator('[data-sidebar-widget="categories"]'),
	).toBeVisible();
	await expect(page.locator("#category-bar-region")).toBeVisible();
	await expect(page.locator("[data-article-share]")).toBeVisible();
});

test("Markdown tools detach and return on the same article without duplicate handlers", async ({
	page,
}) => {
	test.setTimeout(90000);
	await page.goto("/wiki/", { waitUntil: "domcontentloaded" });
	await page.evaluate(async () => {
		const fixture = document.createElement("div");
		fixture.id = "reader-fixture";
		fixture.className = "custom-md";
		fixture.innerHTML = `
		<div class="expressive-code"><figure class="frame"><figcaption class="header"><button class="copy-btn">Copy</button></figcaption><pre>${'<span class="ec-line">x</span>'.repeat(100)}</pre></figure></div>
		<div data-audio-reader><audio data-audio-reader-media></audio><button data-audio-reader-toggle>Play</button></div>
		<div class="markdown-mermaid" data-mermaid><pre class="markdown-mermaid__fallback">graph TD; A-->B;</pre><div class="markdown-mermaid__diagram"></div></div>
		<div class="katex-display">x</div>
		<abbr class="m3-abbreviation" data-abbreviation-expansion aria-describedby="fixture-popover" tabindex="0">ABC</abbr><span popover="manual" id="fixture-popover">Definition</span>`;
		document.body.prepend(fixture);
		const audio = fixture.querySelector("audio")!;
		audio.play = async () => {
			audio.dataset.calls = String(Number(audio.dataset.calls ?? 0) + 1);
		};
		const path = "/src/utils/markdown-runtime.ts";
		const runtime = await import(path);
		runtime.bindMarkdownRuntime();
		await runtime.initMarkdownRuntime(fixture);
	});
	const fixture = page.locator("#reader-fixture");
	const toggle = fixture.locator(".collapse-toggle-btn");
	const svg = fixture.locator("[data-mermaid-svg]");
	const math = fixture.locator(".katex-display");
	const change = async (version: number, enabled: boolean) =>
		page.evaluate(
			async ({ version, enabled }) => {
				const path = "/src/utils/studio-runtime.ts";
				const { applyReaderSettings } = await import(path);
				applyReaderSettings({
					version,
					disabled: enabled
						? []
						: [
								"markdown.collapse",
								"markdown.audio",
								"markdown.copy",
								"markdown.mermaid",
								"markdown.math",
								"markdown.abbreviation",
							],
				});
			},
			{ version, enabled },
		);
	for (let i = 0; i < 2; i++) {
		await expect(toggle).toHaveCount(1);
		await expect(fixture.locator(".copy-btn")).toBeVisible();
		await expect(svg).toHaveCount(1, { timeout: 30000 });
		await math.scrollIntoViewIfNeeded();
		await expect(math).toHaveAttribute("data-scrollbar-initialized", "true");
		await fixture
			.locator("[data-audio-reader-toggle]")
			.evaluate((el: HTMLElement) => el.click());
		await expect(fixture.locator("audio")).toHaveAttribute(
			"data-calls",
			String(i + 1),
		);
		await fixture.locator("abbr").focus();
		await expect(fixture.locator("#fixture-popover")).toBeVisible();
		await change(i * 2 + 1, false);
		await expect(toggle).toHaveCount(0);
		await expect(svg).toHaveCount(0);
		await expect(fixture.locator(".copy-btn")).toBeHidden();
		await expect(fixture.locator("#fixture-popover")).toBeHidden();
		await expect(math).not.toHaveAttribute(
			"data-scrollbar-initialized",
			"true",
		);
		await fixture.locator("abbr").blur();
		await change(i * 2 + 2, true);
	}
	await expect(toggle).toHaveCount(1);
});

test("dormant navigation entries can be enabled and restored without a reload", async ({
	page,
}) => {
	test.skip(
		process.env.STUDIO_LIVE_PAGES !== "true",
		"Uses the ECS navigation layout",
	);
	await page.goto("/wiki/", { waitUntil: "domcontentloaded" });
	const keys = [
		"compass",
		"skills",
		"devices",
		"timeline",
		"games",
		"categories",
		"tags",
		"series",
		"github",
	];
	const links = page.locator(
		"[data-nav-key][data-nav-default-off], [data-drawer-key][data-nav-default-off]",
	);
	await expect(links).toHaveCount(keys.length * 2);
	const update = async (version: number, enabled: string[]) =>
		page.evaluate(
			async ({ version, enabled }) => {
				const path = "/src/utils/studio-runtime.ts";
				const { applyReaderSettings } = await import(path);
				applyReaderSettings({ version, enabled, disabled: [] });
			},
			{ version, enabled },
		);
	await update(
		1,
		keys.map((key) => "nav." + key),
	);
	await expect(
		page.locator(
			"[data-nav-default-off][data-nav-enabled]:is([data-nav-key],[data-drawer-key])",
		),
	).toHaveCount(keys.length * 2);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.locator("#nav-drawer-switch").click();
	await expect(page.locator('[data-drawer-key="skills"]')).toBeVisible();
	await update(2, []);
	await expect(page.locator('[data-drawer-key="skills"]')).toBeHidden();
	await expect(page.locator('[data-drawer-key="projects"]')).toBeVisible();
});
