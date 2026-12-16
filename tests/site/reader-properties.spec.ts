import { expect, test } from "@playwright/test";

test.skip(
	process.env.PLAYWRIGHT_BILINGUAL_BUILD !== "true",
	"Uses pnpm build:bilingual",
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

for (const base of ["", "/en"]) {
	const edition = base || "zh";

	test(
		edition + " internal home links never replay an external arrival",
		async ({ page }) => {
			for (const source of ["/archive/", "/#blog"]) {
				await page.goto(base + source);
				await page.waitForFunction(() => !!window.swup);
				if (source === "/#blog") {
					await page.locator("#featured-posts a").first().click();
					await expect(page.locator("#swup-container")).toHaveAttribute(
						"data-current-page",
						"post",
					);
				}
				await page.locator('#top-row [data-nav-key="home"]').first().click();
				await expect(page.locator("#swup-container")).toHaveAttribute(
					"data-current-page",
					"home",
				);
				await page.waitForLoadState("networkidle");
				expect(new URL(page.url()).pathname).toBe(base + "/");
				await expect(page.locator("#featured-posts a").first()).toBeVisible();
				await expect(page.locator("quine-room")).toHaveCount(0);
			}
		},
	);

	test(
		edition +
			" shelf matches the original catalog after every filter, batch and reload",
		async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 });
			const path = base + "/books/?keep=1&keep=2#shelf";
			await page.goto(path);
			const result = page.locator("#books-matches");
			await expect(result).not.toBeEmpty();
			const entries = await page.evaluate(async () => {
				// Read the complete server response independently of client-side pagination.
				const raw = await (await fetch(location.href)).text();
				const doc = new DOMParser().parseFromString(raw, "text/html");
				return Array.from(
					doc.querySelectorAll<HTMLElement>("#books-grid .book-card"),
					(card) => ({
						id: card.id,
						status: card.dataset.status,
						genres: card.dataset.genres!.split("|"),
						text: card.dataset.search!,
					}),
				);
			});
			expect(entries.length).toBeGreaterThan(36);
			const input = page.locator("#books-search");
			const more = page.locator("#books-more");
			const status = page.locator('.books-chip[data-kind="status"]');
			const genre = page.locator('.books-chip[data-kind="genre"]');
			const expected = { status: "all", genre: "all", q: "" };
			async function check(limit = 36) {
				const filtered = entries.filter(
					(entry) =>
						(expected.status === "all" || entry.status === expected.status) &&
						(expected.genre === "all" ||
							entry.genres.includes(expected.genre)) &&
						entry.text.includes(expected.q.trim().toLowerCase()),
				);
				const n = filtered.length;
				await expect(result).toHaveText(
					base ? (n === 1 ? "1 match" : `${n} matches`) : `匹配 ${n} 本`,
				);
				expect(
					await page
						.locator("#books-grid .book-card")
						.evaluateAll((cards) => cards.map((c) => c.id)),
				).toEqual(filtered.slice(0, limit).map((entry) => entry.id));
				await expect(more).toBeVisible({ visible: filtered.length > limit });
				await expect(page.locator("#books-empty")).toBeVisible({
					visible: !filtered.length,
				});
				const url = new URL(page.url());
				expect(url.hash).toBe("#shelf");
				expect(url.searchParams.getAll("keep")).toEqual(["1", "2"]);
				for (const [key, value] of Object.entries(expected)) {
					expect(url.searchParams.get(key)).toBe(
						!value || (key !== "q" && value === "all") ? null : value,
					);
				}
			}
			await check();
			await more.click();
			await check(72);
			for (const [s, g] of [
				[1, 0],
				[1, 1],
				[0, 1],
				[0, 0],
			]) {
				for (const [key, chip] of [
					["status", status.nth(s)],
					["genre", genre.nth(g)],
				] as const) {
					expected[key] = (await chip.getAttribute("data-filter"))!;
					await chip.click();
					await check();
				}
				for (const q of [
					entries[s + g].text.slice(0, 1),
					" A+%# ",
					"all",
					"",
				]) {
					expected.q = q;
					await input.fill(q);
					await check();
				}
			}
			// Exercise zero, one and many with the actual catalog, including a reload at one.
			const unique = entries.find(({ text }) =>
				entries.filter((entry) => entry.text.includes(text.trim())).length === 1,
			)!;
			for (const q of [unique.text.trim() + "-not-found", "", unique.text.trim()]) {
				expected.q = q;
				await input.fill(q);
				await check();
			}
			await expect(page.locator("#books-grid .book-card")).toHaveCount(1);
			await page.reload();
			await check();
			expected.q = entries[0].text.slice(0, 2);
			await input.fill(expected.q);
			await page.reload();
			await expect(input).toHaveValue(expected.q);
			await check();
		},
	);

	test(
		edition +
			" latest theme wins across interrupted transitions and manual friend colors",
		async ({ page }) => {
			await page.emulateMedia({
				colorScheme: "light",
				reducedMotion: "no-preference",
			});
			await page.setViewportSize({ width: 390, height: 844 });
			await page.addInitScript(() => localStorage.setItem("theme", "light"));
			await page.goto(base + "/friends/");
			await page.waitForFunction(() => window.swup);
			const color = page.locator('.application input[type="color"]');
			const primary = () =>
				page.evaluate(() =>
					getComputedStyle(document.documentElement)
						.getPropertyValue("--mc-primary")
						.trim()
						.toLowerCase(),
				);
			await expect(color).toHaveValue(await primary());
			expect(
				await page
					.locator(".application")
					.evaluate((el) => getComputedStyle(el).backgroundColor),
			).toMatch(/(?:\/\s*0?\.75|, 0?\.75\))/);
			const errors: string[] = [];
			page.on("pageerror", (error) => errors.push(error.message));
			for (const order of [
				"reverse",
				"forward",
				"reject",
				"throw",
				"timeout",
			]) {
				const count = await page.evaluate((order) => {
					const updates: Array<() => void> = [];
					const pending = new Promise<void>(() => {});
					Object.defineProperty(document, "startViewTransition", {
						configurable: true,
						value: (apply: () => void) => {
							updates.push(apply);
							if (order === "throw") throw new Error("cancel");
							if (order === "reject")
								return {
									ready: Promise.reject("cancel"),
									finished: Promise.reject("cancel"),
								};
							return { ready: pending, finished: pending };
						},
					});
					const button = document.querySelector<HTMLButtonElement>(
						'[aria-label="Light/Dark Mode"]',
					)!;
					button.click();
					button.click();
					if (order === "reverse") updates.reverse();
					if (order === "reverse" || order === "forward")
						updates.forEach((apply) => apply());
					return updates.length;
				}, order);
				expect(count).toBe(2);
				const dark = await page.evaluate(() => localStorage.theme === "dark");
				await expect
					.poll(() =>
						page.evaluate(() =>
							document.documentElement.classList.contains("dark"),
						),
					)
					.toBe(dark);
				await expect(color).toHaveValue(await primary());
			}
			await color.fill("#123456");
			await page.getByRole("button", { name: "Light/Dark Mode" }).click();
			await expect(page.locator("html")).toHaveClass(/\bdark\b/);
			await expect(color).toHaveValue("#123456");
			await expect(page.locator(".application pre")).toContainText(
				'color: "#123456"',
			);
			expect(errors).toEqual([]);
		},
	);

	test(
		edition +
			" navigation fits at breakpoints and labels follow the current edition",
		async ({ page }) => {
			await page.goto(base + "/categories/");
			await page.evaluate(() => document.fonts.ready);
			await expect(page.locator(".math-sig").first()).toContainText(
				base ? "Thought" : "思想",
			);
			const names = await page
				.locator(".category-index__name")
				.allTextContents();
			expect(names.length).toBeGreaterThan(0);
			expect(names.join(",")).toMatch(
				base ? /Projects|Notes|Journal/ : /项目|笔记|随笔/,
			);
			for (const width of [360, 414, 768, 1023, 1024, 1100, 1279, 1280, 1440]) {
				await page.setViewportSize({ width, height: 850 });
				await expect(page.locator("#nav-drawer-switch")).toBeVisible({
					visible: width < 1024,
				});
				await expect
					.poll(
						() =>
							page.evaluate(() => {
								const boxes = Array.from(
									document.querySelectorAll(".top-app-bar__nav-link"),
								)
									.map((link) => link.getBoundingClientRect())
									.filter((b) => b.width);
								if (innerWidth < 1024) return boxes.length === 0;
								return (
									boxes.length > 1 &&
									boxes.every(
										(b, i) =>
											b.left >= 0 &&
											b.right <= innerWidth &&
											(!i || boxes[i - 1].right <= b.left + 1),
									)
								);
							}),
						{ message: "width=" + width },
					)
					.toBe(true);
			}
		},
	);

	test(
		edition + " counters fill every footer and never duplicate a pageview",
		async ({ page }) => {
			const hits: string[] = [];
			await page.route("https://murdo.goatcounter.com/**", async (route) => {
				const url = new URL(route.request().url());
				if (url.pathname === "/count") {
					hits.push(url.searchParams.get("p")!);
					return route.fulfill({ status: 204 });
				}
				const total = url.pathname === "/counter/TOTAL.json";
				return route.fulfill({
					status: total ? 200 : 404,
					headers: { "access-control-allow-origin": "*" },
					json: { count: total ? 727 : 0, count_unique: 128 },
				});
			});
			const path = base + "/posts/2026-11-20-prompt-evolution-recap/";
			await page.goto(path + "?q=test");
			await page.evaluate(() =>
				document.dispatchEvent(new Event("swup:page:view")),
			);
			for (const [key, value] of [
				["site_pv", "727"],
				["site_uv", "128"],
				["page_pv", "0"],
			]) {
				const counters = page.locator(
					'[data-counter="busuanzi_value_' + key + '"]',
				);
				const n = await counters.count();
				expect(n).toBeGreaterThanOrEqual(key === "page_pv" ? 1 : 2);
				await expect(counters).toHaveText(Array(n).fill(value));
			}
			expect(hits).toEqual([path]);
		},
	);
}

