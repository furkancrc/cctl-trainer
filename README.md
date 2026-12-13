# CCTL Trainer

Entraînement aux QCM par paquets : une carte ratée repart en fin de paquet jusqu'à ce qu'elle soit juste.
En ligne sur https://cctl.ciraci.fr

- **Modes** : apprendre par paquets (5 à 20 cartes), cartes recto verso, points faibles, examen blanc noté sur 20, sprint de 5 minutes.
- **Mixte** : coche plusieurs paquets pour les réviser ensemble.
- **Questions** : importées en JSON (collées ou en fichiers). La page « Ajouter un paquet » guide en 3 étapes : choisir son document, copier le prompt en ouvrant Claude, coller sa réponse. Le prompt qui fait produire ce JSON à Claude à partir d'une copie de CCTL corrigée (traduite en français si elle est en anglais), de prosits retour, d'un cours ou d'une liste de questions.
- **Données** : tout reste dans le navigateur (IndexedDB pour les paquets, localStorage pour la progression). Aucun serveur applicatif, aucun compte.

## Format `cctl-trainer/v1`

```json
{
  "format": "cctl-trainer/v1",
  "deck": { "title": "Probabilités · TD 3", "subject": "Mathématiques", "description": "…" },
  "questions": [
    {
      "id": "q1",
      "type": "single",
      "question": "On lance deux dés. Probabilité d'une somme égale à 7 ?",
      "choices": ["$\\frac{1}{6}$", "$\\frac{1}{12}$", "$\\frac{7}{36}$"],
      "answers": [0],
      "explanation": "6 issues favorables sur 36.",
      "tags": ["probabilités"]
    }
  ]
}
```

| Champ | Obligatoire | Règle |
|---|---|---|
| `deck.title` | oui | Nom du paquet. Le même contenu réimporté remplace l'ancien. |
| `questions[].question` | oui (ou `image`) | Texte riche, voir plus bas. |
| `questions[].choices` | oui | 2 à 8 propositions : texte, ou `{ "text": "…", "image": "…" }`. |
| `questions[].answers` | oui | Index des bonnes réponses à partir de 0 (A = 0). Les lettres `"A"`, `"B"` sont aussi acceptées. |
| `questions[].type` | non | `single` ou `multiple`, déduit de `answers` s'il manque. |
| `questions[].explanation` | non | Affichée après la réponse. |
| `image`, `explanationImage` | non | URL `https://` ou image `data:image/…`. |
| `id`, `tags` | non | `id` unique dans le paquet (sinon `q1`, `q2`…). |

Texte riche : LaTeX entre `$…$` ou `$$…$$` (KaTeX), code en bloc entre ```` ``` ```` sur leurs propres lignes, code en ligne entre `` ` ``, tableaux Markdown `| a | b |`, `**gras**`.
L'import accepte aussi une liste de paquets, une réponse de Claude copiée telle quelle avec un ou plusieurs blocs ```` ```json ````, et signale chaque erreur avec le numéro de la question.
Les paquets dont le titre finit par « (1/2) », « (2/2) »… sont réunis en un seul paquet ; le prompt demande des blocs de 50 questions au plus (100 questions par défaut, réglable de 5 à 300).

## Développement

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/
```

Code : `src/format.js` (lecture et validation du format), `src/content.js` (prompt et paquet d'exemple), `src/render.js` (texte riche), `src/main.js` (écrans et modes), `src/store.js` (stockage).

Ne pas committer de paquets personnels : le dossier `paquets/` est ignoré.

## Déploiement (Coolify)

Image Docker multi-étapes (`Dockerfile`) : build Vite puis nginx sur le port **80**. Health check : `GET /healthz` → `200`.
