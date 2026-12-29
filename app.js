'use strict';
/* =====================================================================
   Michels Apps — hub for all of Michel's small web apps.
   Each app lives on its own subdomain and stays fully independent:
   this hub only hardcodes the list of subdomains, and fetches every
   app's own meta.json live (CORS) for name, tagline, description,
   icon, version and tags. If an app can't be reached it's marked
   "Offline" and falls back to showing just its subdomain.
   ===================================================================== */

const $ = (id) => document.getElementById(id);

const APP_VERSION = '1.1.2';

// ---------- The only thing hardcoded per app: its subdomain ----------
// Pre-alpha apps are deliberately left out until they're ready.
const APP_SUBDOMAINS = [
  'first-steps.michels.world',
  'meme.michels.world',
  'zipit.michels.world',
  'videcutto.michels.world',
  'gifit.michels.world',
  'qr.michels.world',
  'json.michels.world',
  'scanager.michels.world',
  'cheese.michels.world',
  'listen.michels.world',
  'jpg75.michels.world',
  'icons.michels.world',
  'room.michels.world'
];
// Hidden apps: only shown after pressing Ctrl+Shift (press again to hide them)
const HIDDEN_SUBDOMAINS = [
  'unity.michels.world'
];
const ALL_SUBDOMAINS = [...APP_SUBDOMAINS, ...HIDDEN_SUBDOMAINS];

const FETCH_TIMEOUT_MS = 6000;
const DEFAULT_CONCURRENCY = 6;

// ---------- Persisted state ----------
const LS = {
  theme: 'michels-apps-theme',
  view: 'michels-apps-view',
  sort: 'michels-apps-sort',
  favorites: 'michels-apps-favorites',
  order: 'michels-apps-order',
  concurrency: 'michels-apps-concurrency',
  seenVersions: 'michels-apps-seen-versions'
};

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
}

let favorites = new Set(loadJSON(LS.favorites, []));
// Last version of each app the user has opened. An app whose live version
// differs from this gets an "update" marker until it's clicked.
let seenVersions = loadJSON(LS.seenVersions, {});
let customOrder = loadJSON(LS.order, ALL_SUBDOMAINS.slice());
// Merge in any subdomain not yet present in a stored custom order (new app added later)
ALL_SUBDOMAINS.forEach((s) => { if (!customOrder.includes(s)) customOrder.push(s); });
customOrder = customOrder.filter((s) => ALL_SUBDOMAINS.includes(s));

let currentView = localStorage.getItem(LS.view) || 'tile';
let currentSort = localStorage.getItem(LS.sort) || 'name';
let searchQuery = '';
let showHidden = false; // always off after a reload
let concurrency = parseInt(localStorage.getItem(LS.concurrency)) || DEFAULT_CONCURRENCY;

// ---------- App data ----------
// status: 'loading' | 'ok' | 'offline'
const apps = new Map(ALL_SUBDOMAINS.map((subdomain) => [subdomain, {
  subdomain, status: 'loading',
  name: subdomain, tagline: '', description: '', icon: '', version: '', tags: []
}]));

// ---------- Theme ----------
const root = document.documentElement;
function setTheme(t) {
  root.setAttribute('data-theme', t);
  localStorage.setItem(LS.theme, t);
  $('themeItem').textContent = t === 'dark' ? '☀ Light mode' : '☾ Dark mode';
}
setTheme(localStorage.getItem(LS.theme) || 'dark');
$('themeItem').addEventListener('click', () => {
  $('menu').style.display = 'none';
  setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
});

// ---------- Brand / home ----------
const brandHome = $('brandHome');
function goHome() { window.scrollTo({ top: 0, behavior: 'smooth' }); }
brandHome.addEventListener('click', goHome);
brandHome.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); }
});

// ---------- Fullscreen ----------
$('fullscreenBtn').addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.();
});

// ---------- ⋮ Menu ----------
const menuBtn = $('menuBtn');
const menu = $('menu');
menuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
});
document.addEventListener('click', () => { menu.style.display = 'none'; });
menu.querySelectorAll('button[data-act]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const act = btn.dataset.act;
    if (act === 'settings') { menu.style.display = 'none'; openSettings(); }
    if (act === 'about') { menu.style.display = 'none'; $('aboutModal').hidden = false; }
  });
});
document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => btn.closest('.modal-bg').hidden = true);
});
document.querySelectorAll('.modal-bg').forEach((bg) => {
  bg.addEventListener('click', (e) => { if (e.target === bg) bg.hidden = true; });
});

