import "./style.css";
import { state, loadDecks, putDeck, deleteDeck, saveSettings, record, resetStats, loadBest, saveBest, askPersist, loadDraft, saveDraft, KEEP_DAYS, loadSession, saveSession, clearSession } from "./store.js";
import { parseText, splitDecks, mergeParts, normalizeDeck, exportDeck } from "./format.js";
import { rich, esc, img, line } from "./render.js";
import { lib, loadLibrary, fetchDeck, adminToken, setAdminToken, checkAdmin, publishDeck, unpublishDeck } from "./library.js";
import { EXAMPLE_DECK, SOURCES, BLOCK_SIZE, buildPrompt } from "./content.js";

const $app = document.getElementById("app");
const L = "ABCDEFGH";
const S = state.settings;

/* ---------- utilitaires ---------- */
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const chunk = (a, n) => { const r = []; for (let i = 0; i < a.length; i += n) r.push(a.slice(i, i + n)); return r; };
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const plural = (n, w) => `${n} ${w}${n > 1 ? "s" : ""}`;
const keyOf = c => `${c.deckId}::${c.id}`;
const stat = c => state.stats[keyOf(c)];

/** Cartes d'un ensemble de paquets, chaque carte garde son paquet d'origine. */
function cardsOf(deckIds) {
  return state.decks.filter(d => deckIds.includes(d.id))
    .flatMap(d => d.questions.map(q => ({ ...q, deckId: d.id, deckTitle: d.title })));
}
const selectedCards = () => cardsOf(S.selected);
const weakCards = cards => cards.filter(c => { const s = stat(c); return s && (s.last === false || (s.w > 0 && s.streak < 2)); });

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status");
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
function download(name, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); btn.textContent = "Copié"; }
  catch { btn.textContent = "Sélectionne et copie (Ctrl+C)"; }
  setTimeout(() => (btn.textContent = btn.dataset.label), 2000);
}

/* ---------- clavier ---------- */
let keyHandler = null;
document.addEventListener("keydown", e => {
  if (!keyHandler || e.ctrlKey || e.metaKey || e.altKey) return;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  keyHandler(e);
});
const optionKey = e => { const k = e.key.toLowerCase(); const i = "12345678".indexOf(k); return i >= 0 ? i : "abcdefgh".indexOf(k); };

/* ---------- navigation ---------- */
let timerId = null;
function stopAll() { if (timerId) clearInterval(timerId); timerId = null; keyHandler = null; }

