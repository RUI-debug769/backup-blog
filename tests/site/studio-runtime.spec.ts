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
