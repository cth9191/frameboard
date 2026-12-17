"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const paths = {
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  sheet: "M5 2.5h10l4.5 4.6V21H5zM14 3v5h5M8 12h8m-8 4h8m-4-4v4",
  folder:
    "M2.5 7V5a1.5 1.5 0 0 1 1.5-1.5h5l2.5 3H20a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18z",
  bookmark: "M6 3.5Q6 2.5 7 2.5h10q1 0 1 1V21l-6-4.2L6 21z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6",
  moon: "M20.5 14.1A9 9 0 0 1 9.9 3.5a8.9 8.9 0 1 0 10.6 10.6Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  down: "m6 9 6 6 6-6",
  sort: "M3 5h12M3 11h8M3 17h4M18 8v12m-4-4 4 4 4-4",
  shuffle: "M3 6h2c5.8 0 7.4 12 13 12h3m-3-3 3 3-3 3M3 18h2q2.5 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3",
  tune: "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  external: "M6 18 18 6M7 6h11v11",
  up: "M12 20V4m-7 7 7-7 7 7",
  left: "m15 5-7 7 7 7",
  right: "m9 5 7 7-7 7",
  x: "m5 5 14 14M19 5 5 19",
  copy: "M9 9h12v12H9zM15 6V3H3v12h3",
  pen: "m4 15 12-12 5 5-12 12-6 1ZM13 6l5 5",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  paths[k] +
  '"/></svg>';
$$("[data-icon]").forEach((i) => (i.innerHTML = icon(i.dataset.icon)));
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const prefs = { size: "medium", titles: true, stats: true, dark: false, saved: [], labels: {} };
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem("frameboard1")));
} catch {}
let toastTimer;
function toast(s) {
  const el = $("#toast");
  el.textContent = s;
  el.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.hidePopover(), 2200);
}
function persist() {
  try {
    localStorage.setItem("frameboard1", JSON.stringify(prefs));
  } catch {
    toast("Browser storage is blocked. Changes will last until you close this tab.");
  }
}
const saved = (v) => prefs.saved.includes(v.id);
const title = (v) => prefs.labels[v.id] ?? v.title;
const grid = $("#grid"),
  viewer = $("#viewer"),
  query = $("#query"),
  niche = $("#niche"),
  sort = $("#sort");
let items = [],
  results = [],
  tab = "all",
  count = 0,
  active = 0,
  dirty = false,
  order = new Map(),
  lastCheck = "";
