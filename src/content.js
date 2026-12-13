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
  copie: {
    label: "Copie de CCTL corrigée",
    hint: "Ta copie de CCTL (ou tout QCM corrigé) en PDF ou en captures, même en anglais. Claude la recopie, tu peux demander des questions en plus.",
    extra: true,
    task: `Le ou les documents joints sont des copies corrigées de CCTL (QCM d'examen) : pour chaque question, l'énoncé, les propositions A, B, C…, la colonne « Réponse attendue » (la correction) et la colonne « Réponse saisie » (ce que le candidat a coché).
- {PLAN}
- Recopie CHAQUE question du CCTL, dans l'ordre, sans en oublier, avec toutes ses propositions dans leur ordre d'origine. Ajoute le tag « CCTL ».
- La bonne réponse est celle de la colonne « Réponse attendue », jamais celle de « Réponse saisie ».
- Reprends « réponse unique » ou « réponses multiples » dans "type".
- Question d'association (« Élément à associer » / « Réponse attendue ») : transforme-la en une question à réponse unique par élément à associer, dans l'ordre. Énoncé : la consigne adaptée à l'élément (« Quelle est la mission principale du RSSI ? »). Propositions : toutes les descriptions de la colonne « Réponse attendue », dans l'ordre du tableau. "id" : q4a, q4b… pour la question 4. Tag « association ».
- Explication : reprends le commentaire du correcteur s'il existe, sinon écris une explication courte qui justifie la bonne réponse.
- Si une correction officielle est manifestement fausse, mets la vraie bonne réponse dans "answers" et commence "explanation" par « Correction officielle contestée : » suivi de la réponse officielle et de la raison.
- Corrige les fautes de frappe évidentes de l'énoncé, mais garde telles quelles celles des propositions fausses (elles peuvent être un piège).
{TRAINING}
- Ne recopie jamais le nom du candidat, ses notes ni ses réponses.
- "deck.title" : la matière et « CCTL », sans le préfixe de langue (« EN - S.I. - Système d'information (CCTL) » devient « S.I. · Système d'information · CCTL »). "deck.subject" : la matière.`
  },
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
    extra: true,
    task: `Les questions sont collées à la fin de ce message, avec leurs réponses.
- Convertis-les toutes au format ci-dessous, sans modifier leur sens ni l'ordre des propositions.
{TRAINING}
- Si une réponse n'est pas donnée, déduis-la et signale-le dans "explanation" par « Réponse déduite : ».`
  }
};

export function buildPrompt({ source = "copie", count = 100, extra = 0, title = "" }) {
  const s = SOURCES[source] || SOURCES.copie;
  const doc = source === "copie" ? "du CCTL" : "du document";
  // Copie de CCTL / questions collées : seulement leurs questions, sauf si l'utilisateur en demande en plus.
  const plan = extra
    ? `Le paquet contient toutes les questions ${doc}, puis exactement ${extra} questions d'entraînement en plus.`
    : `Le paquet contient exactement les questions ${doc}, ni plus ni moins.`;
  const training = extra
    ? `- Questions en plus : ajoute exactement ${extra} nouvelles questions dans le même style et le même niveau, sur les notions ${doc} et les notions voisines du programme de cette matière. Varie les angles : définitions, mises en situation, commandes, comparaisons, pièges classiques. Aucune ne doit reprendre une question ${doc}. Ajoute-leur le tag « Entraînement ».`
    : `- N'ajoute aucune question qui ne figure pas ${source === "copie" ? "dans le CCTL" : "dans le document"}.`;
  const task = s.task.replaceAll("{N}", String(count)).replace("{PLAN}", plan).replace("{TRAINING}", training);
  const big = s.counted ? count > BLOCK_SIZE : extra > 0;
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
Livre le paquet sous forme d'UN fichier .json à télécharger, pas en texte dans ta réponse :
- Crée le fichier avec ton outil d'exécution de code : construis les questions dans un script Python, puis écris-les avec json.dump(paquet, f, ensure_ascii=False, indent=2). Le JSON est ainsi toujours valide. Écris les formules LaTeX dans des chaînes brutes (r"$\\frac{1}{2}$") : json.dump double les antislashs tout seul.
- Le fichier contient un seul paquet avec toutes les questions${big ? ` (ajoute-les au script par lots de ${BLOCK_SIZE} si besoin, mais livre un seul fichier)` : ""}. Nom du fichier : le titre du paquet en minuscules, sans accents, mots séparés par des tirets, par exemple « si-systeme-d-information-cctl.json ».
- Avant de livrer, recharge le fichier avec json.load et vérifie : nombre de questions, chaque index de "answers" existe dans "choices", aucun "id" en double.
- Dans ta réponse, écris seulement le lien du fichier et une ou deux phrases : nombre de questions, et les corrections officielles contestées s'il y en a.
- Seulement si tu ne peux pas créer de fichier : réponds avec des blocs de code \`\`\`json, sans texte autour (voir règles 10 et 11).
Le fichier suit exactement ce modèle :
${FORMAT_SPEC}

RÈGLES
1. "format" vaut toujours "cctl-trainer/v1".${title ? `\n2. "deck.title" vaut "${title}".` : `\n2. "deck.title" : un titre court et précis (matière + chapitre, nom de l'épreuve ou du bloc de prosits).`}
3. Tout le paquet est en français. Si le document est en anglais (ou dans une autre langue), traduis énoncés, propositions et explications en français correct et naturel. Garde tels quels les commandes, le code, les noms de cmdlets, de paramètres, de produits et les sigles (DNS, GPO, SIEM). Pour un terme technique, utilise le terme français courant et ajoute l'anglais entre parenthèses quand il aide à le reconnaître : « enregistrement SRV (SRV record) », « Lecture et exécution (Read & Execute) ».
4. "answers" liste les index des bonnes réponses en partant de 0 : A = 0, B = 1, C = 2, D = 3, E = 4.
5. "type" vaut "single" s'il y a une seule bonne réponse, "multiple" sinon.
6. Formules en LaTeX entre $…$ (ou $$…$$ pour une formule seule). Si tu écris le JSON à la main, double chaque antislash : "$\\\\frac{1}{2}$".
7. Code sur plusieurs lignes : entre \`\`\` placés sur leurs propres lignes, avec \\n pour les retours à la ligne et l'indentation d'origine. Code court dans une phrase : \`x = 1\`.
8. Tableau : en Markdown (| a | b |). Figure ou graphe : décris-le précisément dans l'énoncé (liste des sommets et arêtes avec poids, valeurs lues sur la courbe) au lieu de l'omettre.
9. "id" unique par question : q1, q2, q3… (q4a, q4b… pour une association découpée).
10. Réponse en texte seulement (sans fichier) : ${split}
11. Réponse en texte seulement : si ta réponse va être coupée par sa longueur, termine proprement le bloc en cours, puis écris seulement : « Écris continue pour la suite. » Quand on t'écrit « continue », reprends au bloc suivant sans répéter les questions déjà écrites.
12. Avant de livrer, vérifie : JSON valide, chaque index de "answers" existe dans "choices", aucune question oubliée, ${s.counted ? `exactement ${count} questions au total` : `toutes les questions ${doc}${extra ? ` plus exactement ${extra} questions d'entraînement` : ", aucune en plus"}`}.

EXEMPLE DE CONTENU DU FICHIER
\`\`\`json
${EXAMPLE_OUT}
\`\`\`${source === "texte" ? "\n\nQUESTIONS\n[colle tes questions ici]" : ""}`;
}