for (const base of ["", "/en"]) {
	test(
		(base || "zh") + " shelf preserves input made before the module arrives",
		async ({ page }) => {
			await page.setViewportSize({ width: 375, height: 812 });
			let release!: () => void;
			const barrier = new Promise<void>((resolve) => {
				release = resolve;
			});
			await page.route("**/books-filter.*.js", async (route) => {
				await barrier;
				await route.continue();
			});
			await page.goto(base + "/books/", { waitUntil: "domcontentloaded" });
			try {
				await expect(page.locator("#books-matches")).toBeEmpty();
				await page.locator("#books-search").fill("not-a-book-123");
			} finally {
				release();
			}
			await expect(page.locator("#books-empty")).toBeVisible();
			await expect(page.locator("#books-search")).toHaveValue("not-a-book-123");
			await expect(page).toHaveURL(/q=not-a-book-123/);
		},
	);

	test(
		(base || "zh") +
			" prompt and reading link work without the animation bundle",
		async ({ page }) => {
			await page.emulateMedia({ reducedMotion: "no-preference" });
			await page.addInitScript(() =>
				Object.defineProperty(navigator, "connection", {
					value: { saveData: true },
				}),
			);
			await page.route("**/Intro.astro*.js", (route) => route.abort());
			await page.goto(base + "/room/#intro");
			await expect(page.locator("#srTermBody")).toContainText("cat quine.py");
			await expect(page.locator("#srTerm")).toHaveCSS("opacity", "1");
			await page.locator(".intro-enter").click();
			await expect(page.locator("#featured-posts")).toBeVisible();
			expect(new URL(page.url()).pathname).toBe(base + "/");
		},
	);
}

