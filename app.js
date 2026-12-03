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

const APP_VERSION = '1.0.2';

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
  'jpg75.michels.world'
];

const FETCH_TIMEOUT_MS = 6000;
const DEFAULT_CONCURRENCY = 6;

// ---------- Persisted state ----------
const LS = {
  theme: 'michels-apps-theme',
  view: 'michels-apps-view',
  sort: 'michels-apps-sort',
  favorites: 'michels-apps-favorites',
  order: 'michels-apps-order',
  concurrency: 'michels-apps-concurrency'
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
let customOrder = loadJSON(LS.order, APP_SUBDOMAINS.slice());
// Merge in any subdomain not yet present in a stored custom order (new app added later)
APP_SUBDOMAINS.forEach((s) => { if (!customOrder.includes(s)) customOrder.push(s); });
customOrder = customOrder.filter((s) => APP_SUBDOMAINS.includes(s));

let currentView = localStorage.getItem(LS.view) || 'list';
let currentSort = localStorage.getItem(LS.sort) || 'name';
let searchQuery = '';
let concurrency = parseInt(localStorage.getItem(LS.concurrency)) || DEFAULT_CONCURRENCY;

// ---------- App data ----------
// status: 'loading' | 'ok' | 'offline'
const apps = new Map(APP_SUBDOMAINS.map((subdomain) => [subdomain, {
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
  customOrder = APP_SUBDOMAINS.slice();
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
}
viewToggle.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (btn) setView(btn.dataset.view);
});
setView(currentView);

// ---------- Version badge logic ----------
// 0.0.x -> Alpha · 0.x.x -> Beta · everything else -> plain version, no badge text
function versionBadge(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version || '');
  if (!m) return null;
  const [, major, minor] = m;
  if (major === '0' && minor === '0') return { text: `v${version} · Alpha`, cls: 'alpha' };
  if (major === '0') return { text: `v${version} · Beta`, cls: 'beta' };
  return { text: `v${version}`, cls: '' };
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
  } catch (err) {
    app.status = 'offline';
  } finally {
    clearTimeout(timer);
  }
  renderApp(subdomain);
}

async function loadAllMeta() {
  const queue = APP_SUBDOMAINS.slice();
  async function worker() {
    while (queue.length) {
      const subdomain = queue.shift();
      await fetchMeta(subdomain);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, APP_SUBDOMAINS.length) }, worker);
  await Promise.all(workers);
}

// ---------- Rendering ----------
const template = $('appCardTemplate');
const favoritesSection = $('favoritesSection');
const favoritesList = $('favoritesList');
const favoritesDropzone = $('favoritesDropzone');
const appsList = $('appsList');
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

  const icon = node.querySelector('.app-icon');
  if (app.icon) { icon.src = app.icon; icon.alt = app.name; }
  else { icon.removeAttribute('src'); icon.alt = ''; }

  node.querySelector('.app-name').textContent = app.name;
  node.querySelector('.app-tagline').textContent = app.status === 'loading' ? 'Lädt…' : (app.tagline || app.description || '');
  const desc = node.querySelector('.app-description');
  if (app.tagline && app.description) { desc.textContent = app.description; desc.title = app.description; desc.hidden = false; }
  else desc.hidden = true;

  // Tile view: description is collapsed behind an info button
  const infoBtn = node.querySelector('.app-info-btn');
  infoBtn.hidden = desc.hidden;
  infoBtn.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    const open = node.classList.toggle('show-desc');
    infoBtn.setAttribute('aria-expanded', String(open));
  });

  const vBadge = node.querySelector('.app-badge-version');
  const badge = versionBadge(app.version);
  if (badge) { vBadge.textContent = badge.text; vBadge.className = 'app-badge app-badge-version ' + badge.cls; vBadge.hidden = false; }
  else vBadge.hidden = true;

  node.querySelector('.app-badge-offline').hidden = app.status !== 'offline';

  wireDrag(node, subdomain);
  return node;
}

function renderApp(subdomain) {
  // Re-render just this one card in place, wherever it currently lives
  document.querySelectorAll(`[data-subdomain="${CSS.escape(subdomain)}"]`).forEach((old) => {
    const fresh = buildCard(subdomain);
    old.replaceWith(fresh);
  });
}

function render() {
  const visible = APP_SUBDOMAINS.filter((s) => matchesSearch(apps.get(s)));
  const favSubs = sortedSubdomains(visible.filter((s) => favorites.has(s)));
  const mainSubs = sortedSubdomains(visible.filter((s) => !favorites.has(s)));

  favoritesSection.hidden = favSubs.length === 0;
  favoritesList.innerHTML = '';
  favSubs.forEach((s) => favoritesList.appendChild(buildCard(s)));

  appsList.innerHTML = '';
  mainSubs.forEach((s) => appsList.appendChild(buildCard(s)));

  allAppsTitle.textContent = favSubs.length > 0 ? 'Alle Apps' : 'Apps';
  emptyHint.hidden = visible.length !== 0;
  $('appCount').textContent = APP_SUBDOMAINS.length;

  favoritesList.classList.toggle('view-tile', currentView === 'tile');
  appsList.classList.toggle('view-tile', currentView === 'tile');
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
    if (favorites.size === 0) favoritesDropzone.hidden = false;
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
wireZone(favoritesDropzone, true);
favoritesDropzone.addEventListener('dragenter', () => favoritesDropzone.classList.add('drag-over'));
favoritesDropzone.addEventListener('dragleave', () => favoritesDropzone.classList.remove('drag-over'));
favoritesDropzone.addEventListener('drop', () => favoritesDropzone.classList.remove('drag-over'));

// ---------- Boot ----------
$('versionFooter').textContent = APP_VERSION;
$('versionAbout').textContent = APP_VERSION;
render();
loadAllMeta();
