"""Build discovery indexes. Never contact an indexed provider or run its code."""
import gzip
import json
import re
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlencode, urlsplit

OUT = Path(__file__).resolve().parents[2] / "docs" / "providers"
REGISTRY = "https://registry.modelcontextprotocol.io/v0.1/servers"
DIRECTORY = "https://api.apis.guru/v2/list.json"


def read(url):
    return json.loads(subprocess.check_output(
        ["curl", "-fsS", "--retry", "3", "--max-time", "45", "--max-filesize", "50000000", url]))


def public_url(value, spec=False):
    try:
        u = urlsplit(value or "")
        if (u.scheme == "https" and u.hostname and "." in u.hostname and
                (spec or not re.search(r"(?:[A-Za-z0-9_-]{36,}|(?:token|secret|api[-_]?key)/[^/]+)", u.path, re.I)) and
                not (u.username or u.password or u.query or u.fragment or
                     any(c in value for c in "{}\\ \r\n\t"))):
            return value
    except ValueError:
        pass


def mcp_pages():
    cursor, seen = "", set()
    while True:
        query = dict(version="latest", limit=100)
        if cursor:
            query["cursor"] = cursor
        page = read(REGISTRY + "?" + urlencode(query))
        yield from page["servers"]
        cursor = page["metadata"].get("nextCursor")
        if not cursor:
            return
        if cursor in seen:
            raise RuntimeError("Repeated MCP cursor")
        seen.add(cursor)
        if len(seen) % 10 == 0:
            print(len(seen), "registry pages", flush=True)


def remote_servers(entries):
    for entry in entries:
        meta = entry.get("_meta", {}).get("io.modelcontextprotocol.registry/official", {})
        if meta.get("status") != "active" or not meta.get("isLatest"):
            continue
        server = entry["server"]
        for remote in server.get("remotes", []):
            if remote.get("type") != "streamable-http":
                continue
            url = public_url(remote.get("url"))
            if url:
                yield (server["name"], server["version"], url, public_url(server.get("websiteUrl")) or "")


def apis(entries):
    for key, api in entries.items():
        version = api["versions"][api["preferred"]]
        url = public_url(version.get("swaggerUrl"), spec=True)
        if url:
            info = version.get("info", {})
            yield (key, info.get("title", key), ",".join(info.get("x-apisguru-categories", [])), url)


def write_index(name, fields, rows):
    rows = sorted(set(rows))
    if not rows:
        raise RuntimeError("Empty directory")
    OUT.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile(dir=OUT, delete=False) as f:
        with gzip.GzipFile(filename="", mode="wb", fileobj=f, mtime=0) as archive:
            for row in rows:
                line = json.dumps(dict(zip(fields, row)), ensure_ascii=False, separators=(",", ":"))
                archive.write((line + "\n").encode())
    Path(f.name).chmod(0o644)
    Path(f.name).replace(OUT / (name + ".gz"))
    print(name, len(rows), flush=True)


if __name__ == "__main__":
    write_index("apis.jsonl", ["id", "title", "categories", "spec"], apis(read(DIRECTORY)))
    write_index("mcp.jsonl", ["id", "version", "endpoint", "website"], remote_servers(mcp_pages()))
