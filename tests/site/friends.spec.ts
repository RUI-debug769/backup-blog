import { expect, test } from "@playwright/test";
import { getFriendsList } from "../../src/data/friends";

const entries = getFriendsList();

test("browse a group, search, and restore the shared directory", async ({page}) => {
	await page.goto("/friends/");
	await expect(page.locator(".friend-card")).toHaveCount(entries.length);
	const group = page.getByRole("button", {name:/个人博客/});
	await group.click();
	await expect(page.locator(".friend-card")).toHaveCount(entries.filter(site => site.group === "blogs").length);
	await page.reload();
	await expect(group).toHaveAttribute("aria-pressed","true");
	await page.getByRole("searchbox").fill("no-such-blog-471");
	await expect(page.locator(".friend-section__empty")).toBeVisible();
	await page.getByRole("searchbox").fill("");
	await page.getByRole("button",{name:/^全部/}).last().click();
	await expect(page.locator(".friend-card")).toHaveCount(entries.length);
});

test("prepare and copy a link application on a phone", async ({page,context}) => {
	await page.setViewportSize({width:390,height:844});
	await context.grantPermissions(["clipboard-read","clipboard-write"]);
	await page.goto("/friends/");
	await page.getByLabel("站点名称").fill("A: B");
	await page.getByLabel("站点地址").fill("https://example.org/");
	const preview = page.locator(".application pre");
	await expect(preview).toContainText('site: "A: B"');
	await page.locator(".application button").click();
	expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(await preview.textContent());
	expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	await expect(page.locator("#comments")).toBeAttached();
});