for (const base of ["", "/en"]) {
	test(
		(base || "zh") +
			" all copy icons are centered and both comment themes use the configured CDN",
		async ({ page }) => {
			await page.goto(base + "/posts/2026-11-20-prompt-evolution-recap/");
			const discussion = page.locator(".shirone-giscus-wrapper");
			for (const variant of ["light", "dark"]) {
				const href = await discussion.getAttribute(
					"data-giscus-theme-" + variant,
				);
				const theme = new URL(href!);
				expect(theme.origin).toBe("https://cdn.jsdelivr.net");
				expect(
					theme.pathname.endsWith("/public/giscus-theme-" + variant + ".css"),
				).toBe(true);
			}
			const buttons = page.locator(".expressive-code figure.frame .copy-btn");
			expect(await buttons.count()).toBeGreaterThan(0);
			for (const width of [360, 375, 768, 1280]) {
				await page.setViewportSize({ width, height: 850 });
				await expect
					.poll(() =>
						buttons.evaluateAll((controls) =>
							controls.every((button) => {
								const icon = button
									.querySelector("svg.copy-icon")!
									.getBoundingClientRect();
								const rect = button.getBoundingClientRect();
								return (
									icon.width > 0 &&
									icon.height > 0 &&
									Math.abs(icon.x + icon.width / 2 - rect.x - rect.width / 2) <
										2 &&
									Math.abs(
										icon.y + icon.height / 2 - rect.y - rect.height / 2,
									) < 2
								);
							}),
						),
					)
					.toBe(true);
			}
		},
	);
}
