import katex from "katex";
import "katex/dist/katex.min.css";

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function tex(src, display) {
  try { return katex.renderToString(src, { displayMode: display, throwOnError: false, strict: "ignore", output: "html" }); }
  catch { return esc(src); }
}

// Texte en ligne : `code`, $…$, $$…$$, \(…\), \[…\], **gras**
function inline(s) {
  const re = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)[^$\n]+?(?<!\s)\$|`[^`\n]+`|\*\*[^*\n]+\*\*)/g;
  let out = "", last = 0, m;
  while ((m = re.exec(s))) {
    out += esc(s.slice(last, m.index)).replace(/\n/g, "<br>");
    const t = m[0];
    if (t.startsWith("$$")) out += tex(t.slice(2, -2), true);
    else if (t.startsWith("\\[")) out += tex(t.slice(2, -2), true);
    else if (t.startsWith("\\(")) out += tex(t.slice(2, -2), false);
    else if (t.startsWith("$")) out += tex(t.slice(1, -1), false);
    else if (t.startsWith("`")) out += `<code>${esc(t.slice(1, -1))}</code>`;
    else out += `<strong>${esc(t.slice(2, -2))}</strong>`;
    last = m.index + t.length;
  }
  return out + esc(s.slice(last)).replace(/\n/g, "<br>");
}

/** Une seule ligne d'aperçu : sans blocs de code ni tableaux, formules rendues. */
export function line(text, max = 140) {
  let t = String(text ?? "").replace(/```[\s\S]*?```/g, " ").split("\n").filter(l => !/^\s*\|/.test(l)).join(" ").replace(/\s+/g, " ").trim();
  if (t.length > max) { t = t.slice(0, max); if ((t.match(/\$/g) || []).length % 2) t = t.slice(0, t.lastIndexOf("$")); t = t.trimEnd() + "…"; }
  return inline(t);
}

// Tableaux Markdown simples (| a | b |)
function table(lines) {
  const rows = lines.filter(l => !/^\s*\|?\s*:?-{2,}/.test(l)).map(l => l.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim()));
  const [head, ...body] = rows;
  return `<div class="tbl"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

/** Texte riche : blocs ```code```, tableaux, puis texte en ligne. */
export function rich(text) {
  const src = String(text ?? "").replace(/\r\n/g, "\n");
  const parts = src.split(/^```[\w-]*\s*$/m);
  return parts.map((p, i) => {
    if (i % 2) return `<pre><code>${esc(p.replace(/^\n|\n$/g, ""))}</code></pre>`;
    const lines = p.replace(/^\n+|\n+$/g, "").split("\n");
    let html = "", buf = [], tbl = [];
    const flushBuf = () => { if (buf.length) html += `<span class="para">${inline(buf.join("\n"))}</span>`; buf = []; };
    const flushTbl = () => { if (tbl.length >= 2) html += table(tbl); else buf.push(...tbl); tbl = []; };
    for (const l of lines) {
      if (/^\s*\|.*\|\s*$/.test(l)) { flushBuf(); tbl.push(l); }
      else { flushTbl(); buf.push(l); }
    }
    flushTbl(); flushBuf();
    return html;
  }).join("");
}

export const img = (src, alt) => src ? `<div class="scan"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy"></div>` : "";
