"""Rebuild the local, read-only gallery. Python 3.10+ with optional Windows OCR."""

import csv
import hashlib
import io
import json
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta

from local_text import BASE, FOLDER, atomic, scan
from settings import GID, SHEET

DATA = BASE / "library.js"
MEDIA = BASE / "media"
PREFIX = "window.library = "
ID = r"[A-Za-z0-9_-]{11}"


def fetch(url, timeout=35):
    with urllib.request.urlopen(url, timeout=timeout) as res:
        return res.read()


def store_image(key, image):
    if not image.startswith((b"\xff\xd8\xff", b"\x89PNG")):
        raise ValueError("Unexpected image")
    path = MEDIA / (key + (".png" if image.startswith(b"\x89") else ".jpg"))
    if not path.exists() or path.read_bytes() != image:
        tmp = path.with_suffix(f".{os.getpid()}.tmp")
        tmp.write_bytes(image)
        os.replace(tmp, path)
    return "media/" + path.name


def sheet_rows(raw):
    """Read cells and picture anchors from the single All Videos tab export."""
    with zipfile.ZipFile(io.BytesIO(raw)) as z:

        def xml(name):
            return ET.fromstring(z.read("xl/" + name))

        strings = ["".join(x.itertext()) for x in xml("sharedStrings.xml")]
        grid = xml("worksheets/sheet1.xml")
        pics = {}
        if "xl/drawings/drawing1.xml" in z.namelist():
            rels = {
                r.get("Id"): r.get("Target", "") for r in xml("drawings/_rels/drawing1.xml.rels")
            }
            for anchor in xml("drawings/drawing1.xml"):
                place = anchor.find("{*}from")
                img = anchor.find(".//{*}blip")
                if place is None or img is None or place.findtext("{*}col") != "7":
                    continue
                rel = next((v for k, v in img.attrib.items() if k.endswith("}embed")), None)
                target = rels.get(rel, "")
                if re.fullmatch(r"\.\./media/[\w.-]+", target):
                    pics[int(place.findtext("{*}row")) + 1] = z.read("xl/" + target[3:])
        for row in grid.findall(".//{*}sheetData/{*}row"):
            vals = [""] * 9
            for c in row.findall("{*}c"):
                col = re.match("[A-I](?=[0-9])", c.get("r", ""))
                if not col:
                    continue
                i = ord(col[0]) - 65
                v = c.findtext("{*}v", "")
                if c.get("t") == "s" and v:
                    v = strings[int(v)]
                if i == 7 and row.get("r") != "1":
                    v = c.findtext("{*}f", "")
                vals[i] = v
            yield vals, pics.get(int(row.get("r")))


