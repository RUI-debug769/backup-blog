import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Script } from "node:vm";
import { replaceFilters } from "../src/utils/filter-url.ts";

// Run the real pre-hydration programs. The server-only define:vars are inputs.
function inline(layout, marker) {
	const file = new URL("../src/layouts/" + layout + ".astro", import.meta.url);
	const block = readFileSync(file, "utf8")
		.split("</script>")
		.find((s) => s.includes(marker));
	assert.ok(block, marker);
	const start = block.lastIndexOf("<script");
	return new Script(block.slice(block.indexOf(">", start) + 1), {
		filename: file.pathname,
	});
}

const home = inline("Layout", "roomUrl, autoPlay:");
const room = inline("RoomLayout", "autoPlay: import.meta.env.PROD");
const restore = inline("Layout", "const renderedPath");
const flags = [false, true];
const origin = "https://example.org";

test("entry model: both editions, every playback gate, no redirect loop, query and history survive", () => {
	let checked = 0;
	for (const base of ["/", "/en/"])
		for (const autoPlay of flags)
			for (const hash of ["", "#intro", "#blog", "#else"])
				for (const referrer of ["", origin + "/books/", "https://example.net/"])
					for (const type of [
						undefined,
						"navigate",
						"reload",
						"back_forward",
						"prerender",
					])
						for (const system of flags)
							for (const storage of ["normal", "reduced", "denied"]) {
								const roomUrl = base + "room/";
								const query = "?q=%26&q=0";
								const url = new URL(base + query + hash, origin);
								const classes = new Set();
								const state = { index: 7 };
								let next;
								let cleaned;
								let onParsed;
								const env = {
									autoPlay,
									roomUrl,
									DEFAULT_THEME: "auto",
									LIGHT_MODE: "light",
									DARK_MODE: "dark",
									performance: {
										getEntriesByType: () => (type ? [{ type }] : []),
									},
									URL,
									location: {
										...url,
										origin,
										hash,
										pathname: base,
										search: query,
										replace: (value) => {
											next = value;
										},
									},
									history: {
										state,
										replaceState(value, _, path) {
											assert.equal(value, state);
											cleaned = path;
										},
									},
									document: {
										referrer,
										readyState: "loading",
										addEventListener(type, callback) { if (type === "DOMContentLoaded") onParsed = callback; },
										documentElement: {
											classList: {
												toggle(name, enabled) { if (enabled) classes.add(name); },
											contains: (name) => classes.has(name),
												add: (value) => classes.add(value),
											},
										},
									},
									window: { addEventListener() {} },
									AbortController,
									navigator: { connection: { saveData: true } },
									matchMedia: (name) => ({
										matches: name.includes("reduced-motion") && system,
									}),
									localStorage: {
										getItem(key) {
											if (storage === "denied") throw new Error("disabled");
											return key === "mc-motion" ? storage : null;
										},
									},
								};
								const direct =
									autoPlay &&
									!referrer.startsWith(origin) &&
									[undefined, "navigate"].includes(type);
								const play = hash === "#intro" || (hash === "" && direct);
								home.runInNewContext(env);
								assert.equal(cleaned, undefined, "parser must complete before fragment cleanup");
								onParsed?.();
								if (hash === "#blog") {
									const previous = cleaned;
									env.location.pathname = base + "wiki/";
									onParsed?.();
									assert.equal(cleaned, previous);
									env.location.pathname = base;
								}
								assert.equal(
									next,
									play ? roomUrl + query + "#intro" : undefined,
								);
								assert.equal(
									cleaned,
									hash === "#blog" ? base + query : undefined,
								);
								// The head can run again on a Swup visit without a new document.
								for (const readyState of ["interactive", "complete"]) {
									env.document.readyState = readyState;
									next = cleaned = undefined;
									home.runInNewContext(env);
									assert.equal(
										next,
										hash === "#intro" ? roomUrl + query + "#intro" : undefined,
									);
									assert.equal(
										cleaned,
										hash === "#blog" ? base + query : undefined,
									);
								}
								env.document.readyState = "loading";
								cleaned = undefined;
								env.location.pathname = roomUrl;
								room.runInNewContext(env);
								assert.equal(
									classes.has("intro-on"),
									play && !system && storage !== "reduced",
								);
								assert.equal(
									cleaned,
									hash === "#intro" ? roomUrl + query : undefined,
								);
								checked++;
							}
	assert.equal(checked, 1440);
});

