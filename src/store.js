// Paquets dans IndexedDB (peuvent contenir des images), réglages et progression dans localStorage.
const DB = "cctl-trainer", STORE = "decks";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out && "result" in out ? out.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

function load(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } }

export const state = {
  decks: [],
  storageOk: true,
  settings: Object.assign({ size: 10, shuffle: true, shuffleOpts: true, strict: false, selected: [] }, load("cctl.settings.v1", {})),
  stats: load("cctl.stats.v1", {})
};

/* Conservation : 14 jours après la dernière visite. Chaque visite repousse l'échéance. */
export const KEEP_DAYS = 14;
const TTL = KEEP_DAYS * 864e5;

// Demande au navigateur de ne pas effacer ces données quand il manque de place.
export async function askPersist() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* non pris en charge */ }
}

export async function loadDecks() {
  try {
    const all = await tx("readonly", s => s.getAll());
    state.decks = (all || []).sort((a, b) => a.title.localeCompare(b.title, "fr"));
  } catch {
    state.storageOk = false;
    state.decks = [];
  }
  // Paquets inutilisés depuis plus de 14 jours : supprimés avec leur progression.
  const used = load("cctl.used.v1", {}), now = Date.now();
  for (const d of [...state.decks]) {
    if (used[d.id] && now - used[d.id] > TTL) { try { await deleteDeck(d.id); } catch { /* ignoré */ } delete used[d.id]; }
  }
  for (const d of state.decks) used[d.id] = now;
  for (const id of Object.keys(used)) if (!state.decks.some(d => d.id === id)) delete used[id];
  save("cctl.used.v1", used);
  const ids = new Set(state.decks.map(d => d.id));
  state.settings.selected = state.settings.selected.filter(id => ids.has(id));
}
export async function putDeck(deck) {
  if (state.storageOk) await tx("readwrite", s => s.put(deck));
  const used = load("cctl.used.v1", {}); used[deck.id] = Date.now(); save("cctl.used.v1", used);
  state.decks = state.decks.filter(d => d.id !== deck.id).concat(deck).sort((a, b) => a.title.localeCompare(b.title, "fr"));
}
export async function deleteDeck(id) {
  if (state.storageOk) await tx("readwrite", s => s.delete(id));
  state.decks = state.decks.filter(d => d.id !== id);
  state.settings.selected = state.settings.selected.filter(x => x !== id);
  for (const k of Object.keys(state.stats)) if (k.startsWith(id + "::")) delete state.stats[k];
  saveSettings(); saveStats();
}
export const saveSettings = () => save("cctl.settings.v1", state.settings);
export const saveStats = () => save("cctl.stats.v1", state.stats);

export function record(key, ok) {
  const s = state.stats[key] || { c: 0, w: 0, last: null, streak: 0 };
  if (ok) { s.c++; s.streak++; } else { s.w++; s.streak = 0; }
  s.last = ok;
  state.stats[key] = s;
  saveStats();
}
export function resetStats() { state.stats = {}; saveStats(); }
export const loadBest = k => load("cctl.best." + k, 0);
export const saveBest = (k, v) => save("cctl.best." + k, v);

/* Brouillon de la page « Ajouter un paquet » (réglages et fichier pas encore ajouté), gardé 14 jours. */
const DRAFT = "cctl.draft.v1";
export function loadDraft() {
  const d = load(DRAFT, null);
  if (!d || Date.now() - d.at > TTL) { try { localStorage.removeItem(DRAFT); } catch { /* */ } return {}; }
  return d.data || {};
}
export function saveDraft(patch) {
  const data = Object.assign(loadDraft(), patch);
  try { localStorage.setItem(DRAFT, JSON.stringify({ at: Date.now(), data })); }
  catch { // trop gros pour localStorage : on garde au moins les réglages
    delete data.sources;
    try { localStorage.setItem(DRAFT, JSON.stringify({ at: Date.now(), data })); } catch { /* */ }
  }
}

/* Révision ou examen blanc en cours, repris au retour (14 jours). */
const SESSION = "cctl.session.v1";
export function loadSession() {
  const d = load(SESSION, null);
  if (!d || Date.now() - d.at > TTL) { clearSession(); return null; }
  return d.data;
}
export const saveSession = data => save(SESSION, { at: Date.now(), data });
export function clearSession() { try { localStorage.removeItem(SESSION); } catch { /* */ } }
