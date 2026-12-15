// Bibliothèque publique hébergée par le serveur : lecture pour tous, écriture avec le mot de passe admin.
const KEY = "cctl.admin"; // gardé pour l'onglet seulement (sessionStorage)

export const lib = { items: [], ok: false };
export const adminToken = () => { try { return sessionStorage.getItem(KEY) || ""; } catch { return ""; } };
export const setAdminToken = t => { try { t ? sessionStorage.setItem(KEY, t) : sessionStorage.removeItem(KEY); } catch { /* */ } };

async function call(url, opts = {}) {
  const r = await fetch(url, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Erreur ${r.status}`);
  return data;
}
const auth = () => ({ Authorization: "Bearer " + adminToken() });

export async function loadLibrary() {
  try { lib.items = await call("/api/library"); lib.ok = Array.isArray(lib.items); }
  catch { lib.items = []; lib.ok = false; }
  if (!lib.ok) lib.items = [];
}
export const fetchDeck = id => call("/api/library/" + encodeURIComponent(id));
export const checkAdmin = () => call("/api/admin/check", { headers: auth() });
export const publishDeck = deck => call("/api/library", { method: "POST", headers: { ...auth(), "Content-Type": "application/json" }, body: JSON.stringify(deck) });
export const unpublishDeck = id => call("/api/library/" + encodeURIComponent(id), { method: "DELETE", headers: auth() });
