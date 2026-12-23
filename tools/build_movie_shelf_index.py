"""Build the searchable movie shelf from existing Broadcast films.

Every playable case reuses an existing catalogue or scheduled source.
No searches for or additions of new video sources are performed.
"""
from pathlib import Path
from hashlib import sha1
from urllib.parse import unquote, urlsplit
import argparse
import json
import re
import unicodedata

ROOT = Path(__file__).resolve().parents[1]

TITLE_ALIASES = {
    "Arthur Christmas": "Arthur Christmas (2011)",
    "The Polar Express": "The Polar Express (2004)",
    "The Muppet Christmas Carol": "The Muppet Christmas Carol (1992)",
    "Jurrasic Park (1993)": "Jurassic Park (1993)",
    "Ferris Bullers Day Off (1986)": "Ferris Bueller's Day Off (1986)",
    "Tenacious D in the Pick of Destinity (2006)": "Tenacious D in the Pick of Destiny (2006)",
    "BARBIE OF SWAN LAKE13": "Barbie of Swan Lake",
    "howls moving castle": "Howl's Moving Castle",
    "Futurama S05M01 Bender's Big Score (2007 360p re-blurip)": "Futurama: Bender’s Big Score",
    "Futurama S05M02 The Beast With a Billion Backs (2008 360p re-blurip)": "Futurama: The Beast with a Billion Backs",
    "Futurama S05M03 Bender's Game (2008 360p re-blurip)": "Futurama: Bender’s Game",
    "Futurama S05M04 Into the Wild Green Yonder (2009 360p re-blurip)": "Futurama: Into The Wild Green Yonder",
    "y2mate com - bernie vs trump rZlYUgSUt7Q 360p": "Wizards (1977) — source title needs review",
}
# Known TV episodes and specials mistyped as Movie.
NOT_FILMS = {
    "Pikachu Christmas", "Robotboy - Halloween",
    "The Star Wars Holiday Special (1978)", "Chasing Zoey", "Goodbye Zoey",
    "The Curse Of PCA", "Spring Break-Up", "Zoey 101 Spring Break Up",
    "Star Wars Holiday Special The 1978",
    "All Star Comedy Carnival 1972", "All Star Comedy Carnival 1973",
    "BM special White Christmas", "Christmas Night with the Stars 1958",
    "Funniest Ever Christmas TV Cock Ups 21", "Jimmy Tarbucks Christmas All Stars 1983",
    "Mrs Brown's Boys Christmas Crackers (2012)", "Neo Yokio — Pink Christmas (English Dub)",
    "Noel Edmonds Live Christmas Breakfast Show 1985",
    "Only Fools and Horses Greatest Christmas Moments 2023",
    "The Basil Brush Show Crazy Christmas 2008", "The Funny Side of Christmas 1982",
}

def normalized(value):
    return "".join(c for c in unicodedata.normalize("NFKD", value.casefold()) if c.isalnum())

def canonical_source(url):
    parsed = urlsplit(str(url or ""))
    path = unquote(parsed.path)
    if parsed.hostname and (parsed.hostname == "archive.org" or parsed.hostname.endswith(".archive.org")):
        match = re.search(r"/(?:download|items)/(.+)", path)
        if match:
            return "archive:" + match.group(1)
    return str(url or "")