function openSettings() {
  $('setConcurrent').value = concurrency;
  $('settingsModal').hidden = false;
}
$('setConcurrent').addEventListener('change', () => {
  let v = parseInt($('setConcurrent').value) || DEFAULT_CONCURRENCY;
  v = Math.min(APP_SUBDOMAINS.length, Math.max(2, v));
  concurrency = v;
  $('setConcurrent').value = v;
  localStorage.setItem(LS.concurrency, String(v));
});
$('resetOrderBtn').addEventListener('click', () => {
  customOrder = ALL_SUBDOMAINS.slice();
  saveJSON(LS.order, customOrder);
  render();
});
$('resetFavoritesBtn').addEventListener('click', () => {
  favorites = new Set();
  saveJSON(LS.favorites, []);
  render();
});

// ---------- Search ----------
const searchInput = $('searchInput');
const searchClear = $('searchClear');
searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value.trim().toLowerCase();
  searchClear.style.display = searchQuery ? 'inline-flex' : 'none';
  render();
});
searchClear.addEventListener('click', () => {
  searchInput.value = '';
  searchQuery = '';
  searchClear.style.display = 'none';
  render();
  searchInput.focus();
});

// ---------- Sort ----------
const sortSelect = $('sortSelect');
sortSelect.value = currentSort;
sortSelect.addEventListener('change', () => {
  currentSort = sortSelect.value;
  localStorage.setItem(LS.sort, currentSort);
  render();
});

// ---------- View toggle ----------
const viewToggle = $('viewToggle');
function setView(v) {
  currentView = v;
  localStorage.setItem(LS.view, v);
  viewToggle.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  $('favoritesList').classList.toggle('view-tile', v === 'tile');
  $('appsList').classList.toggle('view-tile', v === 'tile');
  $('hiddenList').classList.toggle('view-tile', v === 'tile');
}
viewToggle.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (btn) setView(btn.dataset.view);
});
setView(currentView);

// ---------- Version stage logic ----------
// 0.0.x -> Alpha · 0.x.x -> Beta · everything else -> full release (no badge)
function versionStage(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version || '');
  if (!m) return null;
  const [, major, minor] = m;
  if (major === '0' && minor === '0') return { text: 'Alpha', cls: 'alpha' };
  if (major === '0') return { text: 'Beta', cls: 'beta' };
  return null;
}

// ---------- Seen versions ----------
function hasUpdate(app) {
  const seen = seenVersions[app.subdomain];
  return !!(app.version && seen && seen !== app.version);
}
function markSeen(subdomain) {
  const app = apps.get(subdomain);
  if (!app.version || seenVersions[subdomain] === app.version) return;
  seenVersions[subdomain] = app.version;
  saveJSON(LS.seenVersions, seenVersions);
  setTimeout(() => renderApp(subdomain), 0); // after the click has opened the app
}
function versionSortKey(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version || '');
  if (!m) return [0, 0, 0];
  return [parseInt(m[1]), parseInt(m[2]), parseInt(m[3])];
}
function compareVersions(a, b) {
  const ka = versionSortKey(a), kb = versionSortKey(b);
  for (let i = 0; i < 3; i++) { if (ka[i] !== kb[i]) return kb[i] - ka[i]; } // newest first
  return 0;
}

// ---------- Fetching each app's own meta.json ----------
async function fetchMeta(subdomain) {
  const app = apps.get(subdomain);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`https://${subdomain}/meta.json`, { mode: 'cors', signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    Object.assign(app, {
      status: 'ok',
      name: data.name || subdomain,
      tagline: data.tagline || '',
      description: data.description || '',
      icon: data.icon ? `https://${subdomain}${data.icon}` : '',
      version: data.version || '',
      tags: Array.isArray(data.tags) ? data.tags : []
    });
    // First time we see this app: remember its version silently (no marker)
    if (app.version && !(subdomain in seenVersions)) {
      seenVersions[subdomain] = app.version;
      saveJSON(LS.seenVersions, seenVersions);
    }
  } catch (err) {
    app.status = 'offline';
  } finally {
    clearTimeout(timer);
  }
  renderApp(subdomain);
}

