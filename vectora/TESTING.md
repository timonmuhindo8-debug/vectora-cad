# VECTORA — Reprendre les tests

Ce document décrit l'état exact de la suite de tests et la procédure pour la reprendre.

## 1. Lancer les tests

```bash
npm install
npm run verify          # syntaxe + cohérence des imports + tests unitaires
npm run test:e2e        # Playwright (nécessite un navigateur)
```

`npm run verify` enchaîne trois contrôles :

1. `npm run check` — `node --check` sur les 11 modules JavaScript.
2. `npm run check:imports` — résolution de chaque import relatif et vérification que chaque symbole importé est réellement exporté.
3. `npm test` — la suite `node:test`.

## 2. Répartition des 132 tests unitaires

| Fichier | Tests | Ce qu'il couvre |
|---|---|---|
| `test/geometry.test.js` | 22 | distances, cercles circonscrits, arcs, bbox, transformations, hit-test, cotations, intersections, miroir, décalage, longueurs |
| `test/doc.test.js` | 12 | entités, calques, verrouillage, historique 120 niveaux, sérialisation, identifiants |
| `test/exporters.test.js` | 10 | DXF R12 aller-retour, SVG, échappement XML, arcs > 180° |
| `test/grips.test.js` | 15 | poignées par type, application, réseaux rectangulaire et polaire |
| `test/cad.test.js` | 34 | découpage, prolongement, raccordement, hachures, blocs, 5 types de cotation |
| `test/pdf.test.js` | 18 | structure PDF, xref, formats de page, OCG, couleurs, WinAnsi, Bézier |
| `test/symbols.test.js` | 14 | intégrité de la bibliothèque, insertion, rotation, échelle |
| `test/spatial-filter.test.js` | 7 | invariant du pré-filtre bbox (accrochage, sélection, arcs, textes, blocs) |
| **Total** | **132** | |

Les 30 tests Playwright de `tests/e2e/app.spec.js` sont comptés séparément : ils ne font pas partie de `npm test`.

## 3. État réel des exécutions

**Distinction importante** : les nombres ci-dessous ne mesurent pas la même chose.

- **79** = contrôles exécutés dans un bac à sable JavaScript pendant la conception, sur du code recopié. Ce ne sont **pas** les fichiers de test du dépôt.
- **132** = tests réellement présents dans le dépôt, exécutables par `npm test` (comptés par recherche des `test(` en début de ligne).
- **93** = ancien chiffre inscrit dans le README, devenu faux après l'ajout des tests `cad`, `pdf`, `symbols` et `spatial-filter`. Corrigé.

| Suite | Exécutée par `npm test` ? |
|---|---|
| Les 132 tests unitaires | **non — jamais exécutés dans cet environnement** |
| Les 30 tests Playwright | **non — aucun navigateur disponible** |

Aucun test du dépôt n'a été exécuté à ce jour. Les 79 contrôles du bac à sable portaient sur des copies de fonctions, pas sur les fichiers de test.

## 4. Ce qui reste à vérifier

| Élément | Raison |
|---|---|
| `npm run verify` | aucun terminal disponible |
| Playwright (3 profils) | aucun navigateur |
| Export PNG | dépend de `canvas.toBlob` |
| Gestes tactiles | aucun appareil |
| Rendu canvas et 3D | aucun moteur graphique |
| Performance sur grand dessin | benchmark non autorisé |

## 5. Reprendre la vérification

1. Exécuter `npm run verify` et conserver la sortie complète.
2. Si des tests échouent, transmettre le message exact — pas seulement le nom du test.
3. Corriger, puis relancer **uniquement** les fichiers concernés :

```bash
node --test test/spatial-filter.test.js
node --test test/cad.test.js
```

4. Pour les tests navigateur :

```bash
npx playwright install --with-deps chromium
npx playwright test --project=desktop-chromium
npx playwright show-report
```

## 6. Correctifs appliqués et non encore couverts par un test exécuté

| Correctif | Fichier | Test associé |
|---|---|---|
| Cache du service worker `v2.2.0` | `public/sw.js` | aucun (vérifiable seulement en navigateur) |
| Précache complet (`cad`, `pdf`, `symbols`) | `public/sw.js` | aucun |
| `/api/health` en `2.2.0` | `src/index.js` | aucun |
| `env.DB` retiré | `src/index.js` | aucun |
| `purpose: "any"` | `manifest.webmanifest` | aucun |
| Pré-filtre bbox accrochage | `public/js/app.js` | `spatial-filter.test.js` (non exécuté) |
| Pré-filtre bbox sélection | `public/js/app.js` | `spatial-filter.test.js` (non exécuté) |
| bbox d'arc incluant le centre | `public/js/app.js` | `spatial-filter.test.js` (non exécuté) |

## 7. Règle de comptage

Un test n'est déclaré réussi que si sa sortie d'exécution est disponible. Aucun test non exécuté n'est compté comme réussi, ni dans ce document, ni dans les rapports.