def date_iso(value):
    try:
        return (date(1899, 12, 30) + timedelta(days=float(value))).isoformat()
    except (ValueError, OverflowError):
        pass
    for fmt in ("%m/%d/%y", "%m/%d/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            pass
    return ""


def parse_rows(rows, old):
    header = next(rows)[0]
    if header[1:4] != ["Views", "Outlier Score", "Upload Date"] or header[5:9] != [
        "Niche",
        "Video Title",
        "Thumbnail",
        "Link",
    ]:
        raise ValueError("The columns on All Videos changed")
    videos = {}
    for cells, pic in rows:
        a, views, score, day, pattern, niche, title, formula, url = [s.strip() for s in cells[:9]]
        match = re.search(r"(?:youtu\.be/|[?&]v=|/shorts/|/embed/)(" + ID + r")(?:[?&#/]|$)", url)
        if not match:
            continue
        key = match[1]
        item = dict(
            id=key,
            title=" ".join((title or a).split()),
            views=views,
            score=score,
            date=date_iso(day),
            pattern=pattern if pattern.lower() not in ("n/a", "none", "-") else "",
            niche=niche,
        )
        if pic:
            item["src"] = store_image(key + "-sheet", pic)
        else:
            ref = re.search("/vi/(" + ID + ")/", formula)
            item["videoImage"] = ref[1] if ref else key
            if not formula and key in old and "-sheet." in old[key].get("src", ""):
                item["src"] = old[key]["src"]
        videos[key] = item
    if not videos or len(videos) < len(old) * 0.7:
        raise ValueError("Unexpected drop in video count")
    return list(videos.values())


def cache_thumb(v):
    if v.get("src") and (BASE / v["src"]).is_file():
        return
    key = v.get("videoImage", v["id"])
    for size in ("maxresdefault", "sddefault", "hqdefault", "mqdefault"):
        path = MEDIA / (key + "-" + size + ".jpg")
        if path.is_file():
            v["src"] = "media/" + path.name
            return
    for size in ("maxresdefault", "sddefault", "hqdefault", "mqdefault"):
        try:
            raw = fetch(f"https://i.ytimg.com/vi/{key}/{size}.jpg", 10)
            if len(raw) < 2200:
                continue
            v["src"] = store_image(key + "-" + size, raw)
            return
        except Exception:
            continue
    v["src"] = f"https://i.ytimg.com/vi/{key}/hqdefault.jpg"


def screenshot(f, record):
    w, h = record.get("w", 1), record.get("h", 0.5625)
    lines = sorted(record.get("lines", []), key=lambda l: l["y"])
    parts = []
    if w / h < 1.58:
        for line in lines:
            t = line["t"].strip()
            if line["y"] / w < 0.555 or line["x"] / w > 0.25:
                continue
            if re.search(r"\bago\b|\bviews?\b|subscribers", t, re.I):
                break
            if re.search(r"VPH|^NEW$|^[>\d.,\s]+[kxm]?$", t, re.I):
                continue
            if not parts and (len(t) < 8 or line["y"] / w > 0.735):
                continue
            if parts and (
                abs(line["x"] - x) > 0.045 * w or len(parts[0]) < 46 or " > " in t or w < 900
            ):
                break
            parts.append(t)
            x = line["x"]
            if len(parts) == 2:
                break
    title = re.sub(r"\bAl\b", "AI", " ".join(parts))
    if re.fullmatch(r"[ilI ]+", title):
        title = ""
    if not title and not f.stem.lower().startswith("screenshot"):
        title = f.stem
    return dict(
        id="local-" + hashlib.sha256(f.read_bytes()).hexdigest()[:24],
        local=True,
        title=title,
        date=datetime.fromtimestamp(f.stat().st_mtime).date().isoformat(),
        file=f.name,
        src=f.as_uri(),
        text=" ".join(l["t"] for l in lines),
        ratio=round(w / h, 3),
    )


def refresh(quick=False):
    MEDIA.mkdir(exist_ok=True)
    prev = json.loads(DATA.read_text("utf-8")[len(PREFIX) :]) if DATA.exists() else {}
    sheet_link = SHEET + "edit#gid=" + GID if SHEET else ""
    folder_link = FOLDER.as_uri().rstrip("/") + "/" if FOLDER else ""
    videos = prev.get("videos", []) if sheet_link and prev.get("sheet") == sheet_link else []
    local = prev.get("local", []) if folder_link and prev.get("folder") == folder_link else []
    day = prev.get("synced", "") if videos else ""
    warnings = []
    if SHEET and (
        not quick or not day.startswith(date.today().isoformat()) or prev.get("warnings")
    ):
        old = {v["id"]: v for v in videos}
        try:
            try:
                rows = sheet_rows(fetch(SHEET + f"export?format=xlsx&gid={GID}", 60))
                new = parse_rows(rows, old)
            except Exception as exc:
                print("Using CSV fallback.", exc)
                raw = fetch(SHEET + f"gviz/tq?tqx=out:csv&gid={GID}&range=A1:I50000&headers=1")
                new = parse_rows(
                    ((r, None) for r in csv.reader(io.StringIO(raw.decode("utf-8-sig")))), old
                )
            with ThreadPoolExecutor(5) as pool:
                list(pool.map(cache_thumb, new))
            videos = new
            day = datetime.now().isoformat(timespec="seconds")
        except Exception as exc:
            print("All Videos:", exc)
            warnings.append("Sheet unavailable. Showing the last successful import.")
    if FOLDER:
        try:
            if FOLDER == BASE / "Thumbnails":
                FOLDER.mkdir(exist_ok=True)
            if not FOLDER.is_dir():
                raise FileNotFoundError(FOLDER)
            files = sorted(
                (
                    f
                    for f in FOLDER.rglob("*")
                    if f.is_file()
                    and not f.is_symlink()
                    and f.suffix.lower()
                    in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp"}
                ),
                key=lambda f: f.stat().st_mtime,
                reverse=True,
            )
            if not files and local:
                raise OSError("Folder unexpectedly empty")
            records = scan(files)
            shots = [screenshot(f, records.get(str(f.relative_to(FOLDER)), {})) for f in files]
            local = list({v["id"]: v for v in shots}.values())
        except Exception as exc:
            print("Screenshots:", exc)
            warnings.append("Folder unavailable. Check the path in config.json.")
    data = dict(
        synced=day,
        checked=datetime.now().isoformat(timespec="seconds"),
        warnings=warnings,
        videos=videos,
        local=local,
        sheet=sheet_link,
        folder=folder_link,
    )
    atomic(
        DATA,
        PREFIX + json.dumps(data, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c"),
    )
    template = (BASE / "index.html").read_text("utf-8")
    atomic(
        BASE / "gallery.html",
        template.replace("<!-- local library -->", '<script src="library.js"></script>'),
    )
    missing = sum(v["src"].startswith("https:") for v in videos)
    print(len(videos), "videos,", len(local), "screenshots,", missing, "uncached.", *warnings)
    return int(bool(warnings))


if __name__ == "__main__":
    sys.exit(refresh("--quick" in sys.argv))