function nav(active) {
  const link = (h, label, cls = "") => `<a href="#${h}" class="${cls} ${active === h ? "on" : ""}">${label}</a>`;
  return `<header class="topbar">
    <a href="#" class="brand" aria-label="CCTL Trainer, accueil"><svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" fill="currentColor"/><path d="M22.4 10.2A8.6 8.6 0 1 0 22.4 21.8" fill="none" stroke="var(--bg)" stroke-width="3.4"/><circle cx="20" cy="16" r="2.6" fill="var(--bg)"/></svg><span class="word">CCTL<i>—</i>Trainer</span><span class="logo" aria-hidden="true">(QCM)</span></a>
    <nav>${link("", "Mes paquets")}${link("ajouter", "Ajouter un paquet +", "cta")}<button class="theme" id="theme" aria-label="Passer en mode ${document.documentElement.dataset.theme === "dark" ? "clair" : "sombre"}" title="Mode clair / sombre"></button></nav>
  </header>`;
}
function route() {
  stopAll();
  const h = location.hash.replace(/^#\/?/, "");
  if (["ajouter", "importer", "generer"].includes(h)) viewAdd();
  else if (h === "admin") viewAdmin();
  else viewHome();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
/* Thème : sombre par défaut, le choix est gardé dans ce navigateur. */
document.addEventListener("click", e => {
  const b = e.target.closest("#theme");
  if (!b) return;
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("cctl-theme", t); } catch {}
  b.setAttribute("aria-label", `Passer en mode ${t === "dark" ? "clair" : "sombre"}`);
  document.querySelector('meta[name="theme-color"]').content = t === "dark" ? "#0c0c0c" : "#ecebe7";
});

/* ---------- catalogue public (paquets mis en ligne par l'admin) ---------- */
function catalogueHTML() {
  if (!lib.items.length) return "";
  const row = c => {
    const have = state.decks.some(d => d.id === c.id);
    return `<li class="deckrow cat">
      <div class="dinfo"><span class="dtitle">${esc(c.title)}</span>
        <span class="dmeta">${c.subject ? esc(c.subject) + " · " : ""}${plural(c.count, "question")}</span>
        ${c.description ? `<span class="muted cdesc">${esc(c.description)}</span>` : ""}</div>
      <div class="dact"><button class="btn small ${have ? "" : "primary"}" data-take="${esc(c.id)}">${have ? "Mettre à jour" : "Ajouter à mes paquets"}</button></div>
    </li>`;
  };
  return `<section class="block">
    <div class="shead"><h2>Catalogue</h2><span class="count">(${String(lib.items.length).padStart(2, "0")})</span><span class="spacer"></span><span class="muted">Paquets prêts à réviser</span></div>
    <ul class="decks">${lib.items.map(row).join("")}</ul>
  </section>`;
}
function bindCatalogue(redraw) {
  $app.querySelectorAll("[data-take]").forEach(b => b.onclick = async () => {
    b.disabled = true; b.textContent = "Ajout…";
    try {
      const { deck } = normalizeDeck(await fetchDeck(b.dataset.take));
      await putDeck(deck);
      S.selected = [...new Set(S.selected.concat(deck.id))]; saveSettings();
      toast("Paquet ajouté"); redraw();
    } catch (e) { b.disabled = false; b.textContent = "Réessayer"; toast(e.message || "Échec de l'ajout"); }
  });
}

/* ---------- espace admin : mise en ligne des paquets (mot de passe côté serveur) ---------- */
async function viewAdmin() {
  const draw = async (msg = "") => {
    await loadLibrary();
    const logged = adminToken();
    $app.innerHTML = nav("admin") + `
    <section class="block"><h1 class="h1s">Admin</h1><p class="lead">Les paquets mis en ligne ici apparaissent dans le catalogue de tous les visiteurs.</p></section>
    ${msg ? `<div class="fb ko" role="alert"><span>${esc(msg)}</span></div>` : ""}
    ${logged ? `
    <section class="block wstep">
      <div class="whead"><span class="wnum">(01)</span><h2>Mettre en ligne</h2></div>
      <label class="drop big" id="adrop" for="afile"><b>Dépose ici tes fichiers .json</b><span>ou clique pour les choisir</span>
        <input type="file" id="afile" accept=".json,application/json,.txt" multiple hidden></label>
      <div id="areport"></div>
    </section>
    <section class="block">
      <div class="shead"><h2>En ligne</h2><span class="count">(${String(lib.items.length).padStart(2, "0")})</span><span class="spacer"></span><button class="btn small ghost" id="logout">Se déconnecter</button></div>
      ${lib.items.length ? `<ul class="decks">${lib.items.map(c => `<li class="deckrow cat"><div class="dinfo"><span class="dtitle">${esc(c.title)}</span><span class="dmeta">${c.subject ? esc(c.subject) + " · " : ""}${plural(c.count, "question")}</span></div>
        <div class="dact"><button class="btn small danger" data-unpub="${esc(c.id)}">Retirer</button></div></li>`).join("")}</ul>` : `<p class="muted">Rien en ligne pour l'instant.</p>`}
    </section>` : `
    <form class="block wstep" id="alogin">
      <div class="whead"><span class="wnum">(00)</span><h2>Connexion</h2></div>
      <label class="field"><span>Mot de passe admin</span><input type="password" id="apw" autocomplete="current-password" required></label>
      <div class="actions"><button class="btn primary" type="submit">Entrer</button></div>
    </form>`}`;

    if (!logged) {
      document.getElementById("alogin").onsubmit = async e => {
        e.preventDefault();
        setAdminToken(document.getElementById("apw").value);
        try { await checkAdmin(); draw(); } catch (err) { setAdminToken(""); draw(err.message); }
      };
      return;
    }
    document.getElementById("logout").onclick = () => { setAdminToken(""); draw(); };
    $app.querySelectorAll("[data-unpub]").forEach(b => b.onclick = async () => {
      if (!confirm("Retirer ce paquet du catalogue ?")) return;
      try { await unpublishDeck(b.dataset.unpub); toast("Paquet retiré"); draw(); } catch (e) { toast(e.message); }
    });
    const report = document.getElementById("areport");
    const upload = async files => {
      let html = "";
      const items = [];
      for (const f of files) {
        try {
          const parsed = parseText(await f.text());
          splitDecks(parsed).forEach(raw => items.push({ raw, file: f.name }));
        } catch (e) { html += `<div class="fb ko"><b>${esc(f.name)}</b><span>${esc(e.message)}</span></div>`; }
      }
      let done = 0;
      for (const { raw, note, file } of mergeParts(items.map(i => ({ ...i, name: i.file })))) {
        const { deck, errors } = normalizeDeck(raw, (file || "").replace(/\.json$/i, ""));
        if (!deck) { html += `<div class="fb ko"><b>${esc(file)}</b><ul>${errors.slice(0, 8).map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`; continue; }
        try { await publishDeck(deck); done++; html += `<div class="fb ok"><b>${esc(deck.title)}</b><span>${plural(deck.questions.length, "question")} en ligne</span></div>`; }
        catch (e) { if (/mot de passe/i.test(e.message)) { setAdminToken(""); return draw(e.message); } html += `<div class="fb ko"><b>${esc(deck.title)}</b><span>${esc(e.message)}</span></div>`; }
      }
      report.innerHTML = html;
      if (done) { await loadLibrary(); toast(`${plural(done, "paquet")} en ligne`); setTimeout(() => draw(), 900); }
    };
    document.getElementById("afile").onchange = e => upload([...e.target.files]);
    const zone = document.getElementById("adrop");
    zone.ondragover = e => { e.preventDefault(); zone.classList.add("over"); };
    zone.ondragleave = () => zone.classList.remove("over");
    zone.ondrop = e => { e.preventDefault(); zone.classList.remove("over"); upload([...e.dataTransfer.files]); };
  };
  draw();
}

/* ---------- accueil ---------- */
function viewHome() {
  const decks = state.decks;
  if (!decks.length) {
    $app.innerHTML = nav("") + `
    <section class="hero">
      <span class="eyebrow">Entraînement aux CCTL</span>
      <h1>Révise tes CCTL jusqu'à tout avoir juste</h1>
      <p class="lead">Ta copie corrigée devient un paquet de questions, en français même si elle est en anglais.</p>
      <div class="actions">
        <a class="btn primary big" href="#ajouter">Ajouter mon premier CCTL</a>
        <button class="btn ghost" id="example">Essayer avec un paquet d'exemple</button>
      </div>
    </section>
    <ol class="steps">
      <li><b>Choisis ton document</b><span>CCTL, prosits ou cours.</span></li>
      <li><b>Envoie-le à Claude</b><span>Le prompt est copié pour toi.</span></li>
      <li><b>Dépose son fichier</b><span>Et c'est prêt à réviser.</span></li>
    </ol>
    ${catalogueHTML()}
    ${state.storageOk ? "" : `<p class="fb ko">Ce navigateur bloque le stockage local : les paquets importés seront perdus en fermant la page.</p>`}`;
    document.getElementById("example").onclick = importExample;
    bindCatalogue(viewHome);
    return;
  }

  const sel = new Set(S.selected);
  const cards = selectedCards();
  const weak = weakCards(cards);
  const nb = Math.ceil(cards.length / S.size) || 0;
  const row = d => {
    const dc = cardsOf([d.id]);
    const g = dc.filter(c => stat(c)?.last === true).length, r = dc.filter(c => stat(c)?.last === false).length;
    return `<li class="deckrow ${sel.has(d.id) ? "on" : ""}">
      <label class="pick"><input type="checkbox" data-pick="${esc(d.id)}" ${sel.has(d.id) ? "checked" : ""} aria-label="Sélectionner ${esc(d.title)}"></label>
      <div class="dinfo">
        <span class="dtitle">${esc(d.title)}</span>
        <span class="dmeta">${d.subject ? esc(d.subject) + " · " : ""}${plural(d.questions.length, "question")} · ${g} acquise${g > 1 ? "s" : ""} · ${r} à revoir</span>
        <span class="bar"><i class="g" style="width:${g / dc.length * 100}%"></i><i class="r" style="width:${r / dc.length * 100}%"></i></span>
      </div>
      <div class="dact">
        <button class="btn small" data-export="${esc(d.id)}">Exporter</button>
        <button class="btn small danger" data-del="${esc(d.id)}">Supprimer</button>
      </div>
      <div class="confirm" data-confirm="${esc(d.id)}" hidden>Supprimer « ${esc(d.title)} » et sa progression ?
        <button class="btn small danger" data-del-yes="${esc(d.id)}">Supprimer</button><button class="btn small ghost" data-del-no="${esc(d.id)}">Annuler</button></div>
    </li>`;
  };
  const mode = (id, ic, title, desc, go, off) =>
    `<button class="mode" data-mode="${id}" ${off ? "disabled" : ""}><span class="ic">${ic}</span><span class="mtxt"><b>${title}</b><span>${desc}</span></span><span class="go">${go}</span></button>`;
  const selTitle = sel.size === 0 ? "Aucun paquet sélectionné" : sel.size === 1 ? state.decks.find(d => sel.has(d.id)).title : `Mixte · ${sel.size} paquets`;

  const sess = sessionInfo();
  $app.innerHTML = nav("") + (sess ? `
  <section class="resume">
    <div class="rtxt"><span class="eyebrow">En cours</span><b>${esc(sess)}</b></div>
    <span class="spacer"></span>
    <button class="btn ghost" id="drop-sess">Abandonner</button>
    <button class="btn primary big" id="resume">Reprendre</button>
  </section>` : "") + `
  <section class="block">
    <div class="shead"><h2>Mes paquets</h2><span class="count">(${String(decks.length).padStart(2, "0")})</span><span class="spacer"></span>
      <button class="btn small ghost" id="all">${sel.size === decks.length ? "Tout désélectionner" : "Tout sélectionner"}</button>
      <a class="btn small" href="#ajouter">Ajouter un paquet +</a></div>
        <ul class="decks">${decks.map(row).join("")}</ul>
  </section>
  ${catalogueHTML()}
  <section class="block">
    <div class="shead"><h2>S'entraîner</h2><span class="count">(${String(cards.length).padStart(2, "0")})</span><span class="spacer"></span><span class="chip">${esc(selTitle)} · ${plural(cards.length, "question")}</span></div>
    <div class="modes">
      ${mode("learn", S.size, "Apprendre par paquets", `Paquets de ${S.size}. Une carte ratée repart en fin de paquet jusqu'à ce qu'elle soit juste.`, plural(nb, "paquet"), !cards.length)}
      ${mode("cards", "⇄", "Cartes recto verso", "Lis, retourne la carte, et dis-toi honnêtement si tu savais.", plural(nb, "paquet"), !cards.length)}
      ${mode("weak", "!", "Mes points faibles", "Uniquement les cartes ratées récemment ou pas encore solides.", plural(weak.length, "carte"), !weak.length)}
      ${mode("exam", "/20", "Examen blanc", "Tout d'affilée, sans correction avant la fin. Note sur 20 et copie corrigée.", plural(cards.length, "question"), !cards.length)}
      ${mode("sprint", "5:00", "Sprint chrono", "5 minutes pour enchaîner un maximum de bonnes réponses.", "300 s", !cards.length)}
    </div>
  </section>
  <fieldset class="settings">
    <legend>Réglages</legend>
    <span class="row"><span class="muted">Taille des paquets</span>
      <span class="seg">${[5, 10, 15, 20].map(n => `<button data-size="${n}" aria-pressed="${S.size === n}">${n}</button>`).join("")}</span></span>
    <label class="chk"><input type="checkbox" id="o-shuffle" ${S.shuffle ? "checked" : ""}> Questions mélangées</label>
    <label class="chk"><input type="checkbox" id="o-opts" ${S.shuffleOpts ? "checked" : ""}> Propositions mélangées</label>
    <label class="chk"><input type="checkbox" id="o-strict" ${S.strict ? "checked" : ""}> Carte ratée : 2 bonnes réponses d'affilée</label>
  </fieldset>
  <div class="foot"><span>Tes paquets restent ${KEEP_DAYS} jours dans ce navigateur après ta dernière visite.</span>
    <button class="btn small ghost" id="reset">Remettre la progression à zéro</button></div>
  <div class="fb ko" id="reset-box" hidden><span>Effacer la progression de tous les paquets ? Les paquets sont conservés.</span>
    <div class="actions"><button class="btn small danger" id="reset-yes">Effacer</button><button class="btn small ghost" id="reset-no">Annuler</button></div></div>`;

  bindCatalogue(viewHome);
  $app.querySelectorAll("[data-pick]").forEach(c => c.onchange = () => {
    const id = c.dataset.pick;
    S.selected = c.checked ? [...new Set(S.selected.concat(id))] : S.selected.filter(x => x !== id);
    saveSettings(); viewHome();
  });
  document.getElementById("all").onclick = () => { S.selected = sel.size === decks.length ? [] : decks.map(d => d.id); saveSettings(); viewHome(); };
  $app.querySelectorAll("[data-export]").forEach(b => b.onclick = () => {
    const d = state.decks.find(x => x.id === b.dataset.export);
    download(`${d.id}.json`, exportDeck(d));
  });
  $app.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { $app.querySelector(`[data-confirm="${CSS.escape(b.dataset.del)}"]`).hidden = false; });
  $app.querySelectorAll("[data-del-no]").forEach(b => b.onclick = () => { $app.querySelector(`[data-confirm="${CSS.escape(b.dataset.delNo)}"]`).hidden = true; });
  $app.querySelectorAll("[data-del-yes]").forEach(b => b.onclick = async () => { await deleteDeck(b.dataset.delYes); toast("Paquet supprimé"); viewHome(); });
  $app.querySelectorAll("[data-size]").forEach(b => b.onclick = () => { S.size = +b.dataset.size; saveSettings(); viewHome(); });
  const bind = (id, k) => document.getElementById(id).onchange = e => { S[k] = e.target.checked; saveSettings(); };
  bind("o-shuffle", "shuffle"); bind("o-opts", "shuffleOpts"); bind("o-strict", "strict");
  document.getElementById("reset").onclick = () => (document.getElementById("reset-box").hidden = false);
  document.getElementById("reset-no").onclick = () => (document.getElementById("reset-box").hidden = true);
  document.getElementById("reset-yes").onclick = () => { resetStats(); toast("Progression effacée"); viewHome(); };
  if (sess) {
    document.getElementById("resume").onclick = resumeSession;
    document.getElementById("drop-sess").onclick = () => { clearSession(); viewHome(); };
  }
  $app.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => {
    const m = b.dataset.mode;
    if (m === "learn") startLearn(cards, "quiz", "Apprendre par paquets");
    if (m === "cards") startLearn(cards, "cards", "Cartes recto verso");
    if (m === "weak") startLearn(weak, "quiz", "Points faibles");
    if (m === "exam") startExam(cards);
    if (m === "sprint") startSprint(cards);
  });
}

