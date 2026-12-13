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

export async function loadDecks() {
  try {
    const all = await tx("readonly", s => s.getAll());
    state.decks = (all || []).sort((a, b) => a.title.localeCompare(b.title, "fr"));
  } catch {
    state.storageOk = false;
    state.decks = [];
  }
  const ids = new Set(state.decks.map(d => d.id));
  state.settings.selected = state.settings.selected.filter(id => ids.has(id));
}
export async function putDeck(deck) {
  if (state.storageOk) await tx("readwrite", s => s.put(deck));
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
