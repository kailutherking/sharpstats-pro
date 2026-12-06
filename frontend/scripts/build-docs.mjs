import { statSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { posix } from "node:path";
import MarkdownIt from "markdown-it";

const root = new URL("../../", import.meta.url);
const output = new URL("../dist/docs/", import.meta.url);
const repo = "https://github.com/kailutherking/sharpstats-pro";
const consoleUrl = "https://sharpstats-pro.vercel.app/overview";
const docsUrl = "https://sharpstats-pro.vercel.app/docs";
const markdown = new MarkdownIt();
const escape = markdown.utils.escapeHtml;

const sources = ["README.md", "CHANGELOG.md", "RELEASE_NOTES.md"];
for (const file of await readdir(new URL("docs/", root))) {
  if (file.endsWith(".md")) { sources.push(`docs/${file}`); }
}
const pages = new Map();
for (const file of sources) {
  let body = await readFile(new URL(file, root), "utf8");
  const title = /^# (.+)$/m.exec(body)?.[1] ?? file;
  const name = file === "README.md" ? "index" : posix.basename(file, ".md").toLowerCase().replaceAll("_", "-");
  const href = name === "index" ? "/docs" : `/docs/${name}`;
  if (file === "README.md") { body = body.replace(`**[Read the documentation](${docsUrl})**\n\n`, ""); }
  pages.set(file, { file, name, href, title, body });
}

const menu = [
  ["Start here", ["README.md", "docs/LEARN.md"]],
  ["Guides", ["docs/DEVELOPMENT.md", "docs/DEPLOYMENT.md"]],
  ["Reference", ["docs/API.md", "docs/CONFIGURATION.md"]],
];
const listed = new Set(menu.flatMap(([, files]) => files));
menu.push(["Project records", sources.filter((file) => !listed.has(file))]);

markdown.renderer.rules.link_open = (tokens, index, options, environment, renderer) => {
  const link = tokens[index].attrGet("href") ?? "";
  if (link && !/^(?:[a-z]+:|#|\/)/i.test(link)) {
    const [path, fragment] = link.split("#");
    const source = posix.join(posix.dirname(environment.file), decodeURIComponent(path));
    const target = pages.get(source);
    const view = statSync(new URL(source, root), { throwIfNoEntry: false })?.isDirectory() ? "tree" : "blob";
    const destination = target?.href ?? `${repo}/${view}/main/${encodeURI(source)}`;
    tokens[index].attrSet("href", fragment ? `${destination}#${fragment}` : destination);
  }
  return renderer.renderToken(tokens, index, options);
};

markdown.renderer.rules.heading_open = (tokens, index, options, environment, renderer) => {
  const inline = tokens[index + 1].content;
  const base = inline.toLowerCase().replaceAll(/[^\p{L}\p{N}_ -]/gu, "").replaceAll(" ", "-");
  let anchor = base;
  let suffix = 1;
  while (environment.anchors.has(anchor)) {
    anchor = `${base}-${suffix}`;
    suffix += 1;
  }
  environment.anchors.add(anchor);
  tokens[index].attrSet("id", anchor);
  return renderer.renderToken(tokens, index, options);
};

function scrollRegion(environment, kind) {
  const number = (environment.scrollRegions[kind] ?? 0) + 1;
  environment.scrollRegions[kind] = number;
  const label = `${kind} ${number}`;
  return `data-docs-scroll="${label}" tabindex="0" role="region" aria-label="${label}"`;
}

for (const rule of ["fence", "code_block"]) {
  const original = markdown.renderer.rules[rule];
  markdown.renderer.rules[rule] = (tokens, index, options, environment, renderer) => original(tokens, index, options, environment, renderer)
    .replace("<pre>", `<pre ${scrollRegion(environment, "Code example")}>`);
}

markdown.renderer.rules.table_open = (tokens, index, options, environment, renderer) =>
  `<div class="table-scroll" ${scrollRegion(environment, "Table")}>${renderer.renderToken(tokens, index, options)}`;
markdown.renderer.rules.table_close = (tokens, index, options, _environment, renderer) =>
  `${renderer.renderToken(tokens, index, options)}</div>\n`;

function renderNavigation(current) {
  return menu.map(([label, files]) => {
    const items = files.map((file) => {
      const page = pages.get(file);
      const active = file === current ? ' aria-current="page"' : "";
      return `<li><a href="${page.href}"${active}>${escape(page.title)}</a></li>`;
    }).join("\n");
    return `<section><h2>${label}</h2><ul>${items}</ul></section>`;
  }).join("\n");
}

await mkdir(output, { recursive: true });
await Promise.all([
  copyFile(new URL("docs.css", import.meta.url), new URL("styles.css", output)),
  copyFile(new URL("docs-scroll.js", import.meta.url), new URL("scroll.js", output)),
]);
for (const page of pages.values()) {
  const article = markdown.render(page.body, { file: page.file, anchors: new Set(), scrollRegions: {} });
  await writeFile(new URL(`${page.name}.html`, output), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(page.title)} | SharpStats Pro Docs</title>
  <link rel="stylesheet" href="/docs/styles.css">
  <script src="/docs/scroll.js" defer></script>
</head>
<body>
  <a class="skip" href="#content">Skip to content</a>
  <header><div>
    <a class="brand" href="/docs">SharpStats Pro Docs</a>
    <a href="${consoleUrl}">Dashboard</a>
  </div></header>
  <div class="layout">
    <nav aria-label="Documentation">${renderNavigation(page.file)}</nav>
    <main id="content"><article>${article}</article></main>
  </div>
</body>
</html>\n`);
}
process.stdout.write(`Built ${pages.size} documentation pages in frontend/dist/docs.\n`);