async function importExample() {
  const { deck } = normalizeDeck(EXAMPLE_DECK);
  await putDeck(deck);
  S.selected = [...new Set(S.selected.concat(deck.id))]; saveSettings();
  toast("Paquet d'exemple ajouté");
  location.hash = ""; viewHome();
}

/* ---------- ajouter un paquet : 3 étapes sur une seule page ---------- */
const CLAUDE_WEB = "https://claude.ai/new";
const CLAUDE_APP = "claude://claude.ai/new"; // lien « Nouvelle conversation » de l'app Claude (Windows, macOS)

/**
 * Ouvre l'app Claude si elle est installée, sinon claude.ai dans un nouvel onglet.
 * Un site ne peut pas savoir si l'app est installée : on lance le lien claude:// et,
 * si la page n'a pas perdu le focus au bout d'un moment, on ouvre la version web.
 */
function openClaude(done) {
  const web = () => { const w = window.open(CLAUDE_WEB, "_blank"); if (w) w.opener = null; done(w ? "web" : "blocked"); };
  if (matchMedia("(pointer: coarse)").matches) return web(); // téléphone : le lien web ouvre l'app s'il y en a une
  let left = false;
  const mark = () => { left = true; };
  window.addEventListener("blur", mark);
  document.addEventListener("visibilitychange", mark);
  const a = document.createElement("a");
  a.href = CLAUDE_APP; a.style.display = "none";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => {
    window.removeEventListener("blur", mark);
    document.removeEventListener("visibilitychange", mark);
    left ? done("app") : web();
  }, 1500);
}
const KINDS = {
  copie: { icon: "✓", what: "ta copie de CCTL corrigée", attach: "ton PDF de CCTL" },
  prosit: { icon: "P", what: "tes prosits retour", attach: "tes prosits retour" },
  cours: { icon: "C", what: "ton cours ou tes notes", attach: "ton cours" },
  texte: { icon: "T", what: "des questions en texte", attach: "rien, colle tes questions dans le prompt" }
};