test("ce97e32: exactly one owner handles early Back before, during and after Swup startup", () => {
	for (const prefix of ["", "/en"])
		for (const phase of ["loading", "created", "enabled"])
			for (const next of ["/books/", "/wiki/", "/thinking/a/"])
				for (const state of [
					null,
					{},
					{ source: "other" },
					{ source: "swup", index: 0 },
				]) {
					const window = new EventTarget();
					const document = new EventTarget();
					let reloads = 0;
					const location = {
						pathname: prefix + "/books/",
						reload: () => reloads++,
					};
					restore.runInNewContext({ window, document, location });
					if (phase === "created") window.swup = {};
					// Remove the instance after enabling to verify the early listener detached.
					if (phase === "enabled")
						document.dispatchEvent(new Event("swup:enable"));
					location.pathname = prefix + next;
					window.dispatchEvent(Object.assign(new Event("popstate"), { state }));
					assert.equal(
						reloads,
						Number(
							phase === "loading" &&
								next !== "/books/" &&
								state?.source === "swup",
						),
					);
				}
});

test("filter ownership: changes commute across disjoint keys, writes are idempotent and preserve Swup", (t) => {
	const state = { source: "swup", index: 17, meta: { key: "opaque" } };
	t.after(() => {
		delete globalThis.location;
		delete globalThis.history;
	});
	for (const prefix of ["", "/en"])
		for (const initial of [
			null,
			state,
			{ source: "custom", url: "opaque", index: 1 },
		])
			for (const q of ["", "abc", "A + B/中文", "#&%?🎵", "all"])
				for (const genre of ["", "史", "sci fi"]) {
					const run = (changes) => {
						globalThis.location = new URL(
							origin + prefix + "/books/?a=1&a=2#book%202",
						);
						let writes = 0;
						globalThis.history = {
							state: initial,
							replaceState(value, _, dest) {
								this.state = value;
								globalThis.location = dest;
								writes++;
							},
						};
						for (const change of changes) {
							replaceFilters(change);
							const before = writes;
							replaceFilters(change);
							assert.equal(writes, before);
						}
						const { pathname, search, hash, searchParams } = location;
						assert.equal(pathname, prefix + "/books/");
						assert.equal(hash, "#book%202");
						assert.deepEqual(searchParams.getAll("a"), ["1", "2"]);
						assert.equal(searchParams.get("q"), q || null);
						assert.equal(searchParams.get("genre"), genre || null);
						assert.deepEqual(
							history.state,
							initial === state && writes
								? { ...state, url: pathname + search + hash }
								: initial,
						);
						return [...searchParams].sort();
					};
					assert.deepEqual(run([{ q }, { genre }]), run([{ genre }, { q }]));
				}
});

