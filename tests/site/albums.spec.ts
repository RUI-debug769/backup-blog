import { expect, test } from "@playwright/test";

test("opens an existing album and browses its images in the lightbox", async ({ page }) => {
	await page.goto("/albums/");
	await page.locator('a[href="/albums/rebuilding/"]').first().click();
	await expect(page).toHaveURL(/\/albums\/rebuilding\/$/);
	const images = page.locator(".album-gallery__item");
	await expect(images).toHaveCount(3);
	for (const image of await images.locator("img").all()) {
		await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
	}
	await images.nth(1).click();
	await expect(page.locator(".fancybox__container")).toBeVisible();
	await expect(page.locator(".fancybox__slide.is-selected img:not(.is-clone)")).toHaveAttribute("src", /workstation\.webp/);
	await page.keyboard.press("ArrowRight");
	await expect(page.locator(".fancybox__slide.is-selected img:not(.is-clone)")).toHaveAttribute("src", /shirone\.webp/);
	await page.keyboard.press("Escape");
	await expect(page.locator(".fancybox__container")).toHaveCount(0);
});