async function loadAllMeta(subdomains) {
  const queue = subdomains.slice();
  async function worker() {
    while (queue.length) {
      const subdomain = queue.shift();
      await fetchMeta(subdomain);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, subdomains.length) }, worker);
  await Promise.all(workers);
}

// ---------- Rendering ----------
const template = $('appCardTemplate');
const favoritesSection = $('favoritesSection');
const favoritesList = $('favoritesList');
const favoritesDropzone = $('favoritesDropzone');
const appsList = $('appsList');
const hiddenSection = $('hiddenSection');
const hiddenList = $('hiddenList');
const emptyHint = $('emptyHint');
const allAppsTitle = $('allAppsTitle');

function matchesSearch(app) {
  if (!searchQuery) return true;
  const hay = `${app.name} ${app.tagline} ${app.description} ${(app.tags || []).join(' ')}`.toLowerCase();
  return hay.includes(searchQuery);
}

function sortedSubdomains(list) {
  const arr = list.slice();
  if (currentSort === 'name') {
    arr.sort((a, b) => apps.get(a).name.localeCompare(apps.get(b).name, undefined, { sensitivity: 'base' }));
  } else if (currentSort === 'version') {
    arr.sort((a, b) => compareVersions(apps.get(a).version, apps.get(b).version));
  } else { // custom
    arr.sort((a, b) => customOrder.indexOf(a) - customOrder.indexOf(b));
  }
  return arr;
}

function buildCard(subdomain) {
  const app = apps.get(subdomain);
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.subdomain = subdomain;

  const favBtn = node.querySelector('.app-fav-btn');
  const isFav = favorites.has(subdomain);
  favBtn.classList.toggle('is-fav', isFav);
  favBtn.textContent = isFav ? '★' : '☆';
  favBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(subdomain); });

  const link = node.querySelector('.app-card-link');
  link.href = `https://${subdomain}/`;
  link.addEventListener('click', () => markSeen(subdomain));
  link.addEventListener('auxclick', (e) => { if (e.button === 1) markSeen(subdomain); });

  const icon = node.querySelector('.app-icon');
  if (app.icon) { icon.src = app.icon; icon.alt = app.name; }
  else { icon.removeAttribute('src'); icon.alt = ''; }

  node.querySelector('.app-name').textContent = app.name;
  node.querySelector('.app-tagline').textContent = app.status === 'loading' ? 'Lädt…' : (app.tagline || app.description || '');
  const desc = node.querySelector('.app-description');
  if (app.tagline && app.description) { desc.textContent = app.description; desc.title = app.description; desc.hidden = false; }
  else desc.hidden = true;

  const update = hasUpdate(app);
  node.querySelector('.app-update-dot').hidden = !update;
  node.classList.toggle('has-update', update);

  // Info button opens the shared popover (version, description)
  const infoBtn = node.querySelector('.app-info-btn');
  infoBtn.hidden = app.status !== 'ok';
  infoBtn.setAttribute('aria-expanded', String(infoOpenFor === subdomain));
  infoBtn.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (infoOpenFor === subdomain) closeInfo(); else openInfo(subdomain, infoBtn);
  });

  // Status badges: only Alpha / Beta / Offline (full releases show none)
  const sBadge = node.querySelector('.app-badge-status');
  const stage = app.status === 'ok' ? versionStage(app.version) : null;
  if (stage) { sBadge.textContent = stage.text; sBadge.className = 'app-badge app-badge-status ' + stage.cls; sBadge.hidden = false; }
  else sBadge.hidden = true;
  const offline = app.status === 'offline';
  node.querySelector('.app-badge-offline').hidden = !offline;
  node.querySelector('.app-badges').hidden = !stage && !offline;

  wireDrag(node, subdomain);
  return node;
}

function renderApp(subdomain) {
  // Re-render just this one card in place, wherever it currently lives
  document.querySelectorAll(`[data-subdomain="${CSS.escape(subdomain)}"]`).forEach((old) => {
    const fresh = buildCard(subdomain);
    old.replaceWith(fresh);
  });
  if (infoOpenFor === subdomain) {
    const btn = document.querySelector(`[data-subdomain="${CSS.escape(subdomain)}"] .app-info-btn`);
    if (btn && !btn.hidden) openInfo(subdomain, btn); else closeInfo();
  }
}