test("opening automaton: no stale timer reopens a scene after Escape or bfcache restore", async () => {
	const source = readFileSync(
		new URL("../src/components/Intro.astro", import.meta.url),
		"utf8",
	);
	const player = new Script(source.split("<script is:inline>")[1].split("</script>")[0]);
	async function simulate(decode, interrupt, event) {
		let now = 0;
		let frame = 0;
		let focused = "";
		let cancelled;
		const queue = [];
		const phases = [];
		const root = new Set(["intro-on"]);
		const scene = new Set(["scene-term"]);
		const track = (classes) => ({
			add(...values) {
				for (const key of values) {
					classes.add(key);
					phases.push([key, now]);
				}
			},
			contains: (key) => classes.has(key),
			remove(...values) {
				for (const key of values) classes.delete(key);
			},
		});
		const schedule = (fn, ms) => queue.push({ at: now + ms, fn });
		const node = () => ({
			append() {},
			dataset: {},
			focus() {},
			querySelector: () => node(),
		});
		const artwork = {
			...node(),
			decode: () =>
				new Promise((resolve, reject) => {
					if (decode === "ok") resolve();
					if (decode === "failed") reject(new Error("unavailable"));
				}),
		};
		const room = {
			inert: false,
			querySelector: () => ({
				focus() {
					focused = "exit";
				},
			}),
		};
		const intro = {
			...node(),
			classList: track(scene),
			querySelector: () => artwork,
		};
		const document = Object.assign(new EventTarget(), {
			documentElement: { dataset: {}, classList: track(root) },
			getElementById: (id) =>
				id === "intro" ? intro : id === "swup-container" ? room : node(),
			createElement: node,
		});
		let paints = 0;
		document.addEventListener("intro:manga", () => paints++);
		const window = new EventTarget();
		player.runInNewContext({
			Event,
			window,
			document,
			performance: { now: () => now },
			prefersReducedMotion: () => false,
			requestAnimationFrame: (fn) => schedule(fn, 10),
			setTimeout: schedule,
		});
		// Cross-realm promises and event listeners must settle between scheduled callbacks.
		async function settle() {
			await new Promise((resolve) => setImmediate(resolve));
		}
		while (queue.length) {
			assert.ok(frame < 500, "unbounded timer loop");
			if (frame === interrupt && root.has("intro-on")) {
				if (event === "escape")
					document.dispatchEvent(
						Object.assign(new Event("keydown"), { key: "Escape" }),
					);
				else
					window.dispatchEvent(
						Object.assign(new Event("pageshow"), { persisted: true }),
					);
				assert.equal(root.has("intro-on"), false);
				assert.equal(room.inert, false);
				if (event === "escape") assert.equal(focused, "exit");
				cancelled = phases.length;
			}
			queue.sort((a, b) => a.at - b.at);
			const task = queue.shift();
			now = task.at;
			task.fn(now);
			await settle();
			frame++;
		}
		assert.equal(root.has("intro-on"), false);
		assert.equal(root.has("intro-releasing"), false);
		assert.equal(room.inert, false);
		if (cancelled !== undefined) assert.equal(phases.length, cancelled);
		assert.equal(paints, scene.has("scene-manga") ? 1 : 0);
		return { frame, phases, now };
	}

	for (const decode of ["ok", "failed", "pending"]) {
		const result = await simulate(decode);
		const stages = decode === "ok" ? ["scene-glitch", "scene-manga"] : [];
		assert.deepEqual(
			result.phases.map(([name]) => name),
			[...stages, "intro-releasing", "scene-release"],
		);
		const reveal =
			decode === "ok" ? 380 + 1550 : decode === "pending" ? 600 : 0;
		assert.equal(result.phases.at(-1)[1], 10 + 2865 + reveal);
		if (decode === "ok") assert.equal(result.now, 10 + 5215);
		for (const event of ["escape", "restore"]) {
			for (let i = 0; i < result.frame; i++) await simulate(decode, i, event);
		}
	}
});

