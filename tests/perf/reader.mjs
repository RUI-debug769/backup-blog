// node tests/perf/reader.mjs <built site> [runs=3] [response delay in ms=30]
// The opening, Skip, and the group of reading tasks each use a clean context. Third-party requests are blocked.
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";
const root = resolve(process.argv[2] ?? "dist");
const rounds = Number(process.argv[3] ?? 3);
const latency = Number(process.argv[4] ?? 30);
if (
	!Number.isInteger(rounds) ||
	rounds < 1 ||
	!Number.isFinite(latency) ||
	latency < 0
)
	throw Error("Expected a positive sample count and nonnegative server delay");
statSync(resolve(root, "room/index.html"));
const store = new Map();
const mime = {
	".js": "application/javascript",
	".css": "text/css",
	".html": "text/html;charset=utf-8",
	".wasm": "application/wasm",
	".json": "application/json",
	".webp": "image/webp",
	".avif": "image/avif",
	".woff2": "font/woff2",
	".svg": "image/svg+xml",
	".jpg": "image/jpeg",
	".png": "image/png",
};
const server = createServer((req, res) => {
	try {
		let f = resolve(
			root,
			"." + decodeURIComponent(new URL(req.url, "http://localhost").pathname),
		);
		if (!f.startsWith(root + sep) && f !== root) throw Error();
		if (statSync(f).isDirectory()) f += "/index.html";
		if (!store.has(f)) {
			const ext = extname(f),
				zip = [".html", ".css", ".js", ".json", ".svg"].includes(ext);
			const headers = {
				"Content-Type": mime[ext] || "application/octet-stream",
			};
			let body = readFileSync(f);
			if (zip) {
				headers["Content-Encoding"] = "gzip";
				body = gzipSync(body);
			}
			store.set(f, { body, headers });
		}
		const { body, headers } = store.get(f);
		setTimeout(() => {
			res.writeHead(200, headers);
			res.end(body);
		}, latency);
	} catch {
		res.writeHead(404);
		res.end();
	}
});

const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const ipv6 = process.env.PLAYWRIGHT_TEST_HOST === "::1";
await new Promise((resolve) =>
	server.listen(0, ipv6 ? "::1" : "127.0.0.1", resolve),
);
const base =
	(ipv6 ? "http://[::1]:" : "http://127.0.0.1:") + server.address().port;
