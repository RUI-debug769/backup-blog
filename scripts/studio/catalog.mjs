/** Build-only inventory. Browser clients and the public site do not import this file. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG_DOMAINS } from "../content/config-domains.mjs";
import { introspectConfig } from "../content/config-introspect.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const read = (name) => JSON.parse(readFileSync(join(root, name), "utf8"));
const forbidden =
  /password|secret|token|credential|api.?key|private.?key|client.?secret|(?:^|\.)site$|(?:^|\.)base$|url|endpoint|script|html|permalink|provider|account|email|identity/i;
const publicText =
  /^(title|subtitle|description|name|bio|label|text|message|placeholder|copyright)$/i;
function allowedValues(schema) {
  if (schema?.enum) return schema.enum;
  const choices = schema?.anyOf ?? schema?.oneOf;
  if (!choices?.length) return null;
  const defined = choices.filter((v) => Object.keys(v).length);
  return defined.length && defined.every((v) => Array.isArray(v.enum))
    ? defined.flatMap((v) => v.enum)
    : null;
}
function fields(value, schema, path = [], domain = "") {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.entries(value).flatMap(([key, child]) =>
      fields(child, schema?.properties?.[key], [...path, key], domain),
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
  const choices = allowedValues(schema);
  const sensitive = forbidden.test([domain, ...path].join("."));
  // Arrays, integration credentials, route changes, and undeclared fields have dedicated future adapters.
  const editable =
    !!schema &&
    !sensitive &&
    (type === "boolean" ||
      (type === "number" && Number.isFinite(value)) ||
      (type === "string" &&
        (choices?.includes(value) || publicText.test(path.at(-1)))));
  const field = {
    path,
    type,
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
    if (type === "number") {
      field.min = schema.minimum ?? (path.at(-1) === "hue" ? 0 : undefined);
      field.max = schema.maximum ?? (path.at(-1) === "hue" ? 360 : undefined);
      field.integer = schema.type === "integer";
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
      fields: value ? fields(value, schema, [], domain.key) : [],
    };
  });
  function inventory(directory) {
    return readdirSync(join(root, directory), {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        join(entry.parentPath, entry.name)
          .slice(root.length + 1)
          .replaceAll("\\", "/"),
      )
      .sort();
  }
  const registered = read("src/plugins/markdown/manifest.json");
  const content = readdirSync(join(root, "src/content"), {
    withFileTypes: true,
  })
    .filter((v) => v.isDirectory())
    .map((v) => v.name)
    .sort();
  const files = [
    ...readdirSync(join(root, "src/config"))
      .filter((name) => name.endsWith(".ts"))
      .map((name) => "src/config/" + name),
    ...CONFIG_DOMAINS.map((d) => ".vscode/schemas/" + d.file + ".schema.json"),
    "scripts/content/config-domains.mjs",
    "src/plugins/markdown/manifest.json",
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
    markdown: registered.syntaxes.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      status: s.status,
    })),
    content,
    dataSources: inventory("src/data"),
    routes: inventory("src/pages"),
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
        (field.type === "string" && value.length > 500)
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
