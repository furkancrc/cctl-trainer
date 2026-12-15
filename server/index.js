// Serveur minimal sans dépendance : sert le site (dist/) et la bibliothèque de paquets publics.
// Lecture ouverte à tous ; ajout et suppression réservés au porteur du mot de passe ADMIN_TOKEN.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const DATA = path.resolve(process.env.DATA_DIR || "./data");
const TOKEN = process.env.ADMIN_TOKEN || "";
const PORT = +process.env.PORT || 80;
const MAX_BODY = 25 * 1024 * 1024;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2", ".png": "image/png", ".ico": "image/x-icon" };

const json = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };

/* Mot de passe : comparaison à temps constant, 10 échecs par minute et par adresse au maximum. */
const fails = new Map();
function isAdmin(req) {
  if (!TOKEN) return false;
  const ip = req.headers["x-forwarded-for"]?.split(",")[0].trim() || req.socket.remoteAddress;
  const f = fails.get(ip);
  if (f && f.n >= 10 && Date.now() - f.t < 60_000) return null; // trop d'essais
  const given = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const a = crypto.createHash("sha256").update(given).digest(), b = crypto.createHash("sha256").update(TOKEN).digest();
  const ok = crypto.timingSafeEqual(a, b);
  if (!ok) fails.set(ip, { n: (f && Date.now() - f.t < 60_000 ? f.n : 0) + 1, t: Date.now() }); else fails.delete(ip);
  return ok;
}
function guard(req, res) {
  const ok = isAdmin(req);
  if (ok === true) return true;
  json(res, ok === null ? 429 : 401, { error: ok === null ? "Trop d'essais, réessaie dans une minute." : TOKEN ? "Mot de passe incorrect." : "ADMIN_TOKEN n'est pas défini sur le serveur." });
  return false;
}

async function body(req) {
  const parts = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_BODY) throw Object.assign(new Error("Fichier trop gros (25 Mo max)."), { code: 413 }); parts.push(c); }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

const file = id => path.join(DATA, id + ".json");
async function list() {
  await fs.mkdir(DATA, { recursive: true });
  const out = [];
  for (const f of await fs.readdir(DATA)) {
    if (!f.endsWith(".json")) continue;
    try {
      const d = JSON.parse(await fs.readFile(path.join(DATA, f), "utf8"));
      out.push({ id: d.id, title: d.title, subject: d.subject || "", description: d.description || "", count: d.questions.length, addedAt: d.addedAt || 0 });
    } catch { /* fichier illisible ignoré */ }
  }
  return out.sort((a, b) => b.addedAt - a.addedAt);
}

async function api(req, res, url) {
  const m = url.pathname.match(/^\/api\/library(?:\/([^/]+))?$/);
  if (url.pathname === "/api/admin/check" && req.method === "GET") { if (guard(req, res)) json(res, 200, { ok: true }); return; }
  if (!m) return json(res, 404, { error: "Introuvable" });
  const id = m[1];
  if (!id && req.method === "GET") return json(res, 200, await list());
  if (id && !ID_RE.test(id)) return json(res, 400, { error: "Identifiant invalide" });
  if (id && req.method === "GET") {
    try { res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-cache" }); return res.end(await fs.readFile(file(id))); }
    catch { return json(res, 404, { error: "Paquet introuvable" }); }
  }
  if (!id && req.method === "POST") {
    if (!guard(req, res)) return;
    const deck = await body(req);
    if (!deck || !ID_RE.test(String(deck.id)) || !deck.title || !Array.isArray(deck.questions) || !deck.questions.length) return json(res, 400, { error: "Paquet invalide" });
    await fs.mkdir(DATA, { recursive: true });
    const tmp = file(deck.id) + ".tmp";
    await fs.writeFile(tmp, JSON.stringify({ ...deck, addedAt: Date.now() }));
    await fs.rename(tmp, file(deck.id));
    return json(res, 200, { ok: true, id: deck.id });
  }
  if (id && req.method === "DELETE") {
    if (!guard(req, res)) return;
    await fs.rm(file(id), { force: true });
    return json(res, 200, { ok: true });
  }
  json(res, 405, { error: "Méthode non autorisée" });
}

async function serve(req, res, url) {
  if (url.pathname === "/healthz") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("ok\n"); }
  let p = path.normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, "");
  let full = path.join(ROOT, p);
  if (!full.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  let data;
  try { data = await fs.readFile(full); }
  catch { full = path.join(ROOT, "index.html"); data = await fs.readFile(full); } // repli : une seule page
  const ext = path.extname(full);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": url.pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" });
  res.end(data);
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/api/")) await api(req, res, url); else await serve(req, res, url);
  } catch (e) {
    if (!res.headersSent) json(res, e.code === 413 ? 413 : e instanceof SyntaxError ? 400 : 500, { error: e.code === 413 ? e.message : e instanceof SyntaxError ? "JSON invalide" : "Erreur serveur" });
    else res.end();
  }
}).listen(PORT, () => console.log(`CCTL Trainer sur :${PORT}, données dans ${DATA}${TOKEN ? "" : " (ADMIN_TOKEN absent : ajout désactivé)"}`));
