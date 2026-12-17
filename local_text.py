import json
import os
import subprocess

from settings import BASE, FOLDER

CACHE = BASE / "ocr.json"


def atomic(path, data):
    tmp = path.with_suffix("." + str(os.getpid()) + ".tmp")
    tmp.write_text(data, encoding="utf-8")
    os.replace(tmp, path)


def scan(files):
    if os.name != "nt":
        return {}
    old = json.loads(CACHE.read_text("utf-8")) if CACHE.exists() else {}
    results = {}
    pending = []
    for f in files:
        key = str(f.relative_to(FOLDER))
        fingerprint = [f.stat().st_size, f.stat().st_mtime_ns]
        if old.get(key, {}).get("stamp") == fingerprint:
            results[key] = old[key]
        else:
            pending.append((f, key, fingerprint))
    if pending:
        try:
            proc = subprocess.run(
                [
                    "powershell.exe",
                    "-NoProfile",
                    "-NonInteractive",
                    "-File",
                    str(BASE / "read-text.ps1"),
                ],
                input="".join(str(f) + "\n" for f, _, _ in pending),
                capture_output=True,
                encoding="utf-8",
                errors="replace",
                timeout=max(60, 4 * len(pending)),
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
            lines = proc.stdout.splitlines()
            if len(lines) != len(pending):
                raise ValueError("Could not read OCR results. " + proc.stderr[:160])
            for (f, key, stamp), line in zip(pending, lines):
                record = json.loads(line)
                if "lines" in record:
                    results[key] = dict(stamp=stamp, **record)
        except Exception as exc:
            print("Local OCR unavailable.", exc)
    if old != results:
        atomic(CACHE, json.dumps(results, ensure_ascii=False))
    return results
