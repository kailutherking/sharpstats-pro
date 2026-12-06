"""Check GitHub Markdown links, public reference coverage, and setup examples."""

import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import unquote


DOCS = sorted([Path("README.md"), Path("CHANGELOG.md"), Path("RELEASE_NOTES.md"), *Path("docs").glob("*.md")])
URLS = Path("docs/urls.txt")
FENCE = re.compile(r"^```(\w*)\n(.*?)^```[ \t]*$", re.M | re.S)
METHODS = "get|post|put|patch|delete"


def anchors(markdown):
    result = set(re.findall(r'<a (?:name|id)="([^"]+)"></a>', markdown))
    for heading in re.findall(r"^#{1,6} (.+)$", markdown, re.M):
        slug = re.sub(r"[^\w -]", "", heading.lower()).replace(" ", "-")
        candidate = slug
        suffix = 1
        while candidate in result:
            candidate = f"{slug}-{suffix}"
            suffix += 1
        result.add(candidate)
    return result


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
    recorded = set(URLS.read_text().splitlines()) if URLS.exists() else set()
    problems = [f"Restore the published URL or add an alias: {url}" for url in sorted(recorded - urls)]
    update_urls = "--update-urls" in sys.argv
    if urls - recorded and not update_urls:
        problems.append("Update the documentation URL list with python3 scripts/check-docs.py --update-urls")
    problems.extend(check_links(pages))
    variables = configured_variables()
    config = sources[Path("docs/CONFIGURATION.md")]
    problems.extend(check_coverage("configuration", variables, re.findall(r"^### `([A-Z0-9_]+)`$", config, re.M)))
    api = sources[Path("docs/API.md")]
    routes = api_routes()
    entries = [f"{verb} {path}" for verb, path in re.findall(r"^\| (GET|POST|PUT|PATCH|DELETE) \| `([^\n`]+)` \|", api, re.M)]
    problems.extend(check_coverage("API", routes, entries))
    problems.extend(check_examples(sources))
    if problems:
        sys.exit("\n".join(problems))
    if update_urls:
        URLS.write_text("\n".join(sorted(urls)) + "\n")
    print(f"Checked {len(pages)} Markdown pages, {len(urls)} published URLs, {len(variables)} settings, and {len(routes)} routes.")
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
