"""Open the last good gallery immediately, then check for new local files."""
import os
import sys
import traceback
from pathlib import Path
from contextlib import redirect_stdout, redirect_stderr

base = Path(__file__).resolve().parent
page = base/'gallery.html'
ready = page.exists() and (base/'library.js').exists()
if ready:
    os.startfile(str(page))
with (base/'last-open.log').open('w',encoding='utf-8') as log, redirect_stdout(log), redirect_stderr(log):
    try:
        from sync import refresh
        refresh(quick=True)
    except Exception:
        traceback.print_exc()
if not page.exists():
    os.startfile(str(base/'last-open.log'))
elif not ready:
    os.startfile(str(page))
