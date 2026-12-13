// Paquet d'exemple et prompt de génération pour Claude.

export const EXAMPLE_DECK = {
  format: "cctl-trainer/v1",
  deck: {
    title: "Exemple · Probas, Python et graphes",
    subject: "Exemple",
    description: "Six questions pour découvrir l'app : formules, code, tableau, plusieurs bonnes réponses."
  },
  questions: [
    {
      id: "q1", type: "single",
      question: "On lance deux dés équilibrés à 6 faces. Quelle est la probabilité d'obtenir une somme égale à 7 ?",
      choices: ["$\\frac{1}{6}$", "$\\frac{1}{12}$", "$\\frac{7}{36}$", "$\\frac{1}{36}$"],
      answers: [0],
      explanation: "6 couples sur 36 donnent 7 : (1,6), (2,5), (3,4), (4,3), (5,2), (6,1). Donc $\\frac{6}{36} = \\frac{1}{6}$.",
      tags: ["probabilités"]
    },
    {
      id: "q2", type: "multiple",
      question: "Soit $X \\sim \\mathcal{B}(10\\,;\\,0{,}3)$. Quelles affirmations sont vraies ?",
      choices: ["$E[X] = 3$", "$V(X) = 2{,}1$", "$P(X = 0) = 0{,}3^{10}$", "$X$ prend ses valeurs dans $\\{0, 1, \\dots, 10\\}$"],
      answers: [0, 1, 3],
      explanation: "$E[X] = np = 3$ et $V(X) = np(1-p) = 2{,}1$. En revanche $P(X = 0) = 0{,}7^{10}$ : aucun succès sur les 10 essais.",
      tags: ["probabilités", "loi binomiale"]
    },
    {
      id: "q3", type: "single",
      question: "Qu'affiche ce programme ?\n```\ndef f(n):\n    if n <= 1:\n        return 1\n    return n * f(n - 1)\n\nprint(f(4))\n```",
      choices: ["24", "10", "4", "Une erreur de récursion"],
      answers: [0],
      explanation: "`f` calcule la factorielle : $4! = 4 \\times 3 \\times 2 \\times 1 = 24$.",
      tags: ["python", "récursivité"]
    },
    {
      id: "q4", type: "single",
      question: "Une boîte à moustaches est tracée à partir de ces quartiles :\n\n| Q1 | Médiane | Q3 |\n|---|---|---|\n| 12 | 15 | 20 |\n\nÀ partir de quelle valeur une observation est-elle aberrante par le haut (règle de Tukey) ?",
      choices: ["32", "28", "26", "35"],
      answers: [0],
      explanation: "$IQR = Q_3 - Q_1 = 8$, et la borne haute vaut $Q_3 + 1{,}5 \\times IQR = 20 + 12 = 32$.",
      tags: ["statistiques"]
    },
    {
      id: "q5", type: "single",
      question: "Quelle est la complexité dans le pire des cas d'une recherche dichotomique dans une liste triée de $n$ éléments ?",
      choices: ["$O(n)$", "$O(\\log n)$", "$O(n \\log n)$", "$O(1)$"],
      answers: [1],
      explanation: "Chaque étape divise par deux la zone de recherche : au plus $\\lceil \\log_2 n \\rceil$ comparaisons.",
      tags: ["algorithmique"]
    },
    {
      id: "q6", type: "multiple",
      question: "Un graphe non orienté a pour arêtes A–B, B–C, C–A et C–D. Quelles affirmations sont vraies ?",
      choices: ["Le graphe contient un cycle", "Le degré de C vaut 3", "Le graphe est un arbre", "Le graphe est biparti"],
      answers: [0, 1],
      explanation: "A, B, C forment un triangle : il y a un cycle, donc ce n'est pas un arbre, et un cycle impair empêche le graphe d'être biparti. C est relié à A, B et D : degré 3.",
      tags: ["graphes"]
    }
  ]
};

