// Run after publishing the bilingual build and enabling reader-encoding.nginx.
// Use raw HTTPS responses so automatic browser decoding cannot hide a bad header.
import assert from "node:assert/strict";
import { get } from "node:https";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

function read(path, accept) {
	return new Promise((resolve, reject) => {
		const req = get(new URL(path, "https://murdok.me"), {
			headers: { "Accept-Encoding": accept },
			timeout: 30000,
		}, res => {
			const chunks = [];
			res.on("data", chunk => chunks.push(chunk));
			res.on("error", reject);
			res.on("end", () => resolve({
				code: res.statusCode,
				headers: res.headers,
				body: Buffer.concat(chunks),
			}));
		});
		req.on("timeout", () => req.destroy(new Error(`Timeout at ${path}`)));
		req.on("error", reject);
	});
}

for (const path of ["/", "/en/", "/room/", "/en/room/"]) {
	const original = await read(path, "identity");
	assert.equal(original.code, 200);
	assert.equal(original.headers["content-encoding"], undefined);
	for (const [accept, encoding, decode] of [
		["gzip, deflate, br, zstd", "br", brotliDecompressSync],
		["gzip, br;q=0", "gzip", gunzipSync],
	]) {
		const { code, headers, body } = await read(path, accept);
		assert.equal(code, 200);
		assert.match(headers["content-type"], /^text\/html\b/i);
		assert.match(headers.vary, /\baccept-encoding\b/i);
		assert.equal(headers["content-encoding"], encoding);
		assert.ok(decode(body).equals(original.body), `Divergent ${encoding} body at ${path}`);
		console.log(path, encoding, body.length);
	}
}
