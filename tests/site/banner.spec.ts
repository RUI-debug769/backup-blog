import { expect, test } from "@playwright/test";
import { siteConfig } from "../../src/config/siteConfig";
import I18nKey from "../../src/i18n/i18nKey";
import { i18n } from "../../src/i18n/translation";
import { resolveBannerState } from "../../src/utils/banner-state";

const ARTICLE_PATH = "/posts/2026-11-07-diting-write/";
const ARTICLE_TITLE = "从「记」到「写」：谛听 0.4 的返工";
const ARTICLE_DESCRIPTION =
	"0.3 的「写」只是更长的总结。0.4 把它改成短篇小说：同一批原话，白天求准，晚上求像。这篇写这次返工做对的、做错的，以及还没做完的。";
const ARTICLE_DATE = "2026-11-07";
// 页面上下文标题来自 i18n，按当前构建语种（zh）取值，避免写死某一种语言。
const FRIENDS_TITLE = i18n(I18nKey.friends);
const FRIENDS_DESCRIPTION = i18n(I18nKey.friendsBanner);
const ARCHIVE_TITLE = i18n(I18nKey.archive);
const ABOUT_TITLE = i18n(I18nKey.about);
const ARCHIVE_SUMMARY = new RegExp(`^\\d+ ${i18n(I18nKey.postsCount)}$`);
const SOLID_LABEL = i18n(I18nKey.wallpaperModeNone);
const BANNER_LABEL = i18n(I18nKey.wallpaperModeBanner);
const HOME_TEXT = siteConfig.banner.homeText;
const HOME_TITLE = HOME_TEXT.title;
const HOME_SUBTITLES = Array.isArray(HOME_TEXT.subtitle)
	? HOME_TEXT.subtitle
	: [HOME_TEXT.subtitle];
const FIRST_SUBTITLE = HOME_SUBTITLES[0];
const TYPEWRITER = HOME_TEXT.typewriter;

// Use the SSR picture and slide lists as the resource catalog. Production
// replaces the source directories with fingerprinted AVIF/WebP candidates.
async function bannerRequests(page: import("@playwright/test").Page) {
	const response = await page.request.get("/");
	expect(response.ok()).toBe(true);
	const html = await response.text();
	const resources = await page.evaluate(markup => {
		const template = document.createElement("template");
		template.innerHTML = markup;
		const stage = template.content.querySelector<HTMLElement>("#banner-wrapper")!;
		const urls: [string, string][] = [];
		for (const variant of ["desktop", "mobile"]) {
			const list = JSON.parse(stage.getAttribute("data-" + variant + "-images")!);
			for (const slides of [list.light, list.dark]) {
				slides?.forEach((src: string, i: number) => urls.push([src, variant + "/" + (i + 1)]));
			}
		}
		for (const source of stage.querySelectorAll("picture source")) {
			const variant = source.media.includes("min-width") ? "desktop" : "mobile";
			for (const candidate of source.srcset.split(",")) {
				urls.push([candidate.trim().split(/\s+/)[0], variant + "/1"]);
			}
		}
		return urls;
	}, html);
	const catalog = new Map(resources.map(([src, slide]) => [new URL(src, response.url()).href, slide]));
	expect([...catalog.values()]).toContain("desktop/1");
	expect([...catalog.values()]).toContain("mobile/1");
	const requests: string[] = [];
	page.on("request", request => {
		const url = request.url();
		const path = decodeURIComponent(url).match(/\/banner\/(desktop|mobile)\/(\d+)\.webp/);
		const slide = catalog.get(url) ?? (path && path[1] + "/" + path[2]);
		if (slide) requests.push(slide);
	});
	return { requests, html };
}

async function waitForBannerState(
	page: import("@playwright/test").Page,
	visible: boolean,
) {
	await page.waitForFunction(
		(expected) => document.body.dataset.bannerVisible === String(expected),
		visible,
	);
}

async function expectSubtitleTyping(page: import("@playwright/test").Page) {
	const subtitle = page.locator("#banner-wrapper [data-banner-home-copy] .banner-stage__quote");
	const expected = FIRST_SUBTITLE;
	await expect(subtitle).toHaveAttribute("data-subtitle-state", "typing");
	const typingText = await subtitle.textContent();
	expect(typingText).toBeTruthy();
	expect(expected.startsWith(typingText ?? "")).toBe(true);
	await expect(subtitle).toHaveAttribute("data-subtitle-state", "complete", {
		timeout: Math.max(7_500, FIRST_SUBTITLE.length * TYPEWRITER.speed + 10_000),
	});
	await expect(subtitle).toHaveText(expected);
}