const fmt = (d) =>
  d
    ? new Date(d + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";
const stamp = (d) =>
  d
    ? new Date(d).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "Never";
const num = (s) => parseFloat((s || "").replaceAll(",", "")) || 0;
const views = (v) => num(v.views) * (/m/i.test(v.views) ? 1e6 : /k/i.test(v.views) ? 1e3 : 1);
const norm = (s) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const browseOnly = !window.library;
if (browseOnly) {
  window.library = {
    local: [],
    videos: [],
    sheet: "",
    folder: "",
    checked: "",
    synced: "",
    warnings: [],
  };
  $("#status").removeAttribute("popovertarget");
  $("#status").innerHTML = icon("folder") + " Choose folder";
  $("#status").onclick = $("#choose").onclick = () => $("#folderInput").click();
  $("#folderInput").onchange = (e) => {
    const images = [...e.target.files].filter((f) => /\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(f.name));
    e.target.value = "";
    if (!images.length) {
      toast("No supported images found. Try another folder.");
      return;
    }
    const local = images.map((f) => {
      const d = new Date(f.lastModified);
      return {
        id: JSON.stringify([f.webkitRelativePath, f.size, f.lastModified]),
        local: true,
        file: f.name,
        title: f.name.replace(/\.[^.]+$/, ""),
        src: URL.createObjectURL(f),
        date: new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
      };
    });
    window.library.local.forEach((v) => URL.revokeObjectURL(v.src));
    window.library.local = local;
    tab = "all";
    query.value = "";
    sort.value = "new";
    load();
    window.scrollTo(0, 0);
  };
}
function load() {
  const db = window.library;
  lastCheck = db.checked;
  items = [...db.local, ...db.videos.slice().reverse()];
  const prev = niche.value;
  niche.replaceChildren(new Option("All niches", ""));
  [...new Set(db.videos.map((v) => v.niche).filter(Boolean))]
    .sort()
    .forEach((n) => niche.add(new Option(n, n)));
  niche.value = prev;
  if (niche.selectedIndex < 0) niche.selectedIndex = 0;
  const intro = browseOnly && !items.length;
  $("#intro").hidden = !intro;
  $(".bar").hidden = intro;
  $(".search").hidden = intro;
  document.body.classList.toggle("welcome", intro);
  $('[data-tab="sheet"]').hidden = !db.sheet;
  $('[data-tab="local"]').hidden = !db.folder || !db.sheet;
  for (const opt of sort.options)
    opt.hidden = !db.sheet && ["views", "score", "recent"].includes(opt.value);
  if (browseOnly) {
    render(false);
    if (intro) $("#empty").hidden = true;
    return;
  }
  $("#sheetLink").hidden = $("#sheetTime").hidden = !db.sheet;
  $("#folderLink").hidden = $("#folderTime").hidden = !db.folder;
  $("#sheetLink").href = db.sheet;
  $("#folderLink").href = db.folder;
  $("#sheetTime").textContent = db.videos.length + " videos • " + stamp(db.synced);
  $("#folderTime").textContent = db.local.length + " images • " + stamp(db.checked);
  const when = db.sheet ? db.synced : db.checked;
  const fresh = new Date(when).toDateString() === new Date().toDateString();
  $("#syncLabel").textContent = db.warnings.length
    ? "Check sync"
    : fresh
      ? "Synced today"
      : "Synced " + (when ? fmt(when.slice(0, 10)) : "never");
  $(".dot").classList.toggle("stale", !fresh || db.warnings.length > 0);
  $("#warning").hidden = !db.warnings.length;
  $("#warning").textContent = db.warnings.join(" ");
  render(false);
}
function meta(v, full = false) {
  if (v.local) return icon("folder") + ' My folder <span class="sep"></span>' + fmt(v.date);
  const parts = [];
  if (v.score) parts.push('<b title="Outlier score">' + esc(v.score.replace("x", "×")) + "</b>");
  if (v.views) parts.push(esc(v.views.replace(/ million/i, "M").replace("k", "K")) + " views");
  if (v.niche) parts.push("<em>" + esc(v.niche) + "</em>");
  if (full && v.date) parts.push(fmt(v.date));
  return parts.join('<span class="sep"></span>').replace('</b><span class="sep"></span>', "</b>");
}
function pic(v, full = false) {
  const img = new Image();
  img.alt = title(v) || v.file || "Video thumbnail";
  img.decoding = "async";
  if (!full) img.loading = "lazy";
  img.className = v.local
    ? full
      ? ""
      : v.ratio < 1.58
        ? "shot"
        : v.ratio > 2
          ? "wide"
          : ""
    : "video" + (/-(sd|hq)default/.test(v.src) ? " bars" : "");
  img.onerror = () => {
    if (!v.local && !img.dataset.retry) {
      img.dataset.retry = "yes";
      img.src = "https://i.ytimg.com/vi/" + v.id + "/mqdefault.jpg";
      return;
    }
    img.alt = v.local ? "Image unavailable. Check your folder." : "Thumbnail unavailable";
  };
  img.src = v.src;
  return img;
}
function pin(btn, v) {
  const on = saved(v);
  btn.classList.toggle("on", on);
  btn.setAttribute("aria-pressed", on);
  btn.title = on ? "Remove from Saved" : "Save thumbnail";
  btn.setAttribute("aria-label", btn.title);
}
function more(amount = 36) {
  const frag = document.createDocumentFragment();
  for (let end = Math.min(results.length, count + amount); count < end; count++) {
    const v = results[count],
      article = document.createElement("article");
    article.className = "card";
    article.dataset.index = count;
    const name = prefs.titles && title(v),
      hasText = name || prefs.stats;
    article.innerHTML =
      '<button class="open"><span class="frame"></span><span class="caption">' +
      (name ? '<span class="name">' + esc(name) + "</span>" : "") +
      (prefs.stats ? '<span class="meta">' + meta(v) + "</span>" : "") +
      '</span></button><button class="pin ' +
      (hasText ? "under" : "") +
      '">' +
      icon("bookmark") +
      "</button>";
    article.querySelector(".frame").append(pic(v));
    pin(article.lastChild, v);
    frag.append(article);
  }
  grid.append(frag);
}
function counts() {
  const db = window.library,
    n = {
      all: items.length,
      sheet: db.videos.length,
      local: db.local.length,
      saved: items.filter(saved).length,
    };
  $$("nav button").forEach((b) => {
    b.setAttribute("aria-pressed", tab === b.dataset.tab);
    b.querySelector("span").textContent = n[b.dataset.tab];
  });
}
function render(top = true) {
  counts();
  document.documentElement.classList.toggle("photos", !prefs.titles && !prefs.stats);
  const terms = norm(query.value).trim().split(/\s+/).filter(Boolean);
  results = items.filter((v) => {
    if (
      (tab === "sheet" && v.local) ||
      (tab === "local" && !v.local) ||
      (tab === "saved" && !saved(v)) ||
      (niche.value && v.niche !== niche.value)
    )
      return false;
    if (!terms.length) return true;
    const hay = norm([title(v), v.pattern, v.niche, v.text, v.file, v.date].join(" "));
    return terms.every((t) => hay.includes(t));
  });
  const mode = sort.value;
  const byDate = (a, b) => b.date.localeCompare(a.date);
  results.sort((a, b) => {
    if (mode === "shuffle") return (order.get(a.id) || 0) - (order.get(b.id) || 0);
    if (mode === "recent") return Number(!!a.local) - Number(!!b.local);
    if (mode === "score") return num(b.score) - num(a.score) || byDate(a, b);
    if (mode === "views") return views(b) - views(a) || byDate(a, b);
    return mode === "old" ? byDate(b, a) : byDate(a, b);
  });
  for (const el of [niche, sort])
    el.parentElement.querySelector("span").textContent = el.selectedOptions[0].textContent;
  $("#shuffle").classList.toggle("active", mode === "shuffle");
  $("#nicheWrap").hidden = tab === "local" || !window.library.sheet;
  $("#nicheWrap").classList.toggle("active", !!niche.value);
  $("#summary").hidden = !terms.length && !niche.value;
  $("#summary span").textContent = results.length + (results.length === 1 ? " result" : " results");
  $("#empty").hidden = !!results.length;
  const noSaved = tab === "saved" && !items.some(saved);
  $("#empty h2").textContent = noSaved ? "Save your favorites here" : "No matching thumbnails";
  $("#empty p").textContent = noSaved
    ? "Use the bookmark on any thumbnail to save it."
    : "Try a different search or clear your filters.";
  if (!items.length) {
    $("#empty").hidden = browseOnly;
    $("#empty h2").textContent = "Your gallery is empty";
    $("#empty p").textContent =
      "Add images to your folder or configure a sheet, then run sync.py again.";
  }
  const limit = top ? 36 : Math.max(36, count);
  grid.replaceChildren();
  count = 0;
  more(limit);
  if (top) window.scrollTo(0, 0);
}
function toggle(v) {
  if (saved(v)) prefs.saved = prefs.saved.filter((id) => id !== v.id);
  else prefs.saved.push(v.id);
  persist();
  counts();
  if (tab === "saved" && !viewer.open) {
    render(false);
    return;
  }
  const b = grid.children[results.indexOf(v)]?.lastChild;
  if (b) pin(b, v);
  if (viewer.open) pin($("#save"), v);
}
function show(i) {
  if (i < 0 || i >= results.length) return;
  active = i;
  const v = results[i];
  $("#prev").disabled = i === 0;
  $("#next").disabled = i === results.length - 1;
  $("#position").textContent = i + 1 + " of " + results.length;
  $("#stage").replaceChildren(pic(v, true));
  $("#fullTitle").textContent = title(v) || "Untitled screenshot";
  $("#fullStats").innerHTML = meta(v, true);
  $("#copy").hidden = !title(v);
  $("#edit").hidden = !v.local;
  $("#editForm").hidden = true;
  $("#pattern").hidden = !v.pattern;
  $("#pattern span").textContent = v.pattern || "";
  const link = $("#link");
  link.href = v.local ? v.src : "https://www.youtube.com/watch?v=" + v.id;
  link.innerHTML = (v.local ? "Open original" : "YouTube") + icon("external");
  pin($("#save"), v);
  if (!viewer.open) viewer.showModal();
  viewer.scrollTop = 0;
}
async function copy(t) {
  try {
    await navigator.clipboard.writeText(t);
    toast("Copied to clipboard");
  } catch {
    const area = document.createElement("textarea");
    area.value = t;
    viewer.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    toast(ok ? "Copied to clipboard" : "Select the text to copy it.");
  }
}
function appearance() {
  const root = document.documentElement;
  root.dataset.size = prefs.size;
  root.classList.toggle("dark", prefs.dark);
  $("#theme").innerHTML = icon(prefs.dark ? "sun" : "moon");
  $$("[data-size]")
    .filter((b) => b.tagName === "BUTTON")
    .forEach((b) => b.setAttribute("aria-pressed", prefs.size === b.dataset.size));
  for (const k of ["titles", "stats"]) $("#" + k).checked = prefs[k];
}
function clearFilters() {
  niche.value = "";
  query.value = "";
  render();
}
function shuffle() {
  order = new Map(items.map((v) => [v.id, Math.random()]));
  sort.value = "shuffle";
  render();
}
$("#clear").onclick = clearFilters;
$("#home").onclick = () => {
  tab = "all";
  sort.value = "new";
  clearFilters();
};
$$("nav button").forEach(
  (b) =>
    (b.onclick = () => {
      tab = b.dataset.tab;
      if (tab === "local") niche.value = "";
      render();
    }),
);
query.oninput = () => render();
niche.onchange = () => render();
sort.onchange = () => (sort.value === "shuffle" ? shuffle() : render());
$("#shuffle").onclick = shuffle;
$("#theme").onclick = () => {
  prefs.dark = !prefs.dark;
  appearance();
  persist();
};
$$("button[data-size]").forEach(
  (b) =>
    (b.onclick = () => {
      prefs.size = b.dataset.size;
      appearance();
      persist();
    }),
);
for (const k of ["titles", "stats"])
  $("#" + k).onchange = (e) => {
    prefs[k] = e.target.checked;
    persist();
    render(false);
  };
grid.onclick = (e) => {
  const a = e.target.closest(".card");
  if (!a) return;
  const i = Number(a.dataset.index);
  if (e.target.closest(".pin")) toggle(results[i]);
  else show(i);
};
$("#next").onclick = () => show(active + 1);
$("#prev").onclick = () => show(active - 1);
$("#close").onclick = () => viewer.close();
viewer.onclick = (e) => {
  if (e.target === viewer) viewer.close();
};
viewer.onclose = () => {
  const item = results[active];
  if (tab === "saved" || dirty) render(false);
  dirty = false;
  const dest = results.indexOf(item);
  if (dest >= 0) {
    if (dest >= count) more(dest - count + 12);
    grid.children[dest].firstChild.focus({ preventScroll: true });
    const box = grid.children[dest].getBoundingClientRect();
    if (box.top < $("header").offsetHeight || box.bottom > innerHeight)
      grid.children[dest].scrollIntoView({ block: "center" });
  }
};
$("#save").onclick = () => toggle(results[active]);
$("#copy").onclick = () => copy(title(results[active]));
$("#pattern button").onclick = () => copy(results[active].pattern);
$("#edit").onclick = () => {
  $("#editForm").hidden = false;
  $("#editTitle").value = title(results[active]);
  $("#editTitle").select();
};
$("#editForm").onsubmit = (e) => {
  e.preventDefault();
  const v = results[active];
  prefs.labels[v.id] = $("#editTitle").value.trim();
  dirty = true;
  persist();
  show(active);
};
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.target.matches("input,select")) return;
  if (viewer.open) {
    if (e.key === "ArrowRight") show(active + 1);
    if (e.key === "ArrowLeft") show(active - 1);
    if (e.key.toLowerCase() === "s" && !e.repeat) toggle(results[active]);
  } else if (e.key === "/") {
    e.preventDefault();
    query.focus();
  }
});
function positionPopup(p) {
  const rect = $('[popovertarget="' + p.id + '"]').getBoundingClientRect();
  p.style.top = rect.bottom + 7 + "px";
  p.style.right = Math.max(12, innerWidth - rect.right) + "px";
}
for (const p of [$("#display"), $("#sources")])
  p.addEventListener("beforetoggle", () => positionPopup(p));
window.onresize = () => $$("#display:popover-open,#sources:popover-open").forEach(positionPopup);
$("#up").onclick = () => window.scrollTo(0, 0);
window.onscroll = () => {
  $("#up").hidden = scrollY < 750;
  $("header").classList.toggle("scrolled", scrollY > 0);
};
new IntersectionObserver(
  (entries) => {
    if (entries[0].isIntersecting) more();
  },
  { rootMargin: "1100px" },
).observe($("#sentinel"));
appearance();
load();
function recheck() {
  if (viewer.open || document.hidden) return;
  const s = document.createElement("script");
  s.src = "library.js?t=" + Date.now();
  s.onload = () => {
    s.remove();
    if (!viewer.open && lastCheck !== window.library.checked) load();
  };
  s.onerror = () => s.remove();
  document.head.append(s);
}
if (!browseOnly) {
  setTimeout(recheck, 2500);
  setTimeout(recheck, 12000);
  setInterval(recheck, 60000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) recheck();
  });
}
