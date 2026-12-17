# Frameboard

Browse YouTube thumbnail ideas and screenshots together in a local gallery. Shuffle the grid, search titles, filter by niche, or sort by views and outlier score. Use display options to hide captions for an images-only view.

## Try it in a browser

1. [Download the ZIP](https://github.com/cth9191/frameboard/archive/refs/heads/main.zip) and extract the entire folder.
2. Open **index.html** in a current desktop browser such as Chrome or Edge.
3. Click **Choose a folder** and select a folder of images. Frameboard reads the folder and its subfolders on your device.

This mode works offline without Python. Your browser may describe the folder selection as an upload. Frameboard opens the images locally and does not send them to a server. Select the folder again after reopening the page.

Click a card to see the original image, edit a screenshot title, or copy a title format when available. Use **/** to search, **←** and **→** to browse, **S** to save a preview, and **Esc** to close it. Bookmarks, title edits, and display preferences stay in your browser for that page. Changing browsers or clearing site data can reset them.

## Optional folder and Google Sheets sync

Use Python 3.10 or newer for a persistent local index. No Python packages or API keys are required.

1. Copy `config.example.json` to `config.json`.
2. Set `folder` to an image directory, such as `C:/Pictures/Thumbnails` or `~/Pictures/Thumbnails`. Relative paths start in the Frameboard directory. The default is `Thumbnails`. Set it to an empty string for a sheet-only gallery.
3. Paste your Google Sheets tab URL into `sheet_url`, or leave it empty for a folder-only gallery. The sheet must allow export without signing in. Only use a sheet you have permission to access. There is no need to make private data public.
4. From the extracted folder run `python sync.py` (or `python3 sync.py` on macOS and Linux). Open **gallery.html** after the first run.

Run the command again to refresh the gallery. On Windows, double-clicking `open_gallery.pyw` opens the gallery, rescans the folder, and checks the sheet once per day on launch. Windows text recognition also makes text inside screenshots searchable when available. Recognized titles can be imperfect. On other systems, local search uses filenames and any titles you add.

For unattended daily updates, schedule `python` with the full path to `sync.py` as its argument in your operating system's task scheduler. The download doesn't install any background tasks.

### Sheet layout

Use the tab URL containing the correct `gid`. The importer expects these columns in row 1, in order. Only the final YouTube URL is required in each data row.

| Column | Header | Example or purpose |
| --- | --- | --- |
| A | Video Link | Fallback title |
| B | Views | 145k |
| C | Outlier Score | 4.2x |
| D | Upload Date | 2026-01-15 |
| E | Title Format | How I learned X in a week |
| F | Niche | Design |
| G | Video Title | How I learned typography in a week |
| H | Thumbnail | Embedded image, YouTube image formula, or blank |
| I | Link | Full YouTube watch or youtu.be URL |

Sync reads Google's spreadsheet export, with a CSV fallback. It caches embedded images and requests missing thumbnails from YouTube. Imported statistics reflect the sheet. If a source fails or the sheet unexpectedly loses more than 30% of its videos, sync keeps the previous entries for that source and reports a warning.

### What stays local

The repository includes no personal library or linked sheet. Keep your configuration, screenshots, generated gallery, index, OCR data, logs, and image cache private. The default paths are excluded by `.gitignore`. Keep custom image folders outside the repository. Share the clean GitHub download instead of zipping your working directory.