function viewAdd() {
  const draft = loadDraft();
  const st = Object.assign({ source: "copie", count: 100, extra: 0, title: "" }, draft.st);
  if (!SOURCES[st.source]) st.source = "copie";
  $app.innerHTML = nav("ajouter") + `
  <section class="block">
    <h1 class="h1s">Ajouter un paquet</h1>
    <p class="lead">Quelques minutes, trois étapes.</p>
  </section>
  <ol class="wizard">
    <li class="wstep">
      <div class="whead"><span class="wnum">(01)</span><h2>Qu'est-ce que tu as&nbsp;?</h2></div>
      <div class="sources" role="radiogroup" aria-label="Ce que tu donnes à Claude">
        ${Object.entries(SOURCES).map(([k, s]) => `<button role="radio" class="source" data-src="${k}" aria-checked="${k === st.source}"><b>${s.label}</b><span>${s.hint}</span></button>`).join("")}
      </div>
      <div class="row wrapf" id="opts">
        <div class="field" id="num-wrap"></div>
        <label class="field grow">Nom du paquet (facultatif) <input type="text" id="title" value="${esc(st.title)}" placeholder="Claude le choisit si tu le laisses vide"></label>
      </div>
    </li>
    <li class="wstep">
      <div class="whead"><span class="wnum">(02)</span><h2>Donne-le à Claude</h2></div>
      <div class="go-claude">
        <button class="btn primary big" id="go">Copier le prompt et ouvrir Claude</button>
        <span class="muted" id="go-state">Ouvre l'app Claude, sinon le web.</span>
      </div>
      <ul class="howto" id="howto"></ul>
      <details class="promptbox"><summary>Voir le prompt</summary>
        <div class="row"><span class="spacer"></span><button class="btn small" id="copy" data-label="Copier seulement">Copier seulement</button></div>
        <pre id="prompt" tabindex="0"></pre>
      </details>
    </li>
    <li class="wstep">
      <div class="whead"><span class="wnum">(03)</span><h2>Ajoute le fichier de Claude</h2></div>
      <label class="drop big" id="drop" for="file-in"><b>Dépose ici le fichier .json téléchargé depuis Claude</b><span>ou clique pour le choisir</span></label>
      <input type="file" id="file-in" accept=".json,application/json" multiple hidden>
      <div id="report" aria-live="polite"></div>
      <details class="pastebox"><summary>Claude a répondu en texte ? Colle sa réponse</summary>
        <div class="row"><button class="btn small" id="paste">Coller la réponse</button><span class="muted">ou Ctrl+V dans la zone.</span></div>
        <textarea id="json-in" spellcheck="false" placeholder="Colle la réponse de Claude ici"></textarea>
      </details>
    </li>
  </ol>`;

  /* étapes 1 et 2 */
  const out = document.getElementById("prompt");
  const paint = () => {
    const src = SOURCES[st.source], kind = KINDS[st.source];
    out.textContent = buildPrompt(st);
    saveDraft({ st });
    renderNum();
    $app.querySelectorAll("[data-src]").forEach(b => b.setAttribute("aria-checked", b.dataset.src === st.source));
    const tips = [
      `Joins ${kind.attach}.`,
      `Colle le prompt (Ctrl+V) et envoie.${st.source === "copie" ? " Un CCTL par conversation." : ""}`,
      "Télécharge le fichier .json de Claude."
    ];
    document.getElementById("howto").innerHTML = tips.map(t => `<li>${esc(t)}</li>`).join("");
  };
  $app.querySelectorAll("[data-src]").forEach(b => b.onclick = () => { st.source = b.dataset.src; paint(); });
  /* Nombre de questions : total pour prosits et cours ; pour un CCTL, questions en plus (0 par défaut). */
  let numMode = "";
  function renderNum() {
    const counted = !!SOURCES[st.source].counted, mode = counted ? "count" : "extra";
    const key = counted ? "count" : "extra";
    const presets = counted ? [25, 50, 100, 150] : [0, 10, 25, 50];
    const wrap = document.getElementById("num-wrap");
    if (mode !== numMode) {
      numMode = mode;
      wrap.innerHTML = `<span>${counted ? "Nombre de questions" : "Questions en plus"}</span>
        <span class="row"><span class="seg">${presets.map(n => `<button type="button" data-num="${n}">${n || "Aucune"}</button>`).join("")}</span>
        <input type="number" id="num" min="${counted ? 5 : 0}" max="300" step="5" value="${st[key]}" class="count-in" aria-label="${counted ? "Nombre de questions" : "Questions d'entraînement en plus"}"></span>
        <span class="small" id="num-hint"></span>`;
      const set = n => { st[key] = Math.max(counted ? 5 : 0, Math.min(300, Math.round(+n) || (counted ? 100 : 0))); paint(); };
      wrap.querySelector("#num").oninput = e => set(e.target.value);
      wrap.querySelectorAll("[data-num]").forEach(b => b.onclick = () => { wrap.querySelector("#num").value = b.dataset.num; set(b.dataset.num); });
    }
    wrap.querySelectorAll("[data-num]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.num === st[key]));
    const doc = st.source === "copie" ? "du CCTL" : "collées";
    wrap.querySelector("#num-hint").textContent = counted ? "" : st.extra
      ? `+ ${st.extra} questions d'entraînement.`
      : `Seulement les questions ${doc}.`;
  }
  document.getElementById("title").oninput = e => { st.title = e.target.value.trim().replace(/"/g, "'"); paint(); };
  const cp = document.getElementById("copy");
  cp.onclick = () => copy(out.textContent, cp);
  document.getElementById("go").onclick = async () => {
    const msg = document.getElementById("go-state");
    let copied = true;
    try { await navigator.clipboard.writeText(out.textContent); }
    catch { copied = false; out.closest("details").open = true; }
    const head = copied ? `<b class="okt">Prompt copié.</b>` : `<b class="kot">Copie impossible ici :</b> sélectionne le prompt ci-dessous et copie-le (Ctrl+C).`;
    msg.innerHTML = `${head} Ouverture de Claude…`;
    const links = `<a href="${CLAUDE_APP}">app Claude</a> · <a href="${CLAUDE_WEB}" target="_blank" rel="noopener">Claude sur le web</a>`;
    openClaude(where => {
      msg.innerHTML = `${head} ${where === "app" ? "L'app Claude s'ouvre." : where === "web" ? "Claude est ouvert dans un nouvel onglet." : "Ouvre Claude :"} <span class="muted">Pas ouvert ? ${links}</span>`;
    });
  };
  paint();

  /* étape 3 */
  const ta = document.getElementById("json-in"), report = document.getElementById("report");
  let pending = [];
  const analyse = (sources, restored = false) => {
    saveDraft({ sources });
    pending = []; let html = restored ? `<div class="fb neutral"><span>Repris de ta dernière visite. <button class="link" id="forget" type="button" style="background:none;border:0;padding:0;font:inherit">Effacer</button></span></div>` : "";
    const items = [];
    for (const src of sources) {
      let raws;
      try {
        const parsed = parseText(src.text);
        for (const msg of parsed.blockErrors || []) html += `<div class="fb ko"><b>${esc(src.name)}</b><span>${esc(msg)}</span></div>`;
        raws = splitDecks(parsed);
      }
      catch (e) { html += `<div class="fb ko"><b>Ce n'est pas encore bon</b><span>${esc(e.message)}</span></div>`; continue; }
      raws.forEach((raw, k) => items.push({ raw, name: raws.length > 1 ? `${src.name} · paquet ${k + 1}` : src.name, file: src.name }));
    }
    // Les parties « (1/2) », « (2/2) » d'un même paquet sont réunies, même collées depuis plusieurs réponses.
    mergeParts(items).forEach(({ raw, name, note, file }) => {
      const { deck, errors, warnings } = normalizeDeck(raw, (file || name).replace(/\.json$/i, ""));
      if (note) warnings.unshift(note);
      if (!deck) {
        html += `<div class="fb ko"><b>${esc(name)} : ${plural(errors.length, "erreur")}, rien n'est ajouté</b><ul>${errors.slice(0, 12).map(e => `<li>${esc(e)}</li>`).join("")}${errors.length > 12 ? `<li>… et ${errors.length - 12} autres</li>` : ""}</ul></div>`;
        return;
      }
      const exists = state.decks.some(d => d.id === deck.id);
      const multi = deck.questions.filter(q => q.type === "multiple").length;
      pending.push(deck);
      html += `<div class="fb ok"><b>${esc(deck.title)}</b><span>${plural(deck.questions.length, "question")} dont ${multi} à plusieurs réponses${exists ? " · remplacera le paquet identique déjà ajouté" : ""}</span>
        ${warnings.length ? `<ul class="warn">${warnings.slice(0, 8).map(w => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</div>`;
    });
    if (pending.length) html += `<div class="actions"><button class="btn primary big" id="do-import">Ajouter ${pending.length > 1 ? `ces ${pending.length} paquets` : "ce paquet"} et réviser</button></div>`;
    report.innerHTML = html;
    const fg = document.getElementById("forget");
    if (fg) fg.onclick = () => { saveDraft({ sources: null }); pending = []; ta.value = ""; report.innerHTML = ""; };
    const btn = document.getElementById("do-import");
    if (btn) btn.onclick = async () => {
      try {
        for (const d of pending) await putDeck(d);
        saveDraft({ sources: null });
        // Le paquet ajouté devient la sélection, pour réviser tout de suite.
        S.selected = pending.map(d => d.id); saveSettings();
        toast(`${plural(pending.length, "paquet")} ajouté${pending.length > 1 ? "s" : ""}`);
        location.hash = "";
      } catch (e) {
        report.insertAdjacentHTML("afterbegin", `<div class="fb ko">L'enregistrement a échoué (${esc(e.message || e)}). Le stockage du navigateur est peut-être plein ou bloqué.</div>`);
      }
    };
  };
  let t = null;
  ta.oninput = () => { clearTimeout(t); t = setTimeout(() => ta.value.trim() ? analyse([{ name: "Réponse collée", text: ta.value }]) : (report.innerHTML = ""), 250); };
  document.getElementById("paste").onclick = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) throw new Error("vide");
      ta.value = ta.value.trim() ? ta.value + "\n\n" + text : text;
      analyse([{ name: "Réponse collée", text: ta.value }]);
    } catch { ta.focus(); report.innerHTML = `<div class="fb neutral">Colle la réponse dans la zone ci-dessous avec Ctrl+V.</div>`; }
  };
  const readFiles = async files => analyse(await Promise.all([...files].map(async f => ({ name: f.name, text: await f.text() }))));
  document.getElementById("file-in").onchange = e => readFiles(e.target.files);
  // Fichier ou réponse déposé lors d'une visite précédente et pas encore ajouté
  if (draft.sources?.length) {
    const pasted = draft.sources.find(x => x.name === "Réponse collée");
    if (pasted) { ta.value = pasted.text; ta.closest("details").open = true; }
    analyse(draft.sources, true);
  }
  for (const zone of [document.getElementById("drop"), ta]) {
    zone.ondragover = e => { e.preventDefault(); zone.classList.add("over"); };
    zone.ondragleave = () => zone.classList.remove("over");
    zone.ondrop = e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); zone.classList.remove("over"); readFiles(e.dataTransfer.files); };
  }
}