// ---------- Info popover ----------
const infoPopover = $('infoPopover');
let infoOpenFor = null;

function openInfo(subdomain, anchor) {
  const app = apps.get(subdomain);
  document.querySelectorAll('.app-info-btn[aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  infoOpenFor = subdomain;
  anchor.setAttribute('aria-expanded', 'true');

  infoPopover.querySelector('.ip-name').textContent = app.name;
  const stage = versionStage(app.version);
  infoPopover.querySelector('.ip-version').textContent = app.version
    ? `Version ${app.version}${stage ? ' · ' + stage.text : ''}` : 'Version unbekannt';
  const upd = infoPopover.querySelector('.ip-update');
  if (hasUpdate(app)) { upd.textContent = `Neu seit deinem letzten Besuch (vorher ${seenVersions[subdomain]})`; upd.hidden = false; }
  else upd.hidden = true;
  const tag = infoPopover.querySelector('.ip-tagline');
  tag.textContent = app.tagline; tag.hidden = !app.tagline;
  const desc = infoPopover.querySelector('.ip-desc');
  desc.textContent = app.description; desc.hidden = !app.description;

  infoPopover.hidden = false;
  positionInfo(anchor);
}

function positionInfo(anchor) {
  const margin = 12;
  const r = anchor.getBoundingClientRect();
  const w = infoPopover.offsetWidth, h = infoPopover.offsetHeight;
  let left = Math.min(Math.max(margin, r.left), window.innerWidth - w - margin);
  let top = r.bottom + 6;
  if (top + h > window.innerHeight - margin && r.top - h - 6 > margin) top = r.top - h - 6;
  infoPopover.style.left = `${left + window.scrollX}px`;
  infoPopover.style.top = `${top + window.scrollY}px`;
}

function closeInfo() {
  if (!infoOpenFor) return;
  document.querySelectorAll('.app-info-btn[aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  infoOpenFor = null;
  infoPopover.hidden = true;
}
infoPopover.querySelector('.ip-close').addEventListener('click', closeInfo);
infoPopover.addEventListener('click', (e) => e.stopPropagation());
document.addEventListener('click', closeInfo);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeInfo(); });
window.addEventListener('resize', closeInfo);

function render() {
  closeInfo();
  const shown = showHidden ? ALL_SUBDOMAINS : APP_SUBDOMAINS;
  const visible = shown.filter((s) => matchesSearch(apps.get(s)));
  const favSubs = sortedSubdomains(visible.filter((s) => favorites.has(s)));
  const others = sortedSubdomains(visible.filter((s) => !favorites.has(s)));
  const mainSubs = others.filter((s) => !HIDDEN_SUBDOMAINS.includes(s));
  const hiddenSubs = others.filter((s) => HIDDEN_SUBDOMAINS.includes(s));

  favoritesSection.hidden = favSubs.length === 0;
  favoritesList.innerHTML = '';
  favSubs.forEach((s) => favoritesList.appendChild(buildCard(s)));

  appsList.innerHTML = '';
  mainSubs.forEach((s) => appsList.appendChild(buildCard(s)));

  hiddenSection.hidden = hiddenSubs.length === 0;
  hiddenList.innerHTML = '';
  hiddenSubs.forEach((s) => hiddenList.appendChild(buildCard(s)));

  allAppsTitle.textContent = favSubs.length > 0 ? 'Alle Apps' : 'Apps';
  emptyHint.hidden = visible.length !== 0;
  $('appCount').textContent = shown.length;

  favoritesList.classList.toggle('view-tile', currentView === 'tile');
  appsList.classList.toggle('view-tile', currentView === 'tile');
  hiddenList.classList.toggle('view-tile', currentView === 'tile');
}

function toggleFavorite(subdomain) {
  if (favorites.has(subdomain)) favorites.delete(subdomain); else favorites.add(subdomain);
  saveJSON(LS.favorites, Array.from(favorites));
  render();
}

// ---------- Drag & drop: reorder (custom sort) + move in/out of favorites ----------
let draggingSubdomain = null;

