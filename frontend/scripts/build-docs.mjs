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
  ["Quick starts", [
    ["README.md", "Start in the browser", "#start-in-the-browser"],
    ["README.md", "Start with Docker", "#start-with-docker"],
    ["README.md", "Start without Docker", "#start-without-docker"],
    ["docs/API.md", "Call the HTTP API", "#quick-start"],
  ]],
  ["Learn", [["docs/LEARN.md", "How SharpStats works"]]],
  ["Guides", [
    ["docs/SHARE_A_PICK.md"],
    ["docs/CREATOR_MARKETPLACE.md"],
    ["docs/MANAGE_PROFILE.md"],
    ["docs/DEVELOPMENT.md"],
    ["docs/DEPLOYMENT.md"],
    ["docs/PAYMENTS_AND_COMPLIANCE.md"],
    ["docs/SIGNAL_AGENTS.md"],
  ]],
  ["Reference", [["docs/API.md"], ["docs/CONFIGURATION.md"]]],
];
const listed = new Set(menu.flatMap(([, links]) => links.map(([file]) => file)));
const records = sources.values().filter((file) => !listed.has(file)).map((file) => [file]).toArray();

markdown.renderer.rules.link_open = (tokens, index, options, environment, renderer) => {
  const link = tokens[index].attrGet("href") ?? "";
  if (link && !/^(?:[a-z]+:|#|\/)/i.test(link)) {
    const [path, fragment] = link.split("#", 2);
    const source = posix.join(posix.dirname(environment.file), decodeURIComponent(path));
    const target = pages.get(source);
    let destination = target?.href;
    if (!destination) {
      const view = statSync(new URL(source, root), { throwIfNoEntry: false })?.isDirectory() ? "tree" : "blob";
      destination = `${repo}/${view}/main/${encodeURI(source)}`;
    }
    tokens[index].attrSet("href", fragment ? `${destination}#${fragment}` : destination);
  }
  return renderer.renderToken(tokens, index, options);
};

markdown.block.ruler.before("paragraph", "heading_alias", (state, startLine, _endLine, silent) => {
  const line = state.src.slice(state.bMarks[startLine], state.eMarks[startLine]);
  const alias = /^<a (?:id|name)="([\w-]+)"><\/a>$/.exec(line)?.[1];
  if (!alias) { return false; }
  if (!silent) {
    state.push("heading_alias", "span", 0).attrSet("id", alias);
    state.line = startLine + 1;
  }
  return true;
});
markdown.renderer.rules.heading_alias = (tokens, index) =>
  `<span id="${escape(tokens[index].attrGet("id"))}"></span>\n`;

function prepareHeadings(tokens) {
  const aliases = tokens.values().filter((token) => token.type === "heading_alias").map((token) => token.attrGet("id"));
  const anchors = new Set(aliases);
  const sections = [];
  for (const [index, token] of tokens.entries()) {
    if (token.type !== "heading_open") { continue; }
    const inline = tokens[index + 1];
    const base = inline.content.toLowerCase().replaceAll(/[^\p{L}\p{N}_ -]/gu, "").replaceAll(" ", "-");
    let anchor = base;
    let suffix = 1;
    while (anchors.has(anchor)) {
      anchor = `${base}-${suffix}`;
      suffix += 1;
    }
    anchors.add(anchor);
    token.attrSet("id", anchor);
    if (token.tag === "h2") {
      const label = inline.children.map((child) => child.content).join("");
      sections.push({ anchor, label });
    }
  }
  return sections;
}

markdown.renderer.rules.heading_close = (tokens, index, options, environment, renderer) => {
  const closing = renderer.renderToken(tokens, index, options);
  if (tokens[index].tag === "h1" && environment.sectionLinks) {
    return `${closing}<details class="page-menu"><summary>On this page</summary>${environment.sectionLinks}</details>\n`;
  }
  if (!["h2", "h3"].includes(tokens[index].tag)) { return closing; }
  const heading = tokens[index - 2];
  const anchor = heading.attrGet("id");
  const label = tokens[index - 1].children.map((child) => child.content).join("");
  return ` <a class="permalink" href="#${escape(anchor)}" aria-label="Link to ${escape(label)}">#</a>${closing}`;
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
  function renderLinks(links) {
    return `<ul>${links.map(([file, title, fragment = ""]) => {
      const page = pages.get(file);
      const active = file === current && !fragment ? ' aria-current="page"' : "";
      return `<li><a href="${page.href}${fragment}"${active}>${escape(title ?? page.title)}</a></li>`;
    }).join("\n")}</ul>`;
  }
  const sections = menu.map(([label, links]) =>
    `<section><p class="navigation-heading">${label}</p>${renderLinks(links)}</section>`);
  const open = listed.has(current) ? "" : " open";
  sections.push(`<details class="project-records"${open}><summary>Project records</summary>${renderLinks(records)}</details>`);
  return sections.join("\n");
}

await mkdir(output, { recursive: true });
await Promise.all([
  copyFile(new URL("docs.css", import.meta.url), new URL("styles.css", output)),
  copyFile(new URL("docs-scroll.js", import.meta.url), new URL("scroll.js", output)),
]);
for (const page of pages.values()) {
  const environment = { file: page.file, scrollRegions: {} };
  const tokens = markdown.parse(page.body, environment);
  const sections = prepareHeadings(tokens);
  if (sections.length > 2) {
    const links = sections.map(({ anchor, label }) => `<li><a href="#${escape(anchor)}">${escape(label)}</a></li>`);
    environment.sectionLinks = `<ul>${links.join("\n")}</ul>`;
  }
  const article = markdown.renderer.render(tokens, markdown.options, environment);
  const navigation = renderNavigation(page.file);
  const pageIndex = environment.sectionLinks
    ? `<nav class="page-index" aria-label="On this page"><p class="navigation-heading">On this page</p>${environment.sectionLinks}</nav>`
    : "";
  await writeFile(new URL(`${page.name}.html`, output), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(page.title)} | SharpStats Pro Docs</title>
  <link rel="canonical" href="${new URL(page.href, docsUrl)}">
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
    <nav class="site-navigation" aria-label="Documentation">${navigation}</nav>
    <details class="site-menu">
      <summary>Documentation menu</summary>
      <nav aria-label="Documentation">${navigation}</nav>
    </details>
    <main id="content" tabindex="-1"><article>${article}</article></main>
    ${pageIndex}
  </div>
</body>
</html>\n`);
}
process.stdout.write(`Built ${pages.size} documentation pages in frontend/dist/docs.\n`);