async function expectBannerOverlap(page: import("@playwright/test").Page) {
	const geometry = await page.evaluate(() => {
		const banner = document.getElementById("banner-wrapper");
		const categoryBar = document.getElementById("category-bar-region");
		if (!banner || !categoryBar) return null;

		const rootStyle = getComputedStyle(document.documentElement);
		const resolveLength = (property: string): number => {
			let value = rootStyle.getPropertyValue(property).trim();
			const variable = value.match(/^var\((--[^,)]+)/);
			if (variable) value = rootStyle.getPropertyValue(variable[1]).trim();
			const numericValue = Number.parseFloat(value);
			return value.endsWith("rem")
				? numericValue * Number.parseFloat(rootStyle.fontSize)
				: numericValue;
		};

		return {
			actual:
				banner.getBoundingClientRect().bottom -
				categoryBar.getBoundingClientRect().top,
			expected: resolveLength("--banner-panel-overlap"),
		};
	});

	expect(geometry).not.toBeNull();
	expect(geometry?.actual).toBeCloseTo(geometry?.expected ?? 0, 0);
}

async function expectWaveGeometry(
	page: import("@playwright/test").Page,
	expectedScale: string,
) {
	const geometry = await page.locator(".banner-waves").evaluate((waves) => {
		const rootStyle = getComputedStyle(document.documentElement);
		const layer = waves.querySelector<HTMLElement>(".banner-waves__layer");
		if (!layer) return null;
		const overlapProperty = rootStyle
			.getPropertyValue("--banner-panel-overlap")
			.trim();
		const overlapVariable = overlapProperty.match(/^var\((--[^,)]+)/);
		const overlapValue = overlapVariable
			? rootStyle.getPropertyValue(overlapVariable[1]).trim()
			: overlapProperty;
		const overlap = Number.parseFloat(overlapValue);
		return {
			height: waves.getBoundingClientRect().height,
			overlap: overlapValue.endsWith("rem")
				? overlap * Number.parseFloat(rootStyle.fontSize)
				: overlap,
			scale: getComputedStyle(layer)
				.getPropertyValue("--banner-wave-scale-y")
				.trim(),
		};
	});

	expect(geometry).not.toBeNull();
	expect(geometry?.height).toBeGreaterThan(geometry?.overlap ?? 0);
	expect(Number(geometry?.scale)).toBe(Number(expectedScale));
}

async function expectWavesAnimated(
	page: import("@playwright/test").Page,
	animated: boolean,
) {
	await expect(page.locator(".banner-waves")).toBeVisible();
	await expect.poll(() => page.locator(".banner-waves").evaluate(
		waves => waves.getAnimations({ subtree: true }).length > 0,
	)).toBe(animated);
}

async function expectRouteProgressAtAppBarBottom(
	page: import("@playwright/test").Page,
) {
	const rootSize = await page.evaluate(() =>
		Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
	);
	await expect(page.locator(".route-progress")).toHaveCSS(
		"top",
		`${rootSize * 4}px`,
	);
}

async function expectCompactTop(page: import("@playwright/test").Page) {
	const rootSize = await page.evaluate(() =>
		Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
	);
	await expect(page.locator("#main-layout")).toHaveCSS(
		"top",
		`${rootSize * 5.5}px`,
	);
}