def build_index(programmes, holiday_programmes=(), december_windows=None):
    groups = {}
    all_rows = [(p, "source-library") for p in programmes]
    all_rows += [(p, "holiday") for p in holiday_programmes]
    for day in (december_windows or {}).values():
        for channel, windows in day.items():
            for window in windows:
                all_rows += [({**p, "channel": channel}, "december") for p in window.get("programmes", [])]

    for programme, origin in all_rows:
        raw_title = str(programme.get("title") or "").strip()
        if (programme.get("type") != "Movie" or not raw_title or not programme.get("url")
            or programme.get("broadcast_held") or raw_title in NOT_FILMS or raw_title.startswith("Doctor Who —")):
            continue
        title = TITLE_ALIASES.get(raw_title, raw_title)
        key = normalized(title)
        if key not in groups:
            groups[key] = {
                "id": "catalogue-" + sha1(key.encode()).hexdigest()[:12],
                "title": title,
                "type": "Movie",
                "source_keys": set(),
                "sources": [],
                "durations": set(),
                "channels": set(),
                "lookup_titles": set(),
                "origins": set(),
            }
        entry = groups[key]
        # Preserve explicit editions and differences in recorded runtimes.
        entry["source_keys"].add(canonical_source(programme["url"]))
        try:
            seconds = float(programme.get("duration_seconds") or programme.get("seconds") or 0)
        except (TypeError, ValueError):
            seconds = 0
        if seconds > 0:
            entry["durations"].add(round(seconds))
        # Prefer the exact scheduled editions, then sources with more evidence.
        # Other candidate URLs must come from the same existing title record.
        source = str(programme["url"])
        if urlsplit(source).scheme not in ("http", "https"):
            continue
        rank = (origin == "december", bool(programme.get("direct_link_check")), bool(programme.get("metadata_filename_confirmed")), seconds > 0)
        alternates = [u for u in programme.get("alternates", []) if isinstance(u, str) and urlsplit(u).scheme in ("http", "https")]
        entry["sources"].append((rank, source, round(seconds) if seconds > 0 else None, programme.get("source_page"), alternates))
        names = programme.get("channels") or [programme.get("channel")]
        if isinstance(names, str):
            names = [names]
        entry["channels"].update(name for name in names if name)
        entry["origins"].add(origin)
        if origin == "source-library":
            entry["lookup_titles"].add(raw_title)

    rows = []
    for entry in groups.values():
        durations = sorted(entry.pop("durations"))
        candidates = sorted(entry.pop("sources"), key=lambda row: row[0], reverse=True)
        if not candidates:
            continue
        primary = candidates[0]
        entry["url"] = primary[1]
        entry["duration_seconds"] = primary[2] or (durations[-1] if durations else None)
        entry["source_page"] = primary[3]
        # Same film title/edition only; existing compatible alternate URLs can
        # be reused without inventing alternate media or changing the schedule.
        ordered_urls = [u for candidate in candidates for u in [candidate[1], *candidate[4]]]
        entry["alternates"] = [u for u in dict.fromkeys(ordered_urls) if u != primary[1]]
        entry["durations_seconds"] = durations
        entry["source_count"] = len(entry.pop("source_keys"))
        for key in ("channels", "lookup_titles", "origins"):
            entry[key] = sorted(entry[key], key=str.casefold)
        rows.append(entry)
    return sorted(rows, key=lambda row: row["title"].casefold())

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stdout", action="store_true")
    args = parser.parse_args()

    def read(path):
        return json.loads((ROOT / path).read_text(encoding="utf-8"))

    source = read("source-library.json")["programmes"]
    holiday = read("holiday-film-appointments.json").get("film_windows", [])
    december = (ROOT / "december-feature-films.js").read_text(encoding="utf-8")
    windows = json.loads(re.search(r"const windows = (.+?);\s*\n", december, re.DOTALL).group(1))
    movies = build_index(source, holiday, windows)
    text = (
        "/* Generated from existing Broadcast film sources and metadata. */\n"
        "globalThis.BOOTLEG_SHELF_INDEX = [\n"
        + ",\n".join("  " + json.dumps(row, ensure_ascii=False, separators=(", ", ": ")) for row in movies)
        + "\n];\n"
    )
    if args.stdout:
        print(text, end="")
    else:
        (ROOT / "movie-shelf-index.js").write_text(text, encoding="utf-8")
        print(f"Indexed {len(movies)} distinct existing film titles and editions.")

if __name__ == "__main__":
    main()