/* ---------- carte ---------- */
const permFor = q => S.shuffleOpts ? shuffle(q.choices.map((_, i) => i)) : q.choices.map((_, i) => i);
const ansLetters = (q, perm) => q.answers.map(a => L[perm.indexOf(a)]).sort().join(", ");

function cardView(q, { perm, interactive, again, showDeck = true }) {
  const items = perm.map((oi, i) => {
    const c = q.choices[oi];
    return `<button class="opt ${q.type}" data-i="${i}" ${interactive ? "" : "disabled"}><span class="k">${L[i]}</span><span class="t">${c.text ? rich(c.text) : ""}${img(c.image, `Proposition ${L[i]}`)}</span></button>`;
  }).join("");
  return `<article class="card" id="card">
    <div class="meta">${showDeck ? `<span class="chip">${esc(q.deckTitle)}</span>` : ""}
      ${q.type === "multiple" ? `<span class="chip multi">Plusieurs réponses</span>` : ""}
      ${again ? `<span class="chip again">Déjà ratée</span>` : ""}</div>
    <div class="qtext">${rich(q.question)}${img(q.image, "Illustration de l'énoncé")}</div>
    <div class="opts">${items}</div>
    <div id="zone"></div>
  </article>`;
}
function feedbackHTML(q, ok, perm, title) {
  const n = q.answers.length;
  return `<div class="fb ${ok === null ? "neutral" : ok ? "ok" : "ko"}">
    <span class="h">${title}</span>
    <span>Bonne${n > 1 ? "s" : ""} réponse${n > 1 ? "s" : ""} : <b class="mono">${ansLetters(q, perm)}</b></span>
    ${q.explanation || q.explanationImage ? `<div class="expl">${rich(q.explanation)}${img(q.explanationImage, "Explication")}</div>` : ""}
  </div>`;
}
function paintAnswer(q, perm, sel) {
  document.querySelectorAll(".opt").forEach(b => {
    const i = +b.dataset.i, good = q.answers.includes(perm[i]), picked = sel.includes(i);
    b.disabled = true; b.classList.remove("sel");
    b.classList.add(good && picked ? "right" : !good && picked ? "wrong" : good ? "missed" : "dim");
  });
}
/** Branche la sélection : choix unique = validation immédiate, multiple = bouton Valider. */
function bindChoices(q, perm, zone, onValidate) {
  let sel = [], done = false;
  const validate = () => { if (done || !sel.length) return; done = true; onValidate(sel); };
  const toggle = i => {
    if (done || i < 0 || i >= perm.length) return;
    if (q.type === "multiple") {
      sel = sel.includes(i) ? sel.filter(x => x !== i) : sel.concat(i);
      document.querySelectorAll(".opt").forEach(b => b.classList.toggle("sel", sel.includes(+b.dataset.i)));
      document.getElementById("val").disabled = !sel.length;
    } else { sel = [i]; validate(); }
  };
  document.querySelectorAll(".opt").forEach(b => b.onclick = () => toggle(+b.dataset.i));
  zone.innerHTML = q.type === "multiple"
    ? `<div class="actions"><button class="btn primary" id="val" disabled>Valider</button><span class="kbd">1–${perm.length} · Entrée</span></div>`
    : `<span class="kbd">1–${perm.length}</span>`;
  if (q.type === "multiple") document.getElementById("val").onclick = validate;
  return { toggle, validate, isDone: () => done };
}