const FORMAT_SPEC = `{
  "format": "cctl-trainer/v1",
  "deck": {
    "title": "Titre du paquet",
    "subject": "Matière",
    "description": "Une phrase sur le contenu"
  },
  "questions": [
    {
      "id": "q1",
      "type": "single",
      "question": "Énoncé (LaTeX entre $…$, code entre \`\`\`)",
      "choices": ["Proposition A", "Proposition B", "Proposition C", "Proposition D"],
      "answers": [2],
      "explanation": "Pourquoi C est juste, en 1 à 3 phrases.",
      "tags": ["notion"]
    }
  ]
}`;

const EXAMPLE_OUT = JSON.stringify({
  format: "cctl-trainer/v1",
  deck: { title: "Probabilités · TD 3", subject: "Mathématiques" },
  questions: [EXAMPLE_DECK.questions[1], EXAMPLE_DECK.questions[2]]
}, null, 2);

export const BLOCK_SIZE = 50;

export const SOURCES = {
  prosit: {
    label: "Prosits retour (CESI)",
    hint: "Tes prosits retour en PDF : Claude écrit les questions à partir du cours qu'ils contiennent.",
    counted: true,
    task: `Les documents joints sont des prosits retour (méthode PBL du CESI). Ils contiennent les mots-clés et leurs définitions, le contexte, la problématique, les hypothèses validées (✔), partiellement validées (◐) ou invalidées (✘) avec leur justification, les AAV (acquis d'apprentissage visés) et le compte rendu (CER). Ils sont le cours sur lequel l'étudiant sera évalué.
- Écris exactement {N} questions de QCM sur les notions de ces prosits, réparties sur tous les prosits joints selon la quantité de contenu de chacun.
- Interroge en priorité : les définitions des mots-clés, les justifications des hypothèses (une hypothèse ✘ ou ◐ fait un très bon piège), les AAV, et le contenu technique du CER (protocoles, ports, commandes, configurations, comparaisons, avantages et limites).
- Aucune question sur l'organisation du prosit : rôles, prénoms, dates, numéros de prosit, livrables, nom de l'entreprise du scénario ou détails de l'histoire. Le scénario peut servir de mise en situation (« Une entreprise veut… ») si la question porte sur une notion.
- Si un prosit est succinct sur une notion, complète avec les connaissances de cours standard sur cette même notion, sans contredire le prosit et sans sortir de son sujet.
- 4 propositions par question, des distracteurs plausibles (confusions classiques entre notions voisines), aucune question ambiguë, du plus simple au plus difficile.
- Environ un tiers des questions avec plusieurs bonnes réponses ("type": "multiple").
- Pas deux questions qui testent la même chose.
- "tags" : le numéro du prosit d'où vient la notion (« Prosit 5 ») puis la notion (« DMZ »).
- Chaque "explanation" justifie la bonne réponse et dit pourquoi le piège principal est faux.`
  },
  copie: {
    label: "Copie de QCM corrigée",
    hint: "Ta copie ou un sujet avec sa correction, en PDF ou en captures.",
    task: `Le ou les documents joints contiennent des QCM avec leur correction (par exemple une copie d'examen corrigée).
- Recopie CHAQUE question, dans l'ordre, sans en inventer ni en oublier, avec toutes ses propositions dans leur ordre d'origine.
- La bonne réponse est celle de la correction (« réponse attendue », case cochée dans la colonne de correction), pas forcément celle cochée par le candidat.
- Si le document indique « réponse unique » ou « réponses multiples », reprends-le dans "type".
- Reprends le commentaire du correcteur dans "explanation" s'il existe, sinon écris une explication courte.
- Si une correction officielle est manifestement fausse, mets la vraie bonne réponse dans "answers" et commence "explanation" par « Correction officielle contestée : ».`
  },
  cours: {
    label: "Cours ou notes",
    hint: "Un cours, un TD, des slides : Claude écrit des questions dessus.",
    counted: true,
    task: `À partir du ou des documents joints (cours, TD, notes), écris exactement {N} questions de QCM qui couvrent les notions importantes, du plus simple au plus difficile.
- 4 ou 5 propositions par question, des distracteurs plausibles (erreurs classiques), aucune question ambiguë.
- Environ un tiers des questions avec plusieurs bonnes réponses ("type": "multiple").
- Mélange questions de cours, calculs courts et lecture de code si le sujet s'y prête.
- Chaque "explanation" justifie la bonne réponse et dit pourquoi le piège principal est faux.`
  },
  texte: {
    label: "Questions collées",
    hint: "Tu colles les questions et réponses en texte sous le prompt.",
    task: `Les questions sont collées à la fin de ce message, avec leurs réponses.
- Convertis-les toutes au format ci-dessous, sans modifier leur sens ni l'ordre des propositions.
- Si une réponse n'est pas donnée, déduis-la et signale-le dans "explanation" par « Réponse déduite : ».`
  }
};