test.describe("banner wallpaper", () => {
	test.beforeEach(async ({ page }) => {
		await page.addInitScript(() => sessionStorage.setItem("introPlayed", "1"));
		await page.route("**/live2d/js/*.js", (route) => route.abort());
	});

	test("uses mutually exclusive home and contextual copy modes", () => {
		const base = {
			mode: "banner" as const,
			viewport: "desktop" as const,
			imageCount: 1,
			carouselEnabled: false,
			reducedMotion: false,
		};
		expect(resolveBannerState({ ...base, page: "home" }).copyMode).toBe("home");
		expect(resolveBannerState({ ...base, page: "post" }).copyMode).toBe(
			"context",
		);
		expect(resolveBannerState({ ...base, page: "notFound" }).copyMode).toBe(
			"context",
		);
		expect(
			resolveBannerState({ ...base, viewport: "mobile", page: "post" })
				.copyMode,
		).toBeNull();
	});

	test("server response includes article banner context", async ({
		request,
	}) => {
		const response = await request.get(ARTICLE_PATH);
		expect(response.ok()).toBe(true);
		const html = await response.text();
		expect(html).toContain("data-banner-context-title");
		expect(html).toContain(ARTICLE_TITLE);
		expect(html).toContain(ARTICLE_DESCRIPTION);
		expect(html).toContain(`datetime="${ARTICLE_DATE}"`);
	});

	test("centers article context in a bounded box with home-scale type", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 1000 });
		await page.goto(ARTICLE_PATH, { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		const stage = page.locator("#banner-wrapper");
		const context = stage.locator("[data-banner-context]");
		await expect(stage).toHaveAttribute("data-copy-mode", "context");
		await expect(context).toBeVisible();
		await expect(context.locator("[data-banner-context-title]")).toHaveText(
			ARTICLE_TITLE,
		);
		await expect(
			context.locator("[data-banner-context-description]"),
		).toHaveText(ARTICLE_DESCRIPTION);
		await expect(context.locator("time")).toHaveAttribute(
			"datetime",
			ARTICLE_DATE,
		);

		const layout = await context.evaluate((element) => {
			const stage = document.getElementById("banner-wrapper");
			const homeTitle = document.querySelector<HTMLElement>(
				"[data-banner-home-copy] .banner-brand",
			);
			const title = element.querySelector<HTMLElement>(
				"[data-banner-context-title]",
			);
			if (!stage || !homeTitle || !title) return null;
			const stageRect = stage.getBoundingClientRect();
			const boxRect = element.getBoundingClientRect();
			return {
				centerX: Math.abs(
					boxRect.left +
						boxRect.width / 2 -
						(stageRect.left + stageRect.width / 2),
				),
				centerY: Math.abs(
					boxRect.top +
						boxRect.height / 2 -
						(stageRect.top + stageRect.height / 2),
				),
				boxWidth: boxRect.width,
				maxWidth: Number.parseFloat(getComputedStyle(element).maxWidth),
				titleSize: getComputedStyle(title).fontSize,
				homeTitleSize: getComputedStyle(homeTitle).fontSize,
				textAlign: getComputedStyle(element).textAlign,
				overflows:
					element.scrollWidth > element.clientWidth ||
					element.scrollHeight > element.clientHeight,
			};
		});
		expect(layout).not.toBeNull();
		expect(layout?.centerX).toBeLessThan(1);
		expect(layout?.centerY).toBeLessThan(1);
		expect(layout?.boxWidth).toBeLessThanOrEqual(1024);
		expect(Number.parseFloat(layout?.titleSize ?? "0")).toBeLessThanOrEqual(
			Number.parseFloat(layout?.homeTitleSize ?? "0"),
		);
		expect(layout?.textAlign).toBe("center");
		expect(layout?.overflows).toBe(false);
	});

	test("fits long contextual titles onto one line at desktop widths", async ({
		page,
	}) => {
		for (const width of [1440, 1024]) {
			await page.setViewportSize({ width, height: 1000 });
			await page.goto(ARTICLE_PATH, {
				waitUntil: "domcontentloaded",
			});
			await waitForBannerState(page, true);
			const title = page.locator("[data-banner-context-title]");
			await title.evaluate((element) => {
				element.textContent = "A deliberately long contextual title";
				window.dispatchEvent(new Event("resize"));
			});
			await expect(title).toHaveAttribute("data-title-fit", "scaled");
			const layout = await title.evaluate((element) => {
				const style = getComputedStyle(element);
				return {
					fontSize: Number.parseFloat(style.fontSize),
					lineHeight: Number.parseFloat(style.lineHeight),
					height: element.getBoundingClientRect().height,
					overflows: element.scrollWidth > element.clientWidth,
					whiteSpace: style.whiteSpace,
				};
			});
			expect(layout.overflows).toBe(false);
			expect(layout.whiteSpace).toBe("nowrap");
			expect(layout.height).toBeLessThanOrEqual(layout.lineHeight + 1);
			expect(layout.fontSize).toBeGreaterThanOrEqual(36);
			expect(layout.fontSize).toBeLessThan(80);
		}
	});

	test("shows localized context on a non-post page", async ({ page }) => {
		await page.goto("/friends/", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		const context = page.locator("[data-banner-context]");
		await expect(context.locator("[data-banner-context-title]")).toHaveText(
			FRIENDS_TITLE,
		);
		await expect(
			context.locator("[data-banner-context-description]"),
		).toHaveText(FRIENDS_DESCRIPTION);
		await expect(context.locator("[data-banner-context-meta]")).toBeHidden();
	});

	test("shows collection context and omits duplicate supporting text", async ({
		page,
	}) => {
		await page.goto("/archive/", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expect(page.locator("[data-banner-context-title]")).toHaveText(
			ARCHIVE_TITLE,
		);
		await expect(page.locator("[data-banner-context-description]")).toHaveText(
			ARCHIVE_SUMMARY,
		);

		await page.goto("/about/", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expect(page.locator("[data-banner-context-title]")).toHaveText(
			ABOUT_TITLE,
		);
		await expect(page.locator("[data-banner-context-details]")).toBeHidden();
	});

	test("server response keeps the complete home subtitle", async ({
		request,
	}) => {
		const response = await request.get("/");
		expect(response.ok()).toBe(true);
		const html = await response.text();
		expect(html).toContain(FIRST_SUBTITLE);
		expect(html).toContain("<picture");
		expect(html).toContain('fetchpriority="high"');
		expect(html).not.toContain("/assets/banner/desktop/1.webp");
	});

	test("detaches initial picture sources on dark desktop and mobile entries", async ({
		page,
	}) => {
		await page.addInitScript(() => localStorage.setItem("theme", "dark"));
		for (const viewport of [
			{ width: 1440, height: 1000 },
			{ width: 390, height: 844 },
		]) {
			await page.setViewportSize(viewport);
			await page.goto("/#blog", { waitUntil: "domcontentloaded" });
			await waitForBannerState(page, true);
			await expect(
				page.locator(".banner-stage__media picture source"),
			).toHaveCount(0);
		}
	});

	test("detaches initial picture sources after a runtime theme switch", async ({
		page,
	}) => {
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expect(
			page.locator(".banner-stage__media picture source"),
		).not.toHaveCount(0);
		await page.evaluate(() => {
			document.documentElement.classList.add("dark");
			window.dispatchEvent(
				new CustomEvent("shirone:theme-change", {
					detail: { isDark: true },
				}),
			);
		});
		await expect(
			page.locator(".banner-stage__media picture source"),
		).toHaveCount(0);
	});

	test("desktop exposes subtitle typewriter controls", async ({ page }) => {
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expect(page.locator("#banner-wrapper")).toHaveAttribute(
			"data-subtitle-typewriter-enabled",
			String(TYPEWRITER.enable),
		);
		await expect(page.locator("#banner-wrapper")).toHaveAttribute(
			"data-subtitle-typewriter-speed",
			String(TYPEWRITER.speed),
		);
		await expect(page.locator("#banner-wrapper")).toHaveAttribute(
			"data-subtitle-typewriter-delete-speed",
			String(TYPEWRITER.deleteSpeed ?? 50),
		);
		await expect(page.locator("#banner-wrapper")).toHaveAttribute(
			"data-subtitle-typewriter-pause-time",
			String(TYPEWRITER.pauseTime ?? 2000),
		);
		await expect(page.locator("#banner-wrapper")).toHaveAttribute(
			"data-subtitle-typewriter-loop",
			String(TYPEWRITER.loop),
		);
		await expect(page.locator("#banner-wrapper")).toHaveAttribute(
			"data-home-subtitles",
			JSON.stringify(HOME_SUBTITLES),
		);
	});

	test("desktop loads only desktop images and types home subtitle", async ({
		page,
	}) => {
		const { requests } = await bannerRequests(page);

		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		expect(
			await page
				.locator(".banner-stage__image--front")
				.evaluate((image) => image.getAnimations().length),
		).toBe(0);
		await expect(page.locator("#banner-wrapper .banner-brand")).toHaveText(HOME_TITLE);
		await expectSubtitleTyping(page);
		await expect(page.locator("#navbar")).toHaveClass(
			/top-app-bar--transparent/,
		);
		await expect(page.locator(".route-progress")).toHaveCSS("top", "0px");
		await expect(page.locator(".banner-waves__layer")).toHaveCount(4);
		await expectWavesAnimated(page, true);
		await expectBannerOverlap(page);
		await expectWaveGeometry(page, "1");
		await expect(page.locator("#main-layout")).toHaveCSS(
			"top",
			/^[4-9]\d{2}(\.\d+)?px$/,
		);
		expect(
			requests.some((request) => request.startsWith("desktop/")),
		).toBe(true);
		expect(requests.some((request) => request.startsWith("mobile/"))).toBe(
			false,
		);
	});

	test("desktop progress moves below the app bar after leaving the Banner", async ({
		page,
	}) => {
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expect(page.locator(".route-progress")).toHaveCSS("top", "0px");

		await page.evaluate(() => window.scrollTo(0, window.innerHeight));
		await page.waitForFunction(
			() => document.body.dataset.bannerScrolled === "true",
		);
		await expect(page.locator("#navbar")).not.toHaveClass(
			/top-app-bar--transparent/,
		);
		await expectRouteProgressAtAppBarBottom(page);
	});

	test("mobile post hides wallpaper and keeps compact content geometry", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		const { requests } = await bannerRequests(page);

		await page.goto(ARTICLE_PATH, { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, false);
		await expect(page.locator("#banner-wrapper")).toBeHidden();
		await expect(page.locator(".banner-waves")).toBeHidden();
		await expectCompactTop(page);
		await expect(page.locator("#navbar")).not.toHaveClass(
			/top-app-bar--transparent/,
		);
		await expectRouteProgressAtAppBarBottom(page);
		expect(requests).toEqual([]);
	});

	test("mobile home loads only mobile image resources", async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		const { requests } = await bannerRequests(page);

		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expectWavesAnimated(page, true);
		await expectBannerOverlap(page);
		await expectWaveGeometry(page, "0.72");
		expect(requests.some((request) => request.startsWith("mobile/"))).toBe(
			true,
		);
		expect(
			requests.some((request) => request.startsWith("desktop/")),
		).toBe(false);
	});

	test("tablet home keeps the full wave geometry at the desktop breakpoint", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 768, height: 900 });
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expectWavesAnimated(page, true);
		await expectBannerOverlap(page);
		await expectWaveGeometry(page, "1");
	});

	test("solid preference persists after SSR banner discovery", async ({
		page,
	}) => {
		const { requests, html } = await bannerRequests(page);
		expect(html).toContain('fetchpriority="high"');
		await page.addInitScript(() =>
			localStorage.setItem("wallpaper-mode", "none"),
		);


		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, false);
		await expect(page.locator("#banner-wrapper")).toBeHidden();
		await expect(page.locator(".banner-waves")).toBeHidden();
		await expectCompactTop(page);
		// Solid 模式可在首图请求前隐藏横幅；SSR 候选必须存在，且只发现首张桌面图。
		// 同一张图可能以多种候选格式（AVIF/WebP、不同宽度）被请求，按幻灯片去重。
		const discovered = [...new Set(requests)];
		expect(discovered.length).toBeLessThanOrEqual(1);
		if (discovered.length === 1) expect(discovered[0]).toBe("desktop/1");
	});

	test("display settings switches modes immediately and persists", async ({
		page,
	}) => {
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await page.locator("#display-settings-switch").click();
		await page.getByText(SOLID_LABEL, { exact: true }).click();
		await waitForBannerState(page, false);
		expect(
			await page.evaluate(() => localStorage.getItem("wallpaper-mode")),
		).toBe("none");
		await expectCompactTop(page);

		await page.reload({ waitUntil: "domcontentloaded" });
		await waitForBannerState(page, false);
		await page.locator("#display-settings-switch").click();
		await page.getByText(BANNER_LABEL, { exact: true }).click();
		await waitForBannerState(page, true);
	});

	test("automatic carousel crossfades to the next desktop image", async ({
		page,
	}) => {
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		const desktopImageCount = await page
			.locator("#banner-wrapper")
			.evaluate((stage) => {
				const value = (stage as HTMLElement).dataset.desktopImages;
				if (!value) return 0;
				const parsed = JSON.parse(value);
				return Array.isArray(parsed)
					? parsed.length
					: (parsed?.light?.length ?? 0);
			});
		test.skip(
			desktopImageCount < 2,
			"carousel requires at least two desktop images",
		);
		const before = await page
			.locator(".banner-stage__image--active")
			.getAttribute("src");
		await page.waitForFunction(
			(initial) =>
				document
					.querySelector<HTMLImageElement>(".banner-stage__image--active")
					?.getAttribute("src") !== initial,
			before,
			{ timeout: 10000 },
		);
		const after = await page
			.locator(".banner-stage__image--active")
			.getAttribute("src");
		expect(after).not.toBe(before);
	});

	test("carousel visits every desktop image in order without repeating the first slide", async ({
		page,
	}) => {
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		const images = await page.locator("#banner-wrapper").evaluate((stage) => {
			const value = (stage as HTMLElement).dataset.desktopImages;
			if (!value) return [];
			const parsed = JSON.parse(value);
			return Array.isArray(parsed) ? parsed : (parsed?.light ?? []);
		});
		test.skip(
			!Array.isArray(images) || images.length < 4,
			"carousel order test requires four desktop images",
		);

		const interval = await page
			.locator("#banner-wrapper")
			.evaluate((stage) =>
				Math.max(
					Number.parseInt(
						(stage as HTMLElement).dataset.carouselInterval || "6000",
						10,
					),
					3000,
				),
			);
		test.setTimeout(30_000 + images.length * (interval + 2_500));
		const seen: string[] = [];
		const readActiveSrc = () =>
			page
				.locator(".banner-stage__image--active")
				.getAttribute("src")
				.then((src) => src || "");

		seen.push(await readActiveSrc());
		for (let step = 1; step < images.length; step += 1) {
			const previous = seen.at(-1);
			await page.waitForFunction(
				(expected) =>
					document
						.querySelector<HTMLImageElement>(".banner-stage__image--active")
						?.getAttribute("src") !== expected,
				previous,
				{ timeout: interval + 2500 },
			);
			seen.push(await readActiveSrc());
		}

		expect(seen).toHaveLength(images.length);
		expect(new Set(seen).size).toBe(images.length);
		for (let index = 0; index < images.length; index += 1) {
			expect(seen[index]).toContain(images[index].split("/").pop() || "");
		}
	});

	test("reduced motion keeps the initial slide static", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expect(
			page.locator("#banner-wrapper [data-banner-home-copy] .banner-stage__quote"),
		).toHaveText(FIRST_SUBTITLE);
		await expect(
			page.locator("#banner-wrapper [data-banner-home-copy] .banner-stage__quote"),
		).toHaveAttribute("data-subtitle-state", "complete");
		await expectWavesAnimated(page, false);
		const before = await page
			.locator(".banner-stage__image--active")
			.getAttribute("src");
		await page.waitForTimeout(6500);
		const after = await page
			.locator(".banner-stage__image--active")
			.getAttribute("src");
		expect(after).toBe(before);
	});

	test("manual reduced motion keeps the wave boundary static", async ({
		page,
	}) => {
		await page.addInitScript(() =>
			localStorage.setItem("mc-motion", "reduced"),
		);
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expect(
			page.locator("#banner-wrapper [data-banner-home-copy] .banner-stage__quote"),
		).toHaveText(FIRST_SUBTITLE);
		await expect(
			page.locator("#banner-wrapper [data-banner-home-copy] .banner-stage__quote"),
		).toHaveAttribute("data-subtitle-state", "complete");
		await expect(page.locator("html")).toHaveClass(/motion-reduced/);
		await expectWavesAnimated(page, false);
	});

	test("Swup replaces contextual copy without retaining the previous page", async ({
		page,
	}) => {
		await page.goto("/#blog", { waitUntil: "domcontentloaded" });
		await waitForBannerState(page, true);
		await expect(page.locator("#banner-wrapper")).toHaveAttribute(
			"data-copy-mode",
			"home",
		);
		await page.waitForFunction(() => Boolean(window.swup?.hooks));

		await page.evaluate(() => {
			(
				window as typeof window & { __swupPersistenceProbe?: string }
			).__swupPersistenceProbe = "preserved";
		});
		await page
			.locator(
				`#swup-container a.m3-blog-postcard__title[href="${ARTICLE_PATH}"]`,
			)
			.click();
		await page.waitForFunction(
			() =>
				document.getElementById("swup-container")?.dataset.currentPage ===
				"post",
		);
		await expect(page.locator("[data-banner-context-title]")).toHaveText(
			ARTICLE_TITLE,
		);
		await expect(page.locator("#banner-wrapper")).toHaveAttribute(
			"aria-label",
			ARTICLE_TITLE,
		);
		expect(
			await page.evaluate(
				() =>
					(window as typeof window & { __swupPersistenceProbe?: string })
						.__swupPersistenceProbe,
			),
		).toBe("preserved");

		await page.locator('#navbar a[href="/friends/"]').click();
		await page.waitForFunction(
			() =>
				document.getElementById("swup-container")?.dataset.currentPage ===
				"friends",
		);
		await expect(page.locator("[data-banner-context-title]")).toHaveText(
			FRIENDS_TITLE,
		);
		await expect(page.locator("[data-banner-context-description]")).toHaveText(
			FRIENDS_DESCRIPTION,
		);
		await expect(page.locator("[data-banner-context-meta]")).toBeHidden();
		expect(
			await page.evaluate(
				() =>
					(window as typeof window & { __swupPersistenceProbe?: string })
						.__swupPersistenceProbe,
			),
		).toBe("preserved");
	});

	test("animates contextual copy only on motion-enabled desktop navigation", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 1000 });
		await page.goto("/#blog", { waitUntil: "networkidle" });
		await page.waitForFunction(() => Boolean(window.swup?.hooks));
		await page.evaluate((path) => window.swup?.navigate(path), ARTICLE_PATH);
		await page.waitForFunction(
			() =>
				document.getElementById("swup-container")?.dataset.currentPage ===
				"post",
		);
		await waitForBannerState(page, true);
		await page.evaluate(() => {
			const stage = document.getElementById("banner-wrapper");
			if (!stage) return;
			const states: string[] = [];
			new MutationObserver(() => {
				states.push(stage.dataset.contextMotion || "");
			}).observe(stage, {
				attributes: true,
				attributeFilter: ["data-context-motion"],
			});
			(
				window as typeof window & { __bannerMotionStates?: string[] }
			).__bannerMotionStates = states;
		});

		await page.locator('#navbar a[href="/friends/"]').click();
		await page.waitForFunction(
			() =>
				document.getElementById("swup-container")?.dataset.currentPage ===
				"friends",
		);
		await page.waitForFunction(() => {
			const states =
				(window as typeof window & { __bannerMotionStates?: string[] })
					.__bannerMotionStates || [];
			return (
				states.includes("in") &&
				document.getElementById("banner-wrapper")?.dataset.contextMotion ===
					"idle"
			);
		});
		const states = await page.evaluate(
			() =>
				(window as typeof window & { __bannerMotionStates?: string[] })
					.__bannerMotionStates || [],
		);
		expect(states).toContain("out");
		expect(states).toContain("in");
		expect(states.at(-1)).toBe("idle");
	});

	test("skips contextual copy animation on mobile and reduced motion", async ({
		page,
	}) => {
		for (const setup of [
			async () => page.setViewportSize({ width: 390, height: 844 }),
			async () => {
				await page.setViewportSize({ width: 1440, height: 1000 });
				await page.emulateMedia({ reducedMotion: "reduce" });
			},
		]) {
			await setup();
			await page.goto(ARTICLE_PATH, { waitUntil: "domcontentloaded" });
			await page.waitForFunction(() => Boolean(window.swup?.hooks));
			await page.evaluate(() => {
				(
					window.swup as typeof window.swup & {
						navigate: (url: string) => void;
					}
				).navigate("/friends/");
			});
			await page.waitForFunction(
				() =>
					document.getElementById("swup-container")?.dataset.currentPage ===
					"friends",
			);
			await expect(page.locator("#banner-wrapper")).toHaveAttribute(
				"data-context-motion",
				"idle",
			);
		}
	});

	test("Swup home to post removes mobile wallpaper without leaving a gap", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/#blog", { waitUntil: "networkidle" });
		await waitForBannerState(page, true);
		await expect(page.locator(".banner-waves")).toHaveCount(1);

		await page.evaluate(() => {
			(
				document.querySelector(
					'#swup-container a[href^="/posts/"]',
				) as HTMLAnchorElement
			)?.click();
		});
		await page.waitForFunction(
			() =>
				document.getElementById("swup-container")?.dataset.currentPage ===
				"post",
		);
		await waitForBannerState(page, false);
		await expect(page.locator(".banner-waves")).toHaveCount(1);
		await expect(page.locator(".banner-waves")).toBeHidden();
		await expectCompactTop(page);
	});
});
