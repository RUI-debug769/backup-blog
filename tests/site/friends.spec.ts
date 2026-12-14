import { expect, test } from "@playwright/test";

test("shows the live directory and the exchange instructions", async ({ page }) => {
	await page.goto("/friends/");
	await expect(page.locator(".friend-card")).toHaveCount(3);
	await expect(page.locator(".friend-card[href='https://astro.build/']")).toHaveAttribute("rel", "noopener noreferrer");
	await expect(page.locator('main a[href^="https://github.com/RUI-debug769/blog-comments/issues/new?"]').last()).toBeVisible();
});

test("restores a shared search and recovers from an unknown tag", async ({ page }) => {
	await page.goto("/friends/?q=terrytao.wordpress.com&tag=obsolete");
	const cards = page.locator(".friend-card");
	await expect(cards).toHaveCount(1);
	await expect(cards.first()).toHaveAttribute("href", "https://terrytao.wordpress.com/");
	await page.locator(".friend-section__search-clear").click();
	await expect(cards).toHaveCount(3);
});