export function buildPrompt({ source = "prosit", count = 100, title = "" }) {
  const s = SOURCES[source] || SOURCES.prosit;
  const task = s.task.replace("{N}", String(count));
  const blocks = Math.ceil(count / BLOCK_SIZE);
  const split = s.counted
    ? blocks > 1
      ? `Écris les ${count} questions en ${blocks} blocs \`\`\`json successifs de ${BLOCK_SIZE} questions au plus. Chaque bloc est un paquet complet avec le même "deck.title" suivi de « (1/${blocks}) », « (2/${blocks}) »…, et les "id" continuent d'un bloc à l'autre (le 2e bloc commence à q${BLOCK_SIZE + 1}). L'application réunit les blocs en un seul paquet.`
      : `Écris les ${count} questions dans un seul bloc \`\`\`json.`
    : `Au-delà de ${BLOCK_SIZE} questions, fais plusieurs blocs \`\`\`json successifs avec le même "deck.title" suivi de « (1/2) », « (2/2) »…, et des "id" qui continuent d'un bloc à l'autre. L'application réunit les blocs en un seul paquet.`;
  return `Tu prépares un paquet de QCM pour l'application CCTL Trainer.

TÂCHE
${task}

FORMAT DE SORTIE
Réponds uniquement avec des blocs de code \`\`\`json, sans texte avant, entre ou après. Chaque bloc suit exactement ce modèle :
${FORMAT_SPEC}

RÈGLES
1. "format" vaut toujours "cctl-trainer/v1".${title ? `\n2. "deck.title" vaut "${title}".` : `\n2. "deck.title" : un titre court et précis (matière + chapitre, nom de l'épreuve ou du bloc de prosits).`}
3. "answers" liste les index des bonnes réponses en partant de 0 : A = 0, B = 1, C = 2, D = 3, E = 4.
4. "type" vaut "single" s'il y a une seule bonne réponse, "multiple" sinon.
5. Formules en LaTeX entre $…$ (ou $$…$$ pour une formule seule). Dans le JSON, double chaque antislash : "$\\\\frac{1}{2}$".
6. Code sur plusieurs lignes : entre \`\`\` placés sur leurs propres lignes, avec \\n pour les retours à la ligne et l'indentation d'origine. Code court dans une phrase : \`x = 1\`.
7. Tableau : en Markdown (| a | b |). Figure ou graphe : décris-le précisément dans l'énoncé (liste des sommets et arêtes avec poids, valeurs lues sur la courbe) au lieu de l'omettre.
8. "id" unique par question : q1, q2, q3…
9. ${split}
10. Si ta réponse va être coupée par sa longueur, termine proprement le bloc en cours, puis écris seulement : « Écris continue pour la suite. » Quand on t'écrit « continue », reprends au bloc suivant sans répéter les questions déjà écrites.
11. Avant de répondre, vérifie : JSON valide, chaque index de "answers" existe dans "choices", aucune question oubliée${s.counted ? `, exactement ${count} questions au total` : ""}.

EXEMPLE DE SORTIE
\`\`\`json
${EXAMPLE_OUT}
\`\`\`${source === "texte" ? "\n\nQUESTIONS\n[colle tes questions ici]" : ""}`;
}