/* ---------- apprendre / cartes ---------- */
let LS = null;
function startLearn(cards, kind, title) {
  if (!cards.length) return;
  stopAll();
  const order = S.shuffle ? shuffle(cards) : cards.slice();
  LS = { kind, title, batches: chunk(order, S.size), bi: 0, answered: 0, multiDeck: new Set(cards.map(c => c.deckId)).size > 1 };
  loadBatch();
}
function loadBatch() {
  const b = LS.batches[LS.bi];
  Object.assign(LS, { queue: b.slice(), need: new Map(b.map(c => [c, 1])), failed: new Set(), mastered: new Set(), firstOk: 0 });
  saveLS();
  nextCard();
}
const pips = () => LS.batches[LS.bi].map(c => `<i class="${LS.mastered.has(c) ? "done" : LS.failed.has(c) ? "bad" : ""}"></i>`).join("");
function learnHeader() {
  const b = LS.batches[LS.bi];
  return `<div class="sbar"><button class="btn ghost" id="quit">← Accueil</button>
    <div class="prog"><span class="lbl"><span>Paquet ${LS.bi + 1}/${LS.batches.length}</span><span>${LS.mastered.size}/${b.length} maîtrisées</span></span>
    <span class="pips">${pips()}</span></div></div>`;
}
function nextCard() {
  if (!LS.queue.length) return batchDone();
  const c = LS.queue[0], perm = permFor(c);
  $app.innerHTML = learnHeader() + cardView(c, { perm, interactive: LS.kind === "quiz", again: LS.failed.has(c), showDeck: LS.multiDeck });
  document.getElementById("quit").onclick = () => route();
  const zone = document.getElementById("zone");
  let finished = false;

  const finish = ok => {
    finished = true; LS.answered++;
    record(keyOf(c), ok);
    LS.queue.shift();
    if (ok) {
      if (!LS.failed.has(c)) LS.firstOk++;
      LS.need.set(c, LS.need.get(c) - 1);
      if (LS.need.get(c) <= 0) LS.mastered.add(c); else LS.queue.push(c);
    } else {
      LS.failed.add(c); LS.need.set(c, S.strict ? 2 : 1); LS.queue.push(c);
    }
    saveLS();
    const title = ok ? (LS.need.get(c) > 0 ? "Juste · encore une fois" : "Juste") : "Raté · elle reviendra";
    zone.innerHTML = feedbackHTML(c, LS.kind === "cards" ? (ok ? true : false) : ok, perm, title) +
      `<div class="actions"><button class="btn primary" id="next">${LS.queue.length ? "Continuer" : "Terminer le paquet"}</button><span class="kbd">Entrée</span></div>`;
    document.getElementById("next").onclick = nextCard;
    document.getElementById("next").focus({ preventScroll: true });
    document.querySelector(".pips").innerHTML = pips();
  };

  if (LS.kind === "quiz") {
    const ctl = bindChoices(c, perm, zone, sel => { const ok = sameSet(sel.map(i => perm[i]), c.answers); paintAnswer(c, perm, sel); finish(ok); });
    keyHandler = e => {
      if (e.key === "Enter") { e.preventDefault(); finished ? nextCard() : ctl.validate(); return; }
      const i = optionKey(e); if (i >= 0) { e.preventDefault(); ctl.toggle(i); }
    };
  } else {
    let flipped = false;
    const flip = () => {
      if (flipped) return; flipped = true;
      paintAnswer(c, perm, c.answers.map(a => perm.indexOf(a)));
      zone.innerHTML = feedbackHTML(c, null, perm, "Réponse") +
        `<div class="flipbar"><button class="btn okb" id="knew">Je savais</button><button class="btn kob" id="nope">À revoir</button></div><span class="kbd">1 · 2</span>`;
      document.getElementById("knew").onclick = () => finish(true);
      document.getElementById("nope").onclick = () => finish(false);
    };
    zone.innerHTML = `<div class="actions"><button class="btn primary" id="flip">Retourner la carte</button><span class="kbd">Espace</span></div>`;
    document.getElementById("flip").onclick = flip;
    keyHandler = e => {
      if (finished) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); nextCard(); } return; }
      if (!flipped && (e.key === " " || e.key === "Enter")) { e.preventDefault(); flip(); }
      else if (flipped && e.key === "1") { e.preventDefault(); finish(true); }
      else if (flipped && e.key === "2") { e.preventDefault(); finish(false); }
    };
  }
  window.scrollTo(0, 0);
}
function batchDone() {
  const b = LS.batches[LS.bi], last = LS.bi === LS.batches.length - 1;
  if (last) clearSession();
  $app.innerHTML = learnHeader() + `<article class="card">
    <span class="eyebrow">Paquet ${LS.bi + 1} sur ${LS.batches.length} maîtrisé</span>
    <h2>${LS.firstOk === b.length ? "Sans faute" : `${LS.firstOk}/${b.length} du premier coup`}</h2>
    <div class="stats">
      <div class="stat"><b>${b.length}</b><span>cartes maîtrisées</span></div>
      <div class="stat"><b>${LS.failed.size}</b><span>ratées au moins une fois</span></div>
      <div class="stat"><b>${LS.answered}</b><span>réponses en tout</span></div>
    </div>
    <div class="actions">${last ? `<button class="btn primary" id="go">Retour à l'accueil</button>` : `<button class="btn primary" id="go">Paquet suivant (${LS.bi + 2}/${LS.batches.length})</button><button class="btn" id="stop">Arrêter là</button>`}<span class="kbd">Entrée</span></div>
  </article>`;
  const go = () => { if (last) route(); else { LS.bi++; loadBatch(); } };
  document.getElementById("quit").onclick = () => route();
  document.getElementById("go").onclick = go;
  const st = document.getElementById("stop"); if (st) st.onclick = () => route();
  keyHandler = e => { if (e.key === "Enter") { e.preventDefault(); go(); } };
}

/* ---------- examen blanc ---------- */
let EX = null;
function startExam(cards) {
  stopAll();
  const list = S.shuffle ? shuffle(cards) : cards.slice();
  EX = { list, i: 0, answers: new Map(), perms: new Map(list.map(c => [c, permFor(c)])), multiDeck: new Set(cards.map(c => c.deckId)).size > 1 };
  saveEX();
  examCard();
}
function examCard() {
  const c = EX.list[EX.i], perm = EX.perms.get(c), last = EX.i === EX.list.length - 1;
  let sel = (EX.answers.get(c) || []).slice();
  const answered = [...EX.answers.values()].filter(a => a.length).length;
  const bar = EX.list.length <= 60
    ? EX.list.map((x, k) => `<i class="${k === EX.i ? "cur" : (EX.answers.get(x) || []).length ? "done" : ""}"></i>`).join("")
    : `<i class="done" style="flex:${EX.i + 1}"></i><i style="flex:${EX.list.length - EX.i - 1}"></i>`;
  $app.innerHTML = `<div class="sbar"><button class="btn ghost" id="quit">← Accueil</button>
    <div class="prog"><span class="lbl"><span>Question ${EX.i + 1}/${EX.list.length}</span><span>${answered} répondue${answered > 1 ? "s" : ""}</span></span><span class="pips">${bar}</span></div></div>` +
    cardView(c, { perm, interactive: true, showDeck: EX.multiDeck });
  document.getElementById("quit").onclick = () => route();
  const paint = () => document.querySelectorAll(".opt").forEach(b => b.classList.toggle("sel", sel.includes(+b.dataset.i)));
  paint();
  const toggle = i => {
    if (i < 0 || i >= perm.length) return;
    sel = c.type === "multiple" ? (sel.includes(i) ? sel.filter(x => x !== i) : sel.concat(i)) : (sel[0] === i ? [] : [i]);
    EX.answers.set(c, sel); paint(); saveEX();
  };
  document.querySelectorAll(".opt").forEach(b => b.onclick = () => toggle(+b.dataset.i));
  document.getElementById("zone").innerHTML = `<div class="actions">
    <button class="btn" id="prev" ${EX.i ? "" : "disabled"}>Précédente</button>
    <button class="btn primary" id="nxt">${last ? "Rendre la copie" : "Suivante"}</button>
    <span class="spacer"></span><button class="btn ghost" id="end">Rendre maintenant</button></div>
    <span class="kbd">1–${perm.length} · Entrée · ←</span>`;
  const go = d => { EX.i += d; saveEX(); examCard(); };
  document.getElementById("prev").onclick = () => go(-1);
  document.getElementById("nxt").onclick = () => last ? examEnd() : go(1);
  document.getElementById("end").onclick = examEnd;
  keyHandler = e => {
    if (e.key === "Enter") { e.preventDefault(); last ? examEnd() : go(1); return; }
    if (e.key === "ArrowLeft" && EX.i) { e.preventDefault(); go(-1); return; }
    const i = optionKey(e); if (i >= 0) { e.preventDefault(); toggle(i); }
  };
  window.scrollTo(0, 0);
}
function examEnd() {
  keyHandler = null;
  if (!EX.graded) {
    EX.res = EX.list.map(c => {
      const a = (EX.answers.get(c) || []).map(i => EX.perms.get(c)[i]);
      const ok = a.length > 0 && sameSet(a, c.answers);
      if (a.length) record(keyOf(c), ok);
      return { c, ok, blank: !a.length };
    });
    EX.graded = true;
    clearSession();
  }
  const res = EX.res, good = res.filter(r => r.ok).length, wrong = res.filter(r => !r.ok).map(r => r.c);
  const note = (good / res.length * 20).toFixed(2).replace(".", ",");
  $app.innerHTML = `<div class="sbar"><button class="btn ghost" id="quit">← Accueil</button></div>
  <article class="card">
    <span class="eyebrow">Examen blanc · ${plural(res.length, "question")}</span>
    <div class="row base"><span class="big">${note}</span><span class="muted">/ 20</span></div>
    <div class="stats">
      <div class="stat"><b>${good}</b><span>justes</span></div>
      <div class="stat"><b>${res.filter(r => !r.ok && !r.blank).length}</b><span>fausses</span></div>
      <div class="stat"><b>${res.filter(r => r.blank).length}</b><span>sans réponse</span></div>
    </div>
    <div class="actions">${wrong.length ? `<button class="btn primary" id="redo">Retravailler les ${wrong.length} erreurs par paquets</button>` : ""}<button class="btn" id="again">Refaire un examen</button></div>
    <span class="eyebrow">Ta copie</span>
    <div class="review">${res.map((r, k) => `<button data-k="${k}"><span class="dot ${r.ok ? "ok" : r.blank ? "blank" : "ko"}"></span><span class="q">${k + 1}. ${line(r.c.question || "Question illustrée")}</span><span class="a mono">${ansLetters(r.c, EX.perms.get(r.c))}</span></button>`).join("")}</div>
  </article>`;
  document.getElementById("quit").onclick = () => route();
  document.getElementById("again").onclick = () => startExam(EX.list);
  const redo = document.getElementById("redo"); if (redo) redo.onclick = () => startLearn(wrong, "quiz", "Erreurs de l'examen");
  $app.querySelectorAll(".review button").forEach(b => b.onclick = () => examReview(res[+b.dataset.k]));
  window.scrollTo(0, 0);
}
function examReview(r) {
  const c = r.c, perm = EX.perms.get(c), sel = EX.answers.get(c) || [];
  $app.innerHTML = `<div class="sbar"><button class="btn ghost" id="back">← Résultats</button></div>` + cardView(c, { perm, interactive: false, showDeck: EX.multiDeck });
  paintAnswer(c, perm, sel);
  document.getElementById("zone").innerHTML = feedbackHTML(c, r.ok, perm, r.ok ? "Juste" : r.blank ? "Sans réponse" : "Faux");
  document.getElementById("back").onclick = examEnd;
  keyHandler = e => { if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); examEnd(); } };
  window.scrollTo(0, 0);
}

/* ---------- reprise d'une révision ou d'un examen ---------- */
const keys = a => a.map(keyOf);
function saveLS() {
  if (!LS) return;
  saveSession({ type: "learn", kind: LS.kind, title: LS.title, batches: LS.batches.map(keys), bi: LS.bi, answered: LS.answered, multiDeck: LS.multiDeck,
    queue: keys(LS.queue), need: [...LS.need].map(([c, n]) => [keyOf(c), n]), failed: keys([...LS.failed]), mastered: keys([...LS.mastered]), firstOk: LS.firstOk });
}
function saveEX() {
  if (!EX || EX.graded) return;
  saveSession({ type: "exam", list: keys(EX.list), i: EX.i, answers: [...EX.answers].map(([c, a]) => [keyOf(c), a]),
    perms: [...EX.perms].map(([c, p]) => [keyOf(c), p]), multiDeck: EX.multiDeck });
}
// Session enregistrée encore valable (ses questions existent toujours, inchangées) ?
function validSession() {
  const s = loadSession();
  if (!s) return null;
  const byKey = new Map(cardsOf(state.decks.map(d => d.id)).map(c => [keyOf(c), c]));
  const all = s.type === "learn" ? s.batches.flat() : s.list || [];
  const okPerms = s.type !== "exam" || s.perms.every(([k, p]) => byKey.get(k)?.choices.length === p.length);
  if (!all.length || all.some(k => !byKey.has(k)) || !okPerms) { clearSession(); return null; }
  return { s, get: k => byKey.get(k) };
}
function sessionInfo() {
  const v = validSession(); if (!v) return "";
  const { s } = v;
  return s.type === "learn" ? `${s.title} · paquet ${s.bi + 1}/${s.batches.length}` : `Examen blanc · question ${s.i + 1}/${s.list.length}`;
}
function resumeSession() {
  const v = validSession(); if (!v) return viewHome();
  const { s, get } = v;
  stopAll();
  if (s.type === "learn") {
    LS = { kind: s.kind, title: s.title, batches: s.batches.map(b => b.map(get)), bi: s.bi, answered: s.answered, multiDeck: s.multiDeck,
      queue: s.queue.map(get), need: new Map(s.need.map(([k, n]) => [get(k), n])), failed: new Set(s.failed.map(get)), mastered: new Set(s.mastered.map(get)), firstOk: s.firstOk };
    nextCard();
  } else {
    EX = { list: s.list.map(get), i: s.i, answers: new Map(s.answers.map(([k, a]) => [get(k), a])), perms: new Map(s.perms.map(([k, p]) => [get(k), p])), multiDeck: s.multiDeck };
    examCard();
  }
}

/* ---------- sprint ---------- */
let SP = null;
function startSprint(cards) {
  stopAll();
  const key = S.selected.slice().sort().join("+");
  SP = { queue: shuffle(cards), cards, end: Date.now() + 300000, good: 0, bad: 0, key, best: loadBest(key), multiDeck: new Set(cards.map(c => c.deckId)).size > 1 };
  timerId = setInterval(() => {
    const left = Math.max(0, SP.end - Date.now());
    const el = document.getElementById("clock");
    if (el) el.textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`;
    if (!left) sprintEnd();
  }, 250);
  sprintCard();
}
function sprintCard() {
  const c = SP.queue[0], perm = permFor(c);
  $app.innerHTML = `<div class="sbar"><button class="btn ghost" id="quit">← Accueil</button>
    <div class="prog"><span class="lbl"><span>${SP.good} justes</span><span>${SP.bad} fausses</span></span></div>
    <span class="timer" id="clock">5:00</span></div>` + cardView(c, { perm, interactive: true, showDeck: SP.multiDeck });
  document.getElementById("quit").onclick = () => route();
  const zone = document.getElementById("zone");
  let answered = false;
  const next = () => { if (Date.now() < SP.end) sprintCard(); };
  const ctl = bindChoices(c, perm, zone, sel => {
    answered = true;
    const ok = sameSet(sel.map(i => perm[i]), c.answers);
    paintAnswer(c, perm, sel); record(keyOf(c), ok);
    SP.queue.push(SP.queue.shift());
    if (ok) { SP.good++; zone.innerHTML = `<div class="fb ok"><span class="h">Juste</span></div>`; setTimeout(() => { if (document.getElementById("card") && SP.queue.at(-1) === c) next(); }, 650); }
    else {
      SP.bad++;
      zone.innerHTML = feedbackHTML(c, false, perm, "Raté") + `<div class="actions"><button class="btn primary" id="n">Continuer</button><span class="kbd">Entrée</span></div>`;
      document.getElementById("n").onclick = next;
    }
  });
  keyHandler = e => {
    if (e.key === "Enter") { e.preventDefault(); answered ? next() : ctl.validate(); return; }
    const i = optionKey(e); if (i >= 0) { e.preventDefault(); ctl.toggle(i); }
  };
}
function sprintEnd() {
  stopAll();
  const rec = SP.good > SP.best; if (rec) saveBest(SP.key, SP.good);
  $app.innerHTML = `<div class="sbar"><button class="btn ghost" id="quit">← Accueil</button></div>
  <article class="card"><span class="eyebrow">Sprint terminé</span>
    <div class="row base"><span class="big">${SP.good}</span><span class="muted">en 5 min</span></div>
    <p class="muted">${plural(SP.bad, "erreur")} · ${rec ? "nouveau record" : `record : ${SP.best}`}</p>
    <div class="actions"><button class="btn primary" id="again">Relancer un sprint</button></div></article>`;
  document.getElementById("quit").onclick = () => route();
  document.getElementById("again").onclick = () => startSprint(SP.cards);
}

/* ---------- démarrage ---------- */
askPersist();
Promise.all([loadDecks(), loadLibrary()]).then(route);
