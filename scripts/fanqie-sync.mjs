#!/usr/bin/env node
/**
 * 番茄小说书架 → 博客书单同步。
 *
 * 读取番茄小说下载器的本地状态 rust_state.json（official_bookshelf），
 * 整体重写 src/data/books.fanqie.json；books.ts 会把它并入 booksData。
 * 书架增删书、阅读进度变化都会随之同步（该 JSON 完全由本脚本生成，勿手改）。
 *
 * 用法：node scripts/fanqie-sync.mjs [--dry-run] [--watch]
 *   --watch  监听状态文件变化（轮询），变化后自动重写
 * 状态文件路径：环境变量 FANQIE_STATE，默认依次尝试 Windows / WSL 路径。
 * 只读取书架字段，不会读取或写出任何 cookie / 账号信息。
 */
import { readFile, writeFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "src", "data", "books.fanqie.json");
const DRY = process.argv.includes("--dry-run");
const WATCH = process.argv.includes("--watch");
const CANDIDATES = [
	process.env.FANQIE_STATE,
	"C:/Users/26404/AppData/Roaming/com.pofl.fanqienoveldownloader/rust_state.json",
	"/mnt/c/Users/26404/AppData/Roaming/com.pofl.fanqienoveldownloader/rust_state.json",
].filter(Boolean);

async function findState() {
	for (const p of CANDIDATES) {
		try {
			await stat(p);
			return p;
		} catch {}
	}
	throw new Error(`找不到番茄状态文件，已尝试：${CANDIDATES.join(", ")}`);
}

function convert(item) {
	const p = Number(item.official_read_progress ?? 0);
	const status = p >= 0.99 ? "completed" : p > 0 ? "reading" : "planned";
	const book = {
		slug: `fanqie-${item.book_id}`,
		title: item.title,
		author: item.author || undefined,
		cover: item.cover_url || undefined,
		link: `https://fanqienovel.com/page/${item.book_id}`,
		status,
		rating: 0,
		genres: [item.group_name || "番茄书架"],
	};
	if (status === "reading") book.progress = Math.round(p * 100);
	return book;
}

async function syncOnce() {
	const file = await findState();
	const state = JSON.parse(await readFile(file, "utf8"));
	const items = state?.official_bookshelf?.items ?? [];
	const books = items
		.filter((i) => i.book_id && i.title)
		.sort((a, b) => (b.add_shelf_time ?? 0) - (a.add_shelf_time ?? 0))
		.map(convert);
	const text = `${JSON.stringify(books, null, "\t")}\n`;
	let prev = "";
	try {
		prev = await readFile(OUT, "utf8");
	} catch {}
	if (prev === text) return console.log(`[fanqie-sync] 无变化（${books.length} 本）`);
	if (DRY) return console.log(`[fanqie-sync] dry-run：将写入 ${books.length} 本`);
	await writeFile(OUT, text);
	console.log(`[fanqie-sync] 已同步 ${books.length} 本 → ${path.relative(ROOT, OUT)}`);
}

try {
	await syncOnce();
} catch (e) {
	// CI / 云端构建没有番茄状态文件：沿用已提交的 JSON，不让构建失败
	if (WATCH) throw e;
	console.warn(`[fanqie-sync] 跳过：${e.message}`);
}
if (WATCH) {
	const file = await findState();
	let last = (await stat(file)).mtimeMs;
	console.log(`[fanqie-sync] 监听 ${file}`);
	setInterval(async () => {
		try {
			const m = (await stat(file)).mtimeMs;
			if (m !== last) {
				last = m;
				await syncOnce();
			}
		} catch (e) {
			console.error("[fanqie-sync]", e.message);
		}
	}, 30000);
}