const round = (n) => Math.round(n * 10) / 10;
async function fresh(reduce = false) {
	const page = await b.newPage({
		viewport: { width: 390, height: 844 },
		reducedMotion: reduce ? "reduce" : "no-preference",
	});
	await page.route("**/*", (route) =>
		new URL(route.request().url()).origin === base
			? route.continue()
			: route.abort(),
	);
	await page.addInitScript(() => {
		const start = performance.timeOrigin;
		if (location.pathname === "/" && !location.hash)
			sessionStorage.homeStart = String(start);
		const stats = (window.marks = {});
		let last = 0;
		const gaps = [];
		let lastRoom;
		const stamp = (key) => {
			stats[key] ??= Math.round(performance.now());
		};
		const tick = (t) => {
			if (document.documentElement?.classList.contains("intro-on")) {
				if (last) gaps.push(t - last);
				last = t;
				if (
					document.querySelector("#srTermBody")?.textContent.trim() &&
					+getComputedStyle(document.querySelector("#srTerm")).opacity > 0
				)
					stamp("terminal");
				if (document.querySelector(".scene-manga")) stamp("comic");
			} else if (last && !stats.end) {
				gaps.push(t - last);
				stamp("end");
				stats.homeFirst = Math.round(
					start - Number(sessionStorage.homeStart) + stats.terminal,
				);
				stats.stalls = gaps.filter((g) => g > 50).length;
				stats.max = Math.round(Math.max(...gaps));
				stats.p95 = Math.round(
					gaps.sort((a, b) => a - b)[Math.floor(gaps.length * 0.95)],
				);
			}
			const room = document.querySelector("quine-room");
			if (room?.dataset.render === "ready") stamp("live");
			if (room?.dataset.props === "ready" && room.dataset.character === "ready")
				stamp("details");
			if (stats.end) {
				if (lastRoom)
					stats.roomGap = Math.max(
						stats.roomGap || 0,
						Math.round(t - lastRoom),
					);
				lastRoom = t;
			}
			if (room?.dataset.firstFrame === "ready") stamp("depth");
			if (document.querySelector("#featured-posts a")) stamp("posts");
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
		document.addEventListener(
			"click",
			(e) => {
				if (e.target.closest(".intro-enter,[data-room-exit]"))
					sessionStorage.click = String(start + performance.now());
			},
			true,
		);
	});
	return page;
}
async function intro(skip) {
	const p = await fresh();
	try {
		await p.goto(base + "/", { waitUntil: "commit" });
		await p.waitForFunction(() => window.marks?.terminal);
		if (skip) {
			await p.locator(".intro-enter").click({ noWaitAfter: true });
			await p.waitForFunction(() => window.marks?.posts);
			return await p.evaluate(() => {
				const read = performance.timeOrigin + marks.posts;
				const skip = Math.round(read - Number(sessionStorage.click));
				const homeRead = Math.round(read - Number(sessionStorage.homeStart));
				if (!(skip > 0 && homeRead >= skip))
					throw Error("Missing reading marks");
				return { skip, homeRead };
			});
		} else {
			await p.waitForFunction(
				() => window.marks?.end && performance.now() - marks.end >= 4500,
				null,
				{ timeout: 30000 },
			);
			const result = await p.evaluate(() => ({
				...marks,
				mode: document.querySelector("quine-room")?.dataset.render,
			}));
			if (result.mode !== "ready" || !result.comic || !result.details)
				throw Error("Incomplete opening: " + JSON.stringify(result));
			return result;
		}
	} finally {
		await p.close();
	}
}
async function tasks() {
	const p = await fresh(true);
	try {
		await p.goto(base + "/books/", { waitUntil: "domcontentloaded" });
		await p.waitForFunction(
			() =>
				window.swup && document.querySelector("#books-matches")?.textContent,
		);
		const timings = await p.evaluate(async () => {
			const s = document.querySelector("#books-search");
			const stats = [];
			for (let i = 0; i < 4; i++)
				for (const q of ["我", "我的", "我的书", "我的", "我", "", "zzz", ""]) {
					s.value = q;
					const t = performance.now();
					s.dispatchEvent(new Event("input", { bubbles: true }));
					const cost = performance.now() - t;
					await new Promise((done) =>
						requestAnimationFrame(() => requestAnimationFrame(done)),
					);
					stats.push([cost, performance.now() - t]);
				}
			return stats;
		});
		function median(xs) {
			return round(xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]);
		}
		const results = {
			searchHandler: median(timings.map((t) => t[0])),
			searchFrames: median(timings.map((t) => t[1])),
		};
		for (const [path, a, target] of [
			["/wiki/", ".wiki-graph-link", "#wiki-graph"],
			[
				"/thinking/胡适-怎么学习/",
				'.thinking-article a[href*="dehaene-"]',
				".thinking-article h1",
			],
		]) {
			await p.goto(base + path, { waitUntil: "domcontentloaded" });
			await p.waitForFunction(() => !!window.swup);
			await p.evaluate(
				({ a, target }) => {
					document.querySelector(a).addEventListener(
						"click",
						() => {
							const t = performance.now();
							const tick = () => {
								const el = document.querySelector(target);
								if (
									el &&
									(target === "#wiki-graph"
										? el.width !== 300
										: el.textContent.includes("Dehaene"))
								)
									requestAnimationFrame(
										() => (window.ms = performance.now() - t),
									);
								else requestAnimationFrame(tick);
							};
							requestAnimationFrame(tick);
						},
						{ once: true },
					);
				},
				{ a, target },
			);
			await p.locator(a).first().click();
			await p.waitForFunction(() => window.ms > 0);
			results[target === "#wiki-graph" ? "graph" : "essay"] = Math.round(
				await p.evaluate(() => ms),
			);
		}
		return results;
	} finally {
		await p.close();
	}
}
try {
	for (let i = 0; i < rounds; i++) {
		const opening = await intro(false);
		const skip = await intro(true);
		const stats = await tasks();
		console.log(
			JSON.stringify({ round: i + 1, ...opening, ...skip, ...stats }),
		);
	}
} finally {
	await b.close();
	server.close();
}
