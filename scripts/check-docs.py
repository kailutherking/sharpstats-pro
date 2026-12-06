"""Check GitHub Markdown links, public reference coverage, and setup examples."""

import json
import re
import subprocess
import sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit


DOCS = sorted([Path("README.md"), Path("CHANGELOG.md"), Path("RELEASE_NOTES.md"), *Path("docs").glob("*.md")])
URLS = Path("docs/urls.txt")
SITE = Path("frontend/dist/docs")
SITE_ORIGIN = "https://sharpstats-pro.vercel.app"
LEARN = Path("docs/LEARN.md")
GUIDES = [
    Path("README.md"),
    Path("docs/DEVELOPMENT.md"),
    Path("docs/DEPLOYMENT.md"),
    Path("docs/MANAGE_PROFILE.md"),
    Path("docs/SHARE_A_PICK.md"),
]
FENCE = re.compile(r"^```(\w*)\n(.*?)^```[ \t]*$", re.M | re.S)
METHODS = "get|post|put|patch|delete"
ENTRY = re.compile(r"^### `([^`]+)`$", re.M)
LINK = re.compile(r"\[([^\n\]]+)\]\(([^\s)]+)\)")
ALIAS = re.compile(r'^<a (?:name|id)="([\w-]+)"></a>$', re.M)


def slug(heading):
    return re.sub(r"[^\w -]", "", heading.lower()).replace(" ", "-")


def anchors(markdown):
    result = set(ALIAS.findall(markdown))
    for heading in re.findall(r"^#{1,6} (.+)$", markdown, re.M):
        base = slug(heading)
        candidate = base
        suffix = 1
        while candidate in result:
            candidate = f"{base}-{suffix}"
            suffix += 1
        result.add(candidate)
    return result


def site_path(page):
    return "/docs" if page == Path("README.md") else f"/docs/{page.stem.lower().replace('_', '-')}"


class SitePage(HTMLParser):
    def __init__(self, content):
        super().__init__(convert_charrefs=True)
        self.ids = Counter()
        self.canonical = []
        self.links = []
        self.feed(content)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids[attrs["id"]] += 1
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonical.append(attrs.get("href"))
        elif tag in {"a", "link", "script", "img"}:
            href = attrs.get("href") or attrs.get("src")
            if href:
                self.links.append(href)


def check_site(markdown_pages):
    problems = []
    pages = {}
    expected_files = set()
    for source, content in markdown_pages.items():
        url = site_path(source)
        path = SITE / ("index.html" if url == "/docs" else f"{Path(url).name}.html")
        expected_files.add(path)
        if not path.is_file():
            problems.append(f"Missing published page {url} ({path})")
            continue
        page = SitePage(path.read_text())
        pages[url] = page
        if page.canonical != [f"{SITE_ORIGIN}{url}"]:
            problems.append(f"{url}: expected a canonical URL of {SITE_ORIGIN}{url}")
        for anchor in sorted(anchors(content) - page.ids.keys()):
            problems.append(f"{url}: missing published anchor #{anchor}")
        for anchor, count in page.ids.items():
            if count > 1:
                problems.append(f"{url}: duplicate published anchor #{anchor}")
    for path in sorted(set(SITE.glob("*.html")) - expected_files):
        problems.append(f"Unexpected generated page: {path}")
    for url, page in pages.items():
        invalid = set()
        for link in page.links:
            target = urlsplit(urljoin(f"{SITE_ORIGIN}{url}", link))
            if target.netloc != urlsplit(SITE_ORIGIN).netloc:
                continue
            path = unquote(target.path)
            if path in pages:
                if target.fragment and unquote(target.fragment) not in pages[path].ids:
                    invalid.add(link)
            elif path == "/docs" or path.startswith("/docs/"):
                resource = SITE / path.removeprefix("/docs/")
                if not resource.is_file() or resource.suffix == ".html":
                    invalid.add(link)
        problems.extend(f"{url}: broken published link {link}" for link in sorted(invalid))
    return problems


def check_links(pages):
    problems = []
    for path, content in pages.items():
        for target in re.findall(r"\]\(([^\s)]+)\)", content):
            if re.match(r"^[a-z]+:|^//", target):
                continue
            filename, _, fragment = unquote(target).partition("#")
            resolved = (path.parent / filename).resolve() if filename else path.resolve()
            if not resolved.exists():
                problems.append(f"{path}: missing link target {target}")
            elif fragment and resolved.suffix == ".md":
                if fragment not in anchors(FENCE.sub("", resolved.read_text())):
                    problems.append(f"{path}: missing anchor {target}")
    return problems


def check_coverage(label, expected, documented):
    counts = Counter(documented)
    return [
        *(f"Missing {label} entry: {name}" for name in sorted(expected - counts.keys())),
        *(f"Unknown {label} entry: {name}" for name in sorted(counts.keys() - expected)),
        *(f"Duplicate {label} entry: {name}" for name, count in counts.items() if count > 1),
    ]


def check_cross_links(pages, references):
    problems = []
    for path, entries in references.items():
        parts = re.split(r"(?m)^#{1,3} ", pages[path])
        for part in parts:
            heading, _, body = part.partition("\n")
            name = heading.strip("`")
            if name in entries and not any(target.startswith("./LEARN.md#") for _, target in LINK.findall(body)):
                problems.append(f"{path}: {name} needs a link to Learn")

    destinations = {name: (path.resolve(), slug(name)) for path, entries in references.items() for name in entries}
    for path in [LEARN, *GUIDES]:
        content = pages[path]
        for link in LINK.finditer(content):
            target, _, fragment = unquote(link[2]).partition("#")
            resolution = ((path.parent / target).resolve(), fragment)
            for name in re.findall(r"`([^`\n]+)`", link[1]):
                if name in destinations and destinations[name] != resolution:
                    problems.append(f"{path}: {name} links to the wrong reference entry")
        for name in re.findall(r"`([^`\n]+)`", LINK.sub("", content)):
            if name in destinations:
                problems.append(f"{path}: link {name} to its reference entry")
    return problems


