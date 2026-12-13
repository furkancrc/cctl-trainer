// Format des paquets de questions : cctl-trainer/v1
// Lecture tolérante (bloc ```json, lettres A–E, index 1-based signalés) et messages d'erreur en français.

export const FORMAT = "cctl-trainer/v1";
const LETTERS = "ABCDEFGH";

/** Retire un éventuel bloc ```json … ``` et le texte autour, puis parse. */
export function parseText(text) {
  let t = String(text || "").trim();
  if (!t) throw new Error("Le texte est vide.");
  // Une réponse de Claude peut contenir plusieurs blocs ```json (paquet en plusieurs parties).
  const fences = [...t.matchAll(/```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```/g)].map(m => m[1].trim());
  // Un bloc ouvert sans ``` de fin après les autres : réponse coupée en plein bloc.
  const tail = fences.length ? t.slice(t.lastIndexOf("```") + 3) : "";
  const openTail = fences.length && /^(?:json)?[ \t]*\r?\n\s*[{[]/.test(tail) ? tail.replace(/^(?:json)?[ \t]*\r?\n/, "").trim() : "";
  if (openTail) fences.push(openTail);
  if (fences.length > 1) {
    // Les blocs valides restent importables ; les blocs en erreur sont listés dans blockErrors.
    const ok = [], blockErrors = [];
    fences.forEach((f, i) => {
      try { ok.push(parseOne(f, "")); }
      catch (e) { blockErrors.push(`Bloc ${i + 1} sur ${fences.length} : ${e.message}`); }
    });
    if (!ok.length) throw new Error(blockErrors.join(" · "));
    ok.blockErrors = blockErrors;
    return ok;
  }
  if (fences.length) t = fences[0];
  else {
    const open = t.match(/```(?:json)?[ \t]*\r?\n([\s\S]*)$/);
    if (open) t = open[1].trim();
    const start = t.search(/[{[]/);
    if (start > 0) t = t.slice(start);
  }
  return parseOne(t, "");
}

function parseOne(t, prefix) {
  if (!t) throw new Error(`${prefix}le bloc est vide.`);
  try {
    return JSON.parse(t);
  } catch (e) {
    const m = String(e.message).match(/position (\d+)/);
    let where = "", truncated = /Unexpected end|Unterminated|end of JSON/i.test(e.message);
    if (m) {
      const pos = +m[1];
      if (pos >= t.trimEnd().length - 1) truncated = true;
      const line = t.slice(0, pos).split("\n").length;
      where = ` (ligne ${line} : « ${t.slice(Math.max(0, pos - 30), pos + 30).replace(/\s+/g, " ")} »)`;
    }
    const cut = truncated ? " Il semble coupé : demande à Claude d'écrire la suite (« continue »), puis colle toute la réponse." : "";
    throw new Error(`${prefix}JSON invalide${where}.${cut || " Vérifie qu'il est complet, sans virgule en trop, et que les antislashs du LaTeX sont doublés (\\\\frac)."}`);
  }
}

const PART = /\s*\(\s*(\d+)\s*\/\s*(\d+)\s*\)\s*$/;
const titleOf = raw => raw && typeof raw === "object" ? String((raw.deck && raw.deck.title) || raw.title || "") : "";

/**
 * Réunit les parties « Titre (1/3) », « Titre (2/3) »… en un seul paquet.
 * items : [{ raw, name }] → [{ raw, name, note }]
 */
export function mergeParts(items) {
  const groups = new Map(), out = [];
  for (const it of items) {
    const m = titleOf(it.raw).match(PART);
    if (!m || !Array.isArray(it.raw.questions)) { out.push(it); continue; }
    const base = titleOf(it.raw).replace(PART, "");
    if (!groups.has(base)) { groups.set(base, { at: out.length, total: +m[2], parts: [] }); out.push(null); }
    groups.get(base).parts.push({ k: +m[1], it });
  }
  for (const [base, g] of groups) {
    g.parts.sort((a, b) => a.k - b.k);
    const seen = new Set(g.parts.map(p => p.k));
    const missing = [];
    for (let k = 1; k <= g.total; k++) if (!seen.has(k)) missing.push(k);
    const first = g.parts[0].it.raw;
    const deck = { ...(first.deck && typeof first.deck === "object" ? first.deck : {}), title: base };
    const raw = { ...first, deck, title: undefined, questions: g.parts.flatMap(p => p.it.raw.questions) };
    let note = g.parts.length > 1 ? `${g.parts.length} parties réunies en un paquet` : "";
    if (missing.length) note += `${note ? " · " : ""}partie${missing.length > 1 ? "s" : ""} ${missing.join(", ")} sur ${g.total} manquante${missing.length > 1 ? "s" : ""} : colle-la avec les autres pour avoir le paquet complet`;
    out[g.at] = { raw, name: base, note };
  }
  return out;
}

/** Accepte un paquet, une liste de paquets ou une simple liste de questions. */
export function splitDecks(raw) {
  if (Array.isArray(raw)) {
    if (raw.length && raw.every(x => x && typeof x === "object" && Array.isArray(x.questions))) return raw;
    return [{ questions: raw }];
  }
  if (raw && typeof raw === "object" && Array.isArray(raw.decks)) return raw.decks;
  return [raw];
}

function slug(s) {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "paquet";
}
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
const isStr = v => typeof v === "string";
const isImg = v => isStr(v) && /^(data:image\/|https:\/\/)/.test(v);

/**
 * Normalise un paquet brut.
 * Retourne { deck, errors, warnings } ; deck vaut null s'il y a des erreurs bloquantes.
 */
export function normalizeDeck(raw, fallbackTitle = "Paquet importé") {
  const errors = [], warnings = [];
  if (!raw || typeof raw !== "object") return { deck: null, errors: ["Le JSON doit être un objet avec une liste \"questions\"."], warnings };
  if (raw.format && !String(raw.format).startsWith("cctl-trainer/")) warnings.push(`Format « ${raw.format} » inconnu, lu comme ${FORMAT}.`);
  const meta = raw.deck && typeof raw.deck === "object" ? raw.deck : raw;
  let title = isStr(meta.title) && meta.title.trim() ? meta.title.trim() : "";
  if (!title) { title = fallbackTitle; warnings.push(`Pas de titre (deck.title) : le paquet s'appellera « ${title} ».`); }
  const qs = raw.questions;
  if (!Array.isArray(qs) || !qs.length) return { deck: null, errors: ["La liste \"questions\" est absente ou vide."], warnings };

  const seen = new Set();
  const questions = [];
  qs.forEach((q, i) => {
    const where = `Question ${i + 1}${q && q.id ? ` (${q.id})` : ""}`;
    if (!q || typeof q !== "object") { errors.push(`${where} : ce n'est pas un objet.`); return; }
    const text = isStr(q.question) ? q.question.trim() : "";
    const image = isImg(q.image) ? q.image : null;
    if (q.image && !image) warnings.push(`${where} : image ignorée (il faut une URL https:// ou une image data:).`);
    if (!text && !image) { errors.push(`${where} : "question" est vide.`); return; }

    if (!Array.isArray(q.choices) || q.choices.length < 2) { errors.push(`${where} : il faut au moins 2 propositions dans "choices".`); return; }
    if (q.choices.length > 8) { errors.push(`${where} : 8 propositions au maximum.`); return; }
    const choices = [];
    let bad = false;
    q.choices.forEach((c, j) => {
      if (isStr(c)) choices.push({ text: c, image: null });
      else if (c && typeof c === "object" && (isStr(c.text) || isImg(c.image))) choices.push({ text: isStr(c.text) ? c.text : "", image: isImg(c.image) ? c.image : null });
      else { errors.push(`${where} : la proposition ${LETTERS[j]} doit être un texte.`); bad = true; }
    });
    if (bad) return;

    let ans = q.answers ?? q.answer ?? q.correct;
    if (ans === undefined) { errors.push(`${where} : "answers" manque (index des bonnes réponses, A = 0).`); return; }
    if (!Array.isArray(ans)) ans = [ans];
    const idx = [];
    for (const a of ans) {
      let k = null;
      if (Number.isInteger(a)) k = a;
      else if (isStr(a) && /^[A-Ha-h]$/.test(a.trim())) k = LETTERS.indexOf(a.trim().toUpperCase());
      else if (isStr(a) && /^\d+$/.test(a.trim())) k = +a.trim();
      if (k === null) { errors.push(`${where} : réponse « ${a} » illisible (mets un index 0, 1, 2… ou une lettre A, B, C…).`); return; }
      idx.push(k);
    }
    if (idx.some(k => k >= choices.length) && idx.every(k => k >= 1 && k <= choices.length) && !idx.includes(0)) {
      errors.push(`${where} : "answers" semble compter à partir de 1. Les index commencent à 0 (A = 0).`); return;
    }
    const out = idx.find(k => k < 0 || k >= choices.length);
    if (out !== undefined) { errors.push(`${where} : la réponse ${out} n'existe pas, il n'y a que ${choices.length} propositions (0 à ${choices.length - 1}).`); return; }
    const answers = [...new Set(idx)].sort((a, b) => a - b);
    if (!answers.length) { errors.push(`${where} : aucune bonne réponse.`); return; }

    let type = q.type === "single" || q.type === "multiple" ? q.type : (answers.length > 1 ? "multiple" : "single");
    if (type === "single" && answers.length > 1) { warnings.push(`${where} : type "single" mais ${answers.length} bonnes réponses, passée en "multiple".`); type = "multiple"; }

    let id = isStr(q.id) || Number.isInteger(q.id) ? String(q.id) : `q${i + 1}`;
    if (seen.has(id)) { warnings.push(`${where} : id « ${id} » en double, renommé.`); id = `${id}-${i + 1}`; }
    seen.add(id);

    questions.push({
      id, type, question: text, image, choices, answers,
      explanation: isStr(q.explanation) ? q.explanation.trim() : "",
      explanationImage: isImg(q.explanationImage) ? q.explanationImage : null,
      tags: Array.isArray(q.tags) ? q.tags.filter(isStr).slice(0, 8) : []
    });
  });

  if (errors.length) return { deck: null, errors, warnings };
  const deck = {
    id: `${slug(title)}-${hash(JSON.stringify(questions.map(q => [q.question, q.choices.map(c => c.text), q.answers])))}`,
    title,
    subject: isStr(meta.subject) ? meta.subject.trim() : "",
    description: isStr(meta.description) ? meta.description.trim() : "",
    importedAt: new Date().toISOString(),
    questions
  };
  return { deck, errors, warnings };
}

/** Paquet → JSON au format d'échange. */
export function exportDeck(deck) {
  const strip = c => (c.image ? (c.text ? { text: c.text, image: c.image } : { image: c.image }) : c.text);
  return {
    format: FORMAT,
    deck: { title: deck.title, ...(deck.subject && { subject: deck.subject }), ...(deck.description && { description: deck.description }) },
    questions: deck.questions.map(q => ({
      id: q.id, type: q.type, question: q.question,
      ...(q.image && { image: q.image }),
      choices: q.choices.map(strip),
      answers: q.answers,
      ...(q.explanation && { explanation: q.explanation }),
      ...(q.explanationImage && { explanationImage: q.explanationImage }),
      ...(q.tags.length && { tags: q.tags })
    }))
  };
}
