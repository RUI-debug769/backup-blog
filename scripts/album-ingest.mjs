import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("../", import.meta.url));
const inbox = resolve(process.argv[2] ?? "F:/Blog Album Inbox");
const output = resolve(process.argv[3] ?? join(root, "public/images/albums"));
const formats = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif", ".tiff", ".tif"]);
const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());
const slug = (name) => createHash("sha256").update(name).digest("hex").slice(0, 16);

let imported = 0;
for (const category of await readdir(inbox, { withFileTypes: true })) {
	if (!category.isDirectory()) continue;
	const input = join(inbox, category.name);
	const files = (await readdir(input, { withFileTypes: true }))
		.filter((file) => file.isFile() && formats.has(extname(file.name).toLowerCase()))
		.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
	if (!files.length) continue;
	const id = "inbox-" + slug(category.name);
	const dest = join(output, id);
	await mkdir(dest, { recursive: true });
	const metadata = join(dest, "info.json");
	let album;
	try {
		album = JSON.parse(await readFile(metadata, "utf8"));
		if (album.importCategory !== category.name) throw new Error("Album imports cannot overwrite manually managed albums");
	} catch (error) {
		if (error.code !== "ENOENT") throw error;
		album = { mode: "external", importCategory: category.name, title: category.name,
			tags: [category.name], date: day, layout: "masonry", columns: 3, photos: [] };
	}

	for (const file of files) {
		const bytes = await readFile(join(input, file.name));
		const key = createHash("sha256").update(bytes).digest("hex").slice(0, 24);
		const src = "/images/albums/" + id + "/" + key + ".webp";
		if (album.photos.some((photo) => photo.src === src)) continue;
		const { data, info } = await sharp(bytes, { limitInputPixels: 80_000_000 })
			.autoOrient().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
			.webp({ quality: 83 }).toBuffer({ resolveWithObject: true });
		await writeFile(join(dest, key + ".webp"), data);
		album.photos.push({ src, title: basename(file.name, extname(file.name)),
			width: info.width, height: info.height, date: day, tags: [category.name] });
		imported++;
	}
	album.cover ??= album.photos[0].src;
	const temp = join(dirname(metadata), ".info-" + process.pid + ".tmp");
	try {
		await writeFile(temp, JSON.stringify(album, null, 2) + "\n");
		await rename(temp, metadata);
	} finally {
		await rm(temp, { force: true });
	}
}
console.log("Added " + imported + " photos.");
