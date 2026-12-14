#!/usr/bin/env node
/**
 * 从坚果云 WebDAV 拉取 Kazumi 追番历史快照，转成 Shirone anime snapshot。
 *
 * 用法：
 *   KAZUMI_WEBDAV_USER=xxx@qq.com KAZUMI_WEBDAV_PASS=应用密码 node scripts/kazumi-sync.mjs
 *
 * 环境变量：
 *   KAZUMI_WEBDAV_URL   默认 https://dav.jianguoyun.com/dav/kazumiSync/history/snapshot.json
 *   KAZUMI_WEBDAV_USER  坚果云账号
 *   KAZUMI_WEBDAV_PASS  坚果云应用密码（非登录密码）
 *
 * 输出：src/data/anime-snapshots/kazumi.json（Envelope schemaVersion:1）
 * 凭据不落盘、不入库；本脚本只读 WebDAV。
 */
import { writeFileSync, mkdirSync, existsSync, renameSync, rmSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "src/data/anime-snapshots/kazumi.json");

const URL_ =
	process.env.KAZUMI_WEBDAV_URL ??
	"https://dav.jianguoyun.com/dav/kazumiSync/history/snapshot.json";
const USER = process.env.KAZUMI_WEBDAV_USER;
const PASS = process.env.KAZUMI_WEBDAV_PASS;

/** 不进入公开追番页的条目（bgm.tv subject id）。由用户逐项决定。 */
const EXCLUDE_IDS = new Set([
	215140, // 灵魂注入（成人向，用户决定不展示）
]);

async function readHistory() {
	const localSnapshot = process.argv[2];
	if (localSnapshot) return JSON.parse(readFileSync(localSnapshot, "utf8"));
	if (!USER || !PASS) throw new Error("需要 Kazumi 导出的 snapshot.json，或配置 WebDAV 账号与应用密码");
	const endpoint = new URL(URL_);
	if (endpoint.protocol !== "https:") throw new Error("WebDAV requires HTTPS");
	const authorization = "Basic " + Buffer.from(`${USER}:${PASS}`).toString("base64");
	const response = await fetch(endpoint, {
		headers: { Authorization: authorization },
		redirect: "error",
		signal: AbortSignal.timeout(20_000),
	});
	if (!response.ok) throw new Error(`WebDAV HTTP ${response.status}`);
	return response.json();
}

async function main() {
	const data = await readHistory();
	// Kazumi history snapshot 真实结构（实测）：
	// { schemaVersion, generatedAt, histories: [ { bangumiItem, lastWatchEpisode, progresses, ... } ], ... }
	const hist = Array.isArray(data?.histories) ? data.histories : null;
	if (!hist) {
		console.error("✗ snapshot.json 结构不符合预期（没有 histories 数组）");
		process.exit(1);
	}

	function publicCover(remoteUrl, subjectId) {
		const cached = `assets/anime/covers/${subjectId}.jpg`;
		if (subjectId && existsSync(resolve(ROOT, "public", cached))) return "/" + cached;
		try {
			const image = new URL(remoteUrl);
			if (image.protocol === "https:" && !image.username && !image.password
				&& ["lain.bgm.tv", "lain.bgm.tv.cn"].includes(image.hostname)) {
				return image.origin + image.pathname;
			}
		} catch {
			return undefined;
		}
	}

	const items = [];
	for (const entry of hist) {
		const bg = entry?.bangumiItem ?? entry?.bangumi ?? entry;
		const title = bg?.nameCn || bg?.name || bg?.title;
		if (!title) continue;

		const id = Number(bg?.id);
		const bgId = Number.isSafeInteger(id) && id > 0 ? id : 0;
		if (EXCLUDE_IDS.has(bgId)) {
			console.log(`  ⊘ 排除 ${title} (id=${bgId})`);
			continue;
		}

		// 进度：lastWatchEpisode（看到第几集）；总集数 Kazumi 不给，留 watched
		const watched = Number(entry?.lastWatchEpisode ?? 0) || 0;
		const total = Number(bg?.episodeCount ?? bg?.episodes ?? 0) || 0;
		const progress = watched > 0 ? { watched, ...(total > 0 ? { total } : {}) } : undefined;

		const remoteCover =
			bg?.images?.large ?? bg?.images?.common ?? bg?.images?.medium ??
			bg?.image ?? bg?.cover ?? undefined;
		const cover = publicCover(remoteCover, bgId);

		const link = bgId ? `https://bgm.tv/subject/${bgId}` : undefined;

		const item = {
			title,
			...(cover ? { cover } : {}),
			...(link ? { link } : {}),
			status: total > 0 && watched >= total ? "completed" : "watching",
			rating: 0, // Kazumi 历史无个人评分；0 = 未评分
			...(progress ? { progress } : {}),
			year: String(bg?.airDate?.slice?.(0, 4) ?? bg?.year ?? ""),
			genres: Array.isArray(bg?.tags) ? bg.tags.map((t) => t?.name ?? t).filter(Boolean) : [],
			_bgId: bgId, // 内部去重用，输出前删除
		};

		// 同 id 记录合并（Kazumi 可能对同番有多条历史），取最大 watched
		const existing = items.find((x) => x._bgId === bgId && bgId > 0);
		if (existing) {
			if ((item.progress?.watched ?? 0) > (existing.progress?.watched ?? 0)) {
				existing.progress = item.progress;
				existing.status = item.status;
			}
			console.log(`  ⇄ 合并重复 ${title} (id=${bgId})`);
			continue;
		}
		items.push(item);
	}
	for (const it of items) delete it._bgId;

	const envelope = {
		schemaVersion: 1,
		provider: "kazumi",
		fetchedAt: new Date().toISOString(),
		items,
	};

	if (!items.length) throw new Error("Empty snapshot; keeping the previous published list");
	mkdirSync(dirname(OUT), { recursive: true });
	const temporary = OUT + "." + process.pid + ".tmp";
	try {
		writeFileSync(temporary, JSON.stringify(envelope, null, "\t") + "\n", "utf-8");
		renameSync(temporary, OUT);
	} finally {
		rmSync(temporary, { force: true });
	}
	console.log(`✓ 写入 ${items.length} 条追番 → ${OUT}`);
	for (const it of items) console.log(`  - ${it.title} (${it.status}${it.progress ? `, ${it.progress.watched}集` : ""})`);
}

main().catch((e) => {
	console.error("✗", e?.message ?? e);
	process.exit(1);
});
