import ts from "typescript";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const text = { type: "string" };
const bool = { type: "boolean" };
const num = { type: "number" };
const array = (items) => ({ type: "array", items });
const object = (properties, required = []) => ({
	type: "object",
	properties,
	required,
	additionalProperties: false,
});
const select = (...values) => ({ type: "string", enum: values });
const range = (minimum, maximum) => ({ type: "number", minimum, maximum });
const texts = array(text);
const custom = {
	friends: object(
		{
			id: num,
			title: text,
			imgurl: text,
			desc: text,
			siteurl: text,
			tags: texts,
			group: select("sites", "blogs", "projects"),
			translations: object({ title: text, desc: text, tags: texts }, [
				"desc",
				"tags",
			]),
		},
		["id", "title", "imgurl", "desc", "siteurl", "tags"],
	),
	books: object(
		{
			slug: text,
			title: text,
			originalTitle: text,
			author: text,
			isbn: text,
			coverId: text,
			cover: text,
			link: text,
			douban: text,
			status: select("reading", "planned", "completed", "onHold"),
			rating: range(0, 10),
			description: text,
			year: text,
			yearPublished: text,
			genres: texts,
			progress: range(0, 100),
			featured: bool,
		},
		["title", "status", "rating", "genres"],
	),
	anime: object(
		{
			title: text,
			aliases: texts,
			cover: text,
			link: text,
			status: select("watching", "completed", "planned", "onHold", "dropped"),
			rating: range(0, 10),
			progress: object({ watched: num, total: num }, ["watched", "total"]),
			description: text,
			year: text,
			studio: text,
			genres: texts,
			period: object({ start: text, end: text }, ["start", "end"]),
		},
		["title", "status", "rating", "year", "genres"],
	),
	compass: object(
		{
			key: text,
			name: text,
			icon: text,
			blurb: text,
			entries: array(
				object(
					{ label: text, href: text, note: text, icon: text, image: text },
					["label", "href"],
				),
			),
		},
		["key", "name", "entries"],
	),
	music: object(
		{
			id: text,
			title: text,
			artist: text,
			source: text,
			cover: text,
			duration: num,
		},
		["id", "title", "source"],
	),
};
const requirements = {
	projects: ["key", "title", "summary", "category", "phase", "technologies"],
	skills: ["name", "category", "level"],
	devices: [
		"id",
		"name",
		"brand",
		"category",
		"status",
		"specs",
		"description",
	],
	games: ["id", "name", "developer", "category", "status", "description"],
	timeline: ["title", "date"],
};
export const DATA_DOMAINS = [
	"friends",
	"projects",
	"skills",
	"devices",
	"games",
	"timeline",
	"compass",
	"books",
	"anime",
	"music",
];
export const DATA_FILES = DATA_DOMAINS.map((id) => `src/data/${id}.ts`);

// Read only data literals, without executing arbitrary source code or generated shelves.
function literal(node) {
	if (ts.isStringLiteralLike(node)) return node.text;
	if (ts.isNumericLiteral(node)) return Number(node.text);
	if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
	if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
	if (node.kind === ts.SyntaxKind.NullKeyword) return null;
	if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
	if (ts.isObjectLiteralExpression(node))
		return Object.fromEntries(
			node.properties.map((property) => {
				if (
					!ts.isPropertyAssignment(property) ||
					!(
						ts.isIdentifier(property.name) ||
						ts.isStringLiteralLike(property.name)
					)
				)
					throw Error("Unsupported data property");
				return [property.name.text, literal(property.initializer)];
			}),
		);
	throw Error("Unsupported data value: " + ts.SyntaxKind[node.kind]);
}
function defaults(root, id) {
	const file = `src/data/${id}.ts`;
	const name = id === "music" ? "musicTracks" : `${id}Data`;
	const source = ts.createSourceFile(
		file,
		readFileSync(join(root, file), "utf8"),
		ts.ScriptTarget.Latest,
		true,
	);
	for (const statement of source.statements)
		if (ts.isVariableStatement(statement))
			for (const declaration of statement.declarationList.declarations)
				if (
					declaration.name.getText(source) === name &&
					declaration.initializer
				)
					return literal(declaration.initializer);
	throw Error("Missing data list: " + file);
}
function branch(schema, type) {
	if (schema?.type === type) return schema;
	return (schema?.anyOf ?? []).find((candidate) => candidate.type === type);
}
export function dataField(root, id, schema) {
	const path = id === "music" ? "tracks" : "items";
	const shape = custom[id] ?? {
		...branch(schema?.properties?.items, "array")?.items,
		required: requirements[id],
	};
	if (!shape.properties) throw Error("Missing data schema: " + id);
	return {
		path: [path],
		type: "records",
		editable: true,
		default: defaults(root, id),
		recordSchema: shape,
		description:
			id === "books"
				? "手动书单（自动同步的番茄书架保持独立）"
				: id === "anime"
					? "手动番剧条目（外部同步源保持独立）"
					: "内容条目",
	};
}
export function categoryField(value, schema) {
	return {
		path: ["categories"],
		type: "records",
		editable: true,
		default: value,
		recordSchema: {
			...branch(schema, "array").items,
			required: ["key", "label"],
		},
		description: "分类列表",
	};
}

export function validateRecord(value, schema, key = "") {
	const branches = (schema.anyOf ?? schema.oneOf ?? []).filter(
		(item) => Object.keys(item).length,
	);
	if (branches.length)
		return branches.some((item) => validateRecord(value, item, key));
	if (schema.enum && !schema.enum.includes(value)) return false;
	switch (schema.type) {
		case "string":
			return (
				typeof value === "string" &&
				value.length <= 3000 &&
				(!/(url|href|link|source|src|cover|image|website|repository|avatar|file)$/i.test(
					key,
				) ||
					!/^\s*(javascript|data|file|vbscript):/i.test(value))
			);
		case "boolean":
			return typeof value === "boolean";
		case "number":
		case "integer":
			return (
				typeof value === "number" &&
				Number.isFinite(value) &&
				(schema.type !== "integer" || Number.isInteger(value)) &&
				(schema.minimum === undefined || value >= schema.minimum) &&
				(schema.maximum === undefined || value <= schema.maximum)
			);
		case "array":
			return (
				Array.isArray(value) &&
				value.length <= 200 &&
				value.every((item) => validateRecord(item, schema.items ?? {}, key))
			);
		case "object":
			return (
				!!value &&
				typeof value === "object" &&
				!Array.isArray(value) &&
				(schema.required ?? []).every((name) => Object.hasOwn(value, name)) &&
				Object.entries(value).every(
					([name, child]) =>
						!["__proto__", "prototype", "constructor"].includes(name) &&
						Object.hasOwn(schema.properties ?? {}, name) &&
						validateRecord(child, schema.properties[name], name),
				)
			);
		default:
			return false;
	}
}
export function validateRecords(value, schema) {
	if (
		!Array.isArray(value) ||
		value.length > 200 ||
		value.some((item) => !validateRecord(item, schema))
	)
		throw Error("Invalid content record");
	const identity = ["id", "key", "slug"].find(
		(key) => value.length && value.every((item) => Object.hasOwn(item, key)),
	);
	if (
		identity &&
		new Set(value.map((item) => item[identity])).size !== value.length
	)
		throw Error("Duplicate content identity");
}
