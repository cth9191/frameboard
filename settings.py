"""Local settings. Never commit config.json."""

import json
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

BASE = Path(__file__).resolve().parent
config = BASE / "config.json"
options = json.loads(config.read_text("utf-8-sig")) if config.exists() else {}
folder = options.get("folder", "Thumbnails")
FOLDER = (BASE / Path(folder).expanduser()).resolve() if folder else None
SHEET = ""
GID = "0"
url = options.get("sheet_url", "").strip()
if url:
    parts = urlsplit(url)
    match = re.match(r"^/spreadsheets/d/([A-Za-z0-9_-]+)(?:/|$)", parts.path)
    if parts.scheme != "https" or parts.netloc != "docs.google.com" or not match:
        raise ValueError("Use the full https://docs.google.com/spreadsheets/d/... URL.")
    SHEET = f"https://docs.google.com/spreadsheets/d/{match[1]}/"
    GID = parse_qs(parts.fragment + "&" + parts.query).get("gid", ["0"])[0]
    if not re.fullmatch(r"[0-9]+", GID):
        raise ValueError("Choose a sheet tab with a numeric gid.")
if not FOLDER and not SHEET:
    raise ValueError("Set folder or sheet_url in config.json.")
