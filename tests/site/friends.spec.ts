import { expect, test } from "@playwright/test";
import { getFriendsList } from "../../src/data/friends";

const entries = getFriendsList();

test("browse a group, search, and restore the shared directory", async ({page}) => {
	await page.goto("/friends/", {waitUntil:"domcontentloaded"});
	await expect(page.locator(".friend-card")).toHaveCount(entries.length);
	const group = page.getByRole("button", {name:/个人博客/});
	await group.click();
	await expect(page.locator(".friend-card")).toHaveCount(entries.filter(site => site.group === "blogs").length);
	await page.reload({waitUntil:"domcontentloaded"});
	await expect(group).toHaveAttribute("aria-pressed","true");
	await page.locator(".friend-section__search").getByRole("searchbox").fill("no-such-blog-471");
	await expect(page.locator(".friend-section__empty")).toBeVisible();
	await page.locator(".friend-section__search").getByRole("searchbox").fill("");
	await page.getByRole("button",{name:/^全部/}).last().click();
	await expect(page.locator(".friend-card")).toHaveCount(entries.length);
});

test("prepare and copy a link application on a phone", async ({page,context}) => {
	await page.setViewportSize({width:390,height:844});
	await context.grantPermissions(["clipboard-read","clipboard-write"]);
	await page.goto("/friends/", {waitUntil:"domcontentloaded"});
	await page.getByLabel("站点名称").fill("A: B");
	await page.getByLabel("站点地址").fill("https://example.org/");
	const preview = page.locator(".application pre");
	await expect(preview).toContainText('site: "A: B"');
	await page.locator(".application button").click();
	expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(await preview.textContent());
	expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	await expect(page.locator("#comments")).toBeAttached();
});


test("shows the live directory and the exchange instructions", async ({ page }) => {
	await page.goto("/friends/", {waitUntil:"domcontentloaded"});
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