function wireDrag(node, subdomain) {
  node.addEventListener('dragstart', (e) => {
    draggingSubdomain = subdomain;
    node.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', subdomain);
    if (favoritesSection.hidden) favoritesDropzone.hidden = false;
  });
  node.addEventListener('dragend', () => {
    node.classList.remove('dragging');
    draggingSubdomain = null;
    favoritesDropzone.hidden = true;
    document.querySelectorAll('.drag-over-before, .drag-over-after').forEach((n) => n.classList.remove('drag-over-before', 'drag-over-after'));
  });
  node.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (!draggingSubdomain || draggingSubdomain === subdomain) return;
    const rect = node.getBoundingClientRect();
    const before = (e.clientX - rect.left) < rect.width / 2 && (e.clientY - rect.top) < rect.height / 2;
    node.classList.toggle('drag-over-before', before);
    node.classList.toggle('drag-over-after', !before);
  });
  node.addEventListener('dragleave', () => {
    node.classList.remove('drag-over-before', 'drag-over-after');
  });
  node.addEventListener('drop', (e) => {
    e.preventDefault();
    node.classList.remove('drag-over-before', 'drag-over-after');
    if (!draggingSubdomain || draggingSubdomain === subdomain) return;
    handleDrop(draggingSubdomain, subdomain);
  });
}

function reorderCustom(dragged, target, before) {
  customOrder = customOrder.filter((s) => s !== dragged);
  let idx = customOrder.indexOf(target);
  if (!before) idx += 1;
  customOrder.splice(idx, 0, dragged);
  saveJSON(LS.order, customOrder);
}

function handleDrop(dragged, target) {
  const draggedIsFav = favorites.has(dragged);
  const targetIsFav = favorites.has(target);
  if (draggedIsFav !== targetIsFav) {
    if (targetIsFav) favorites.add(dragged); else favorites.delete(dragged);
    saveJSON(LS.favorites, Array.from(favorites));
  }
  if (currentSort === 'custom') {
    const rect = document.querySelector(`[data-subdomain="${CSS.escape(target)}"]`)?.getBoundingClientRect();
    reorderCustom(dragged, target, true);
  } else {
    sortSelect.value = 'custom';
    currentSort = 'custom';
    localStorage.setItem(LS.sort, 'custom');
    reorderCustom(dragged, target, true);
  }
  render();
}

// Drop zones: the section containers themselves (for dropping into an empty
// favorites area, or appending to the end of a list)
function wireZone(el, isFavoritesZone) {
  el.addEventListener('dragover', (e) => {
    if (!draggingSubdomain) return;
    e.preventDefault();
    el.classList.add('drag-over-zone');
  });
  el.addEventListener('dragleave', () => el.classList.remove('drag-over-zone'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('drag-over-zone');
    if (!draggingSubdomain || e.target !== el) return; // only when dropped on empty space, not on a card (handled above)
    if (isFavoritesZone) favorites.add(draggingSubdomain); else favorites.delete(draggingSubdomain);
    saveJSON(LS.favorites, Array.from(favorites));
    render();
  });
}
wireZone(favoritesList, true);
wireZone(appsList, false);
wireZone(hiddenList, false);
wireZone(favoritesDropzone, true);
favoritesDropzone.addEventListener('dragenter', () => favoritesDropzone.classList.add('drag-over'));
favoritesDropzone.addEventListener('dragleave', () => favoritesDropzone.classList.remove('drag-over'));
favoritesDropzone.addEventListener('drop', () => favoritesDropzone.classList.remove('drag-over'));

// ---------- Hidden apps (Ctrl+Shift) ----------
// Toggles when the keys are released without any other key or click in
// between, so shortcuts like Ctrl+Shift+R don't trigger it.
let hiddenChord = false;
let hiddenLoaded = false;
document.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  hiddenChord = (e.key === 'Control' || e.key === 'Shift') && e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey;
});
document.addEventListener('keyup', (e) => {
  if (!hiddenChord || (e.key !== 'Control' && e.key !== 'Shift')) return;
  hiddenChord = false;
  showHidden = !showHidden;
  render();
  if (showHidden && !hiddenLoaded) { hiddenLoaded = true; loadAllMeta(HIDDEN_SUBDOMAINS); }
});
document.addEventListener('pointerdown', () => { hiddenChord = false; });
window.addEventListener('blur', () => { hiddenChord = false; });

// ---------- Boot ----------
$('versionFooter').textContent = APP_VERSION;
$('versionAbout').textContent = APP_VERSION;
render();
loadAllMeta(APP_SUBDOMAINS);