test("1a5b2b9/c20b4ff: banner visibility, reserved space and movement agree on every input class", async () => {
	const { resolveBannerState } = await import("../src/utils/banner-state.ts");
	for (const page of ["home", "post", "archive", undefined])
		for (const mode of ["none", "banner"])
			for (const viewport of ["desktop", "mobile"])
				for (const imageCount of [0, 1, 2, 15])
					for (const carouselEnabled of flags)
						for (const reducedMotion of flags) {
							const state = resolveBannerState({
								page,
								mode,
								viewport,
								imageCount,
								carouselEnabled,
								reducedMotion,
							});
							const hidden =
								mode === "none" ||
								imageCount === 0 ||
								(viewport === "mobile" && page !== "home");
							assert.equal(state.visible, !hidden);
							assert.equal(state.assetGroup, hidden ? null : viewport);
							assert.equal(state.transparentTopAppBar, !hidden);
							assert.equal(
								state.copyMode,
								hidden ? null : page === "home" ? "home" : "context",
							);
							assert.equal(state.contentLayout, hidden ? "compact" : "banner");
							assert.equal(
								state.rotate,
								!hidden && imageCount >= 2 && carouselEnabled && !reducedMotion,
							);
						}
});

test("a62bfaa/c20b4ff: report dispatch is gated on push, provider fixtures stay out of production", async () => {
	const { parse } = await import("yaml");
	const workflow = (name) =>
		parse(
			readFileSync(
				new URL("../.github/workflows/" + name + ".yml", import.meta.url),
				"utf8",
			),
		);
	const reports = Object.values(workflow("generate-reports").jobs).flatMap(
		(job) => job.steps,
	);
	const dispatch = reports.filter((step) =>
		step.run?.includes("gh workflow run deploy.yml"),
	);
	assert.equal(dispatch.length, 1);
	assert.equal(dispatch[0].if, "steps.commit.outputs.pushed == 'true'");
	assert.equal(workflow("deploy").on.workflow_dispatch, null);
	const ci = workflow("ci").jobs.comments;
	assert.deepEqual(
		new Set(ci.strategy.matrix.provider),
		new Set(["giscus", "disabled", "waline", "twikoo"]),
	);
	for (const provider of ci.strategy.matrix.provider) {
		if (provider === "giscus") continue;
		const fixture = new URL(
			"./fixtures/content/" + provider + "/config/comment.yaml",
			import.meta.url,
		);
		const config = parse(readFileSync(fixture, "utf8"));
		if (provider === "disabled") assert.equal(config.enable, false);
		else assert.equal(config.provider, provider);
	}
	for (const name of ["guide.md", "markdown-extended.md", "mdx-showcase.mdx"]) {
		assert.ok(
			readFileSync(new URL("./fixtures/browser-posts/" + name, import.meta.url))
				.length,
		);
	}
	assert.doesNotMatch(
		JSON.stringify(workflow("deploy").jobs),
		/fixtures\/browser-posts/,
	);
});

test("deployment accepts only successful current main pushes or explicit dispatch", async () => {
	const { parse } = await import("yaml");
	const workflow = (name) =>
		parse(
			readFileSync(
				new URL("../.github/workflows/" + name + ".yml", import.meta.url),
				"utf8",
			),
		);
	const deploy = workflow("deploy");
	assert.deepEqual(deploy.on, {
		workflow_run: {
			workflows: [workflow("ci").name],
			types: ["completed"],
			branches: ["main"],
		},
		workflow_dispatch: null,
	});
	// The guard uses only equality and boolean operators shared with JavaScript.
	const guard = new Script(deploy.jobs["build-and-deploy"].if);
	for (const event of ["push", "pull_request", "workflow_dispatch"])
		for (const conclusion of ["success", "failure", "cancelled", "skipped"])
			for (const repository of ["owner/blog", "fork/blog"])
				for (const sha of ["current", "stale"]) {
					const github = {
						event_name: "workflow_run",
						sha: "current",
						repository: "owner/blog",
						event: {
							workflow_run: {
								event,
								conclusion,
								head_sha: sha,
								head_repository: { full_name: repository },
							},
						},
					};
					assert.equal(
						guard.runInNewContext({ github }),
						event === "push" &&
							conclusion === "success" &&
							repository === github.repository &&
							sha === github.sha,
					);
				}
	assert.equal(
		guard.runInNewContext({
			github: { event_name: "workflow_dispatch", event: {} },
		}),
		true,
	);
});
