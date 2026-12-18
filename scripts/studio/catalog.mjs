/** Build-only inventory. Browser clients and the public site do not import this file. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG_DOMAINS } from "../content/config-domains.mjs";
import { introspectConfig } from "../content/config-introspect.mjs";
import {
	DATA_DOMAINS,
	DATA_FILES,
	dataField,
	categoryField,
	validateRecords,
} from "./data.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const read = (name) => JSON.parse(readFileSync(join(root, name), "utf8"));
const sensitiveName =
	/password|secret|token|credential|api.?key|private.?key|client.?secret|endpoint|scripturl|html|account|email|identity|sessdata|recaptcha|turnstile/i;
const publicText =
	/^(title|subtitle|description|name|bio|label|text|message|placeholder|copyright|content|siteSummary|timeZone)$/i;
function schemaProperty(schema, key) {
	return (
		schema?.properties?.[key] ??
		(schema?.anyOf ?? schema?.oneOf ?? [])
			.map((item) => schemaProperty(item, key))
			.find(Boolean)
	);
}
function schemaBranch(schema, type) {
	if (schema?.type === type) return schema;
	return (schema?.anyOf ?? schema?.oneOf ?? []).find(
		(item) => item.type === type,
	);
}
function allowedValues(schema) {
	if (schema?.enum) return schema.enum;
	const choices = schema?.anyOf ?? schema?.oneOf;
	if (!choices?.length) return null;
	const defined = choices.filter((v) => Object.keys(v).length);
	return defined.length && defined.every((v) => Array.isArray(v.enum))
		? defined.flatMap((v) => v.enum)
		: null;
}
const publicPaths = new Set([
	"comment.twikoo.envId",
	"comment.twikoo.lang",
	"comment.giscus.repo",
	"comment.giscus.repoId",
	"comment.giscus.category",
	"comment.giscus.categoryId",
	"comment.giscus.theme.light",
	"comment.giscus.theme.dark",
	"comment.giscus.lang",
	"comment.waline.lang",
	"music.meting.id",
	"umami.websiteId",
	"anime.providers.bangumi.userId",
	"anime.providers.bilibili.vmid",
]);
const publicPatterns = {
	"profile.avatar": "^(?:https://[^\\s]+|/?assets/[^\\s]+)$",
	"announcement.link.url": "^(?:https://[^\\s]+|/[^\\s]*)$",
	"license.url": "^https://[^\\s]+$",
	"comment.waline.serverURL": "^https://[^\\s]+$",
	"umami.shareUrl": "^https://[^\\s]+$",
	"fab.offset.bottom":
		"^(?:var\\(--m3e-space-[0-9]+\\)|[0-9]+(?:\\.[0-9]+)?(?:px|rem))$",
	"fab.offset.right":
		"^(?:var\\(--m3e-space-[0-9]+\\)|[0-9]+(?:\\.[0-9]+)?(?:px|rem))$",
	"anime.source.file": "^[a-zA-Z0-9_-]+\\.json$",
};
const codeThemes = [
	"github-dark",
	"github-light",
	"one-dark-pro",
	"vitesse-dark",
	"vitesse-light",
	"catppuccin-mocha",
	"catppuccin-latte",
	"nord",
];
const recordSettings = {
	"site.favicon": ["src"],
	"font.fontFamilies": ["id", "family", "role", "source", "variants"],
	"llms.corePages": ["title", "url"],
	"llms.customSections": ["title", "items"],
};
function fields(value, schema, path = [], domain = "") {
	if (value && typeof value === "object" && !Array.isArray(value)) {
		return Object.entries(value).flatMap(([key, child]) =>
			fields(child, schemaProperty(schema, key), [...path, key], domain),
		);
	}
	const type = Array.isArray(value)
		? "array"
		: value === null
			? "null"
			: typeof value;
	if (
		domain === "sidebar" &&
		path.join(".") === "components" &&
		Array.isArray(value)
	) {
		return [
			{
				path,
				type: "widgets",
				editable: true,
				default: value,
				description: "侧栏组件启停、顺序、区域与列位置",
			},
		];
	}
	const fullPath = [domain, ...path].join(".");
	if (fullPath === "profile.links" && Array.isArray(value))
		return [
			{
				path,
				type: "links",
				editable: true,
				default: value,
				description: "社交主页链接",
			},
		];
	if (fullPath === "fab.items" && Array.isArray(value))
		return [
			{
				path,
				type: "feature-items",
				editable: true,
				default: value,
				description: "快捷按钮启用状态",
			},
		];
	if (Object.hasOwn(recordSettings, fullPath) && Array.isArray(value)) {
		const shape = schemaBranch(schema, "array")?.items;
		if (shape?.properties)
			return [
				{
					path,
					type: "records",
					editable: true,
					default: value,
					recordSchema: { ...shape, required: recordSettings[fullPath] },
					description: schema.description,
				},
			];
	}
	const choices =
		{
			"site.themeColor.style": [
				"tonalSpot",
				"vibrant",
				"content",
				"expressive",
				"rainbow",
				"fruitSalad",
				"monochrome",
				"neutral",
				"fidelity",
			],
			"site.themeColor.spec": ["2021", "2025"],
			"expressiveCode.theme": codeThemes,
			"expressiveCode.lightTheme": codeThemes,
			"expressiveCode.darkTheme": codeThemes,
			"anime.source.provider": ["kazumi", "bangumi", "bilibili"],
			"site.texture.defaultPreset": [
				"none",
				"starlight",
				"cyber-dots",
				"topography",
				"geometric",
				"sakura",
			],
		}[fullPath] ?? allowedValues(schema);
	const explicitlyPublic =
		publicPaths.has(fullPath) || Object.hasOwn(publicPatterns, fullPath);
	const animePublic =
		domain === "anime" &&
		path[0] === "providers" &&
		!sensitiveName.test(path.at(-1));
	const sensitive =
		!explicitlyPublic &&
		(domain === "permalink" ||
			(domain === "site" && ["site", "base", "lang"].includes(path[0])) ||
			path.some((part) => sensitiveName.test(part) || /url$/i.test(part)) ||
			(domain === "anime" && path[0] === "providers" && !animePublic));
	const itemSchema = schemaBranch(schema, "array")?.items;
	const itemChoices = allowedValues(itemSchema);
	const stringList =
		type === "array" &&
		value.every((item) => typeof item === "string") &&
		(itemSchema?.type === "string" ||
			itemChoices?.every((item) => typeof item === "string"));
	// Arrays, integration credentials, route changes, and undeclared fields have dedicated future adapters.
	const editable =
		!!schema &&
		!sensitive &&
		(stringList ||
			type === "boolean" ||
			(type === "number" && Number.isFinite(value)) ||
			(type === "string" &&
				(choices?.includes(value) ||
					publicText.test(path.at(-1)) ||
					explicitlyPublic)));
	const field = {
		path,
		type: stringList ? "string-list" : type,
		editable,
		reason: editable
			? undefined
			: sensitive
				? "restricted"
				: "requires-adapter",
		description: schema?.description || undefined,
	};
	if (editable) {
		field.default = value;
		if (choices?.length) field.choices = choices;
		if (publicPatterns[fullPath]) field.pattern = publicPatterns[fullPath];
		if (stringList && itemChoices?.length) field.itemChoices = itemChoices;
		if (type === "number") {
			field.min =
				schema.minimum ??
				(path.at(-1) === "hue"
					? 0
					: fullPath === "site.texture.defaultOpacity"
						? 0.05
						: undefined);
			field.max =
				schema.maximum ??
				(path.at(-1) === "hue"
					? 360
					: fullPath === "site.texture.defaultOpacity"
						? 0.25
						: undefined);
			if (animePublic && path.includes("request")) {
				field.min = path.at(-1) === "minDelayMs" ? 100 : 1;
				field.max =
					path.at(-1) === "minDelayMs"
						? 10000
						: path.at(-1) === "pageSize"
							? 100
							: 2000;
			}
			field.integer =
				schema.type === "integer" || (animePublic && path.includes("request"));
		}
	}
	return [field];
}
export function createCatalog() {
	const inspected = introspectConfig(root);
	const modules = CONFIG_DOMAINS.map((domain) => {
		const value = inspected.values[domain.key]?.defaults;
		const schema = read(`.vscode/schemas/${domain.file}.schema.json`);
		return {
			id: domain.key,
			source: `src/config/${domain.key}Config.ts`,
			lifecycle: "build",
			status: value ? "configurable" : "requires-adapter",
			fields:
				domain.key === "navBar"
					? [
							{
								path: ["layout"],
								type: "navigation",
								editable: true,
								default: read("src/user/studio-navigation.json"),
								description: "组织导航入口",
							},
						]
					: value
						? fields(value, schema, [], domain.key)
						: [],
		};
	});
	for (const module of modules) {
		if (!DATA_DOMAINS.includes(module.id)) continue;
		const domain = CONFIG_DOMAINS.find((d) => d.key === module.id);
		const schema = read(`.vscode/schemas/${domain.file}.schema.json`);
		const field = dataField(root, module.id, schema);
		module.fields = module.fields.filter(
			(item) => item.path.join(".") !== field.path[0],
		);
		module.fields.unshift(field);
		const defaults = inspected.values[module.id]?.defaults;
		if (
			Array.isArray(defaults?.categories) &&
			defaults.categories.every((item) => typeof item === "object")
		) {
			module.fields = module.fields.filter(
				(item) => item.path.join(".") !== "categories",
			);
			module.fields.push(
				categoryField(defaults.categories, schema.properties.categories),
			);
		}
	}
	modules.push({
		id: "books",
		source: "src/data/books.ts",
		lifecycle: "build",
		status: "configurable",
		fields: [dataField(root, "books", {})],
	});
	const registered = read("src/plugins/markdown/manifest.json");
	const files = [
		...readdirSync(join(root, "src/config"))
			.filter((name) => name.endsWith(".ts"))
			.map((name) => "src/config/" + name),
		...CONFIG_DOMAINS.map((d) => ".vscode/schemas/" + d.file + ".schema.json"),
		"scripts/content/config-domains.mjs",
		"src/plugins/markdown/manifest.json",
		"src/user/studio-runtime.json",
		"src/user/studio-navigation.json",
		...DATA_FILES,
	];
	const fingerprints = Object.fromEntries(
		files.sort().map((file) => {
			const data = Buffer.from(
				readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n"),
			);
			return [
				file,
				createHash("sha1")
					.update("blob " + data.length + "\0")
					.update(data)
					.digest("hex"),
			];
		}),
	);
	return {
		version: 1,
		modules,
		runtime: read("src/user/studio-runtime.json").modules,
		markdown: registered.syntaxes.map((s) => ({
			id: s.id,
			name: s.name,
			category: s.category,
			status: s.status,
		})),
		fingerprints,
		introspectionErrors: inspected.errors.map((e) => e.key),
	};
}
function validateWidgets(value, defaults) {
	if (!Array.isArray(value) || value.length !== defaults.length)
		throw Error("invalid sidebar widgets");
	const byType = new Map(defaults.map((v) => [v.type, v]));
	for (const widget of value) {
		if (
			!widget ||
			typeof widget !== "object" ||
			Array.isArray(widget) ||
			!byType.has(widget.type) ||
			typeof widget.enable !== "boolean" ||
			!["top", "sticky"].includes(widget.slot) ||
			!(
				widget.column === undefined ||
				["primary", "secondary"].includes(widget.column)
			)
		)
			throw Error("invalid sidebar widget");
		const base = byType.get(widget.type);
		byType.delete(widget.type);
		const extras = (obj) =>
			Object.fromEntries(
				Object.entries(obj)
					.filter(([key]) => !["enable", "slot", "column"].includes(key))
					.sort(([a], [b]) => a.localeCompare(b)),
			);
		if (JSON.stringify(extras(widget)) !== JSON.stringify(extras(base)))
			throw Error("unsupported sidebar widget option");
	}
}
export function validateOverrides(overrides, catalog) {
	if (!overrides || typeof overrides !== "object" || Array.isArray(overrides))
		throw Error("expected config object");
	const registry = new Map(
		catalog.modules.flatMap((m) =>
			m.fields
				.filter((f) => f.editable)
				.map((f) => [[m.id, ...f.path].join("."), f]),
		),
	);
	function visit(value, path) {
		const key = path.join(".");
		const field = registry.get(key);
		if (field) {
			if (field.type === "records") {
				validateRecords(value, field.recordSchema);
				return;
			}
			if (field.type === "links") {
				if (
					!Array.isArray(value) ||
					value.length > 30 ||
					value.some(
						(item) =>
							!item ||
							Object.keys(item).length !== 3 ||
							typeof item.name !== "string" ||
							!item.name.trim() ||
							item.name.length > 100 ||
							typeof item.icon !== "string" ||
							!/^[a-z0-9-]+:[a-z0-9-]+$/i.test(item.icon) ||
							typeof item.url !== "string" ||
							!/^https:\/\/[^\s]+$/i.test(item.url) ||
							item.url.length > 500,
					)
				)
					throw Error("invalid profile links");
				return;
			}
			if (field.type === "feature-items") {
				if (!Array.isArray(value) || value.length !== field.default.length)
					throw Error("invalid features");
				for (const [index, item] of value.entries()) {
					const base = field.default[index];
					if (
						!item ||
						typeof item.enable !== "boolean" ||
						JSON.stringify(
							Object.fromEntries(
								Object.entries(item)
									.filter(([key]) => key !== "enable")
									.sort(),
							),
						) !==
							JSON.stringify(
								Object.fromEntries(
									Object.entries(base)
										.filter(([key]) => key !== "enable")
										.sort(),
								),
							)
					)
						throw Error("invalid feature item");
				}
				return;
			}
			if (field.type === "navigation") {
				if (!Array.isArray(value) || value.length !== field.default.length)
					throw Error("invalid navigation");
				const presets = new Map(
					field.default.map((item) => [item.preset, item.label]),
				);
				for (const item of value) {
					if (
						!item ||
						typeof item !== "object" ||
						Object.keys(item).length !== 4 ||
						!presets.has(item.preset) ||
						item.label !== presets.get(item.preset) ||
						!["main", "knowledge", "life"].includes(item.group) ||
						typeof item.enable !== "boolean" ||
						(item.preset === "Home" && !item.enable)
					)
						throw Error("invalid navigation item");
					presets.delete(item.preset);
				}
				return;
			}
			if (field.type === "string-list") {
				if (
					!Array.isArray(value) ||
					value.length > 100 ||
					value.some(
						(item) =>
							typeof item !== "string" ||
							item.length > 500 ||
							(field.itemChoices && !field.itemChoices.includes(item)),
					)
				)
					throw Error("invalid list: " + key);
				return;
			}
			if (field.type === "widgets") {
				validateWidgets(value, field.default);
				return;
			}
			if (
				typeof value !== field.type ||
				(field.choices && !field.choices.includes(value)) ||
				(field.type === "number" &&
					(!Number.isFinite(value) ||
						(field.min !== undefined && value < field.min) ||
						(field.max !== undefined && value > field.max) ||
						(field.integer && !Number.isInteger(value)))) ||
				(field.type === "string" &&
					(value.length > 500 ||
						(field.pattern && !new RegExp(field.pattern).test(value))))
			)
				throw Error("invalid value: " + key);
			return;
		}
		if (
			!value ||
			typeof value !== "object" ||
			Array.isArray(value) ||
			(!Object.keys(value).length && path.length)
		)
			throw Error("unsupported setting: " + key);
		for (const [name, child] of Object.entries(value)) {
			if (
				["__proto__", "constructor", "prototype"].includes(name) ||
				name.includes(".")
			)
				throw Error("invalid path");
			visit(child, [...path, name]);
		}
	}
	visit(overrides, []);
}
if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	const catalog = createCatalog();
	validateOverrides(read("src/user/studio-config.json"), catalog);
	const result = JSON.stringify(catalog, null, 2) + "\n";
	const output = join(root, "scripts/studio/catalog.json");
	if (process.argv.includes("--check")) {
		if (readFileSync(output, "utf8") !== result)
			throw Error("Studio catalog needs regeneration");
	} else writeFileSync(output, result);
	console.log(
		`Studio catalog: ${catalog.modules.length} domains, ${catalog.modules.reduce((n, m) => n + m.fields.filter((f) => f.editable).length, 0)} editable fields`,
	);
}