def configured_variables():
    names = set(re.findall(r"^([A-Z0-9_]+)=", Path(".env.example").read_text(), re.M))
    files = [
        *Path("backend/src").rglob("*.ts"), *Path("frontend/src").rglob("*.ts"), *Path("frontend/src").rglob("*.tsx"),
        Path("backend/prisma.config.ts"), Path(".github/workflows/deploy.yml"),
    ]
    for path in files:
        if "generated" in path.parts or ".test." in path.name:
            continue
        source = path.read_text()
        names.update(re.findall(r"\b(?:process\.env|import\.meta\.env|vars|secrets)\.([A-Z0-9_]+)\b", source))
        names.update(re.findall(r'\bseconds\("(ODDS_[A-Z0-9_]+)"', source))
        names.update(re.findall(r"\benv\.(CORS_VERCEL_[A-Z0-9_]+)\b", source))
    return names


def api_routes():
    app = Path("backend/src/app.ts")
    source = app.read_text()
    routes = {f"GET {path}" for path in re.findall(r'"(/[^"]+)"', re.search(r"app\.get\(\[([^\]]+)\]", source)[1])}
    routers = {}
    for names, filename in re.findall(r'import ([^\n]+) from "(\./routes/[^"]+)";', source):
        for name in re.findall(r"\w+", names):
            routers[name] = app.parent / f"{filename}.ts"
    for prefix, name in re.findall(r'app\.use\("(/api[^"]*)", (\w+)\);', source):
        if name not in routers:
            continue
        variable = name if name.endswith("Router") else "router"
        for method, path in re.findall(rf'^{variable}\.({METHODS})\("([^"]+)"', routers[name].read_text(), re.M):
            path = re.sub(r"\([^)]*\)$", "", path)
            routes.add(f"{method.upper()} {prefix}{path.rstrip('/')}")
    return routes


def check_examples(sources):
    problems = []
    for path, source in sources.items():
        for example in FENCE.finditer(source):
            language, code = example.groups()
            if language == "text":
                continue
            if language not in {"sh", "bash"}:
                problems.append(f"{path}: no check configured for a {language!r} example")
                continue
            subprocess.run(["bash", "-n"], input=code, text=True, check=True)
            for name, workspace in re.findall(r"^(?:env -u \w+ )?npm (?:run )?([\w:-]+)(?: --workspace (backend|frontend))?", code, re.M):
                if name in {"ci", "audit"}:
                    continue
                manifest = Path(workspace) / "package.json"
                if name not in json.loads(manifest.read_text())["scripts"]:
                    problems.append(f"{path}: unknown npm command {name} in {manifest}")
    return problems


def main():
    sources = {path: path.read_text() for path in DOCS}
    pages = {path: FENCE.sub("", source) for path, source in sources.items()}
    urls = {str(path) for path in pages}
    urls.update(f"{path}#{anchor}" for path, source in pages.items() for anchor in anchors(source))
    urls.update(site_path(path) for path in pages)
    urls.update(f"{site_path(path)}#{anchor}" for path, source in pages.items() for anchor in anchors(source))
    recorded = set(URLS.read_text().splitlines()) if URLS.exists() else set()
    problems = [f"Restore the published URL or add an alias: {url}" for url in sorted(recorded - urls)]
    update_urls = "--update-urls" in sys.argv
    if urls - recorded and not update_urls:
        problems.append("Update the documentation URL list with python3 scripts/check-docs.py --update-urls")
    problems.extend(check_links(pages))
    variables = configured_variables()
    config = Path("docs/CONFIGURATION.md")
    problems.extend(check_coverage("configuration", variables, ENTRY.findall(pages[config])))
    api_path = Path("docs/API.md")
    api = sources[api_path]
    routes = api_routes()
    headers = re.findall(r'export const DEVICE_HEADER = "([^"]+)"', Path("backend/src/middleware/profile.ts").read_text())
    api_entries = ENTRY.findall(pages[api_path])
    problems.extend(check_coverage("API route", routes, [entry for entry in api_entries if " " in entry]))
    problems.extend(check_coverage("API header", set(headers), [entry.lower() for entry in api_entries if " " not in entry]))
    problems.extend(check_cross_links(pages, {config: variables, api_path: set(api_entries)}))
    problems.extend(check_examples(sources))
    if "--site" in sys.argv:
        problems.extend(check_site(pages))
    if problems:
        sys.exit("\n".join(problems))
    if update_urls:
        URLS.write_text("\n".join(sorted(urls)) + "\n")
    print(f"Checked {len(pages)} Markdown pages, {len(urls)} URL and anchor records, {len(variables)} settings, and {len(routes)} routes.")
    if "--site" in sys.argv:
        print(f"Checked the published HTML and links for {len(pages)} pages.")
    if "--smoke" in sys.argv:
        marker = "<!-- docs-example: api-quick-start -->"
        _, separator, following = api.partition(marker)
        example = FENCE.match(following.lstrip())
        if not separator or not example:
            sys.exit("Missing the marked HTTP API quick-start example.")
        output = subprocess.check_output(["bash", "-eu"], input=example[2], text=True, timeout=20)
        health, profile = map(json.loads, output.splitlines())
        if health != {"status": "ok", "service": "sharpstats-backend"} or not profile["user"]["id"]:
            sys.exit("Unexpected health or profile response from the HTTP API quick start.")
        print("HTTP API quick start passed.")


if __name__ == "__main__":
    main()
