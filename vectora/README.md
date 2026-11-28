# VECTORA — Studio de dessin technique 2D / 3D

Application de conception assistée par ordinateur (CAO) fonctionnelle, déployée sur **Cloudflare Workers**.
Identité, interface et code entièrement originaux — aucune reprise d'AutoCAD.

## Démarrage

```bash
npm install
npm run dev      # http://localhost:8787
npm run deploy   # publication sur *.workers.dev
npm test         # suite de tests unitaires
npm run verify   # contrôle syntaxique + tests
```

Aucune dépendance à l'exécution : moteur en JavaScript natif (modules ES), sans étape de build.

## Architecture

```
src/index.js              Worker : sert les assets + API /api/health
public/index.html         Structure de l'interface
public/styles.css         Identité visuelle (nuit technique / ambre / cyan)
public/manifest.webmanifest  PWA : installation sur mobile et tablette
public/sw.js              Service worker : fonctionnement hors ligne
public/js/geometry.js     Noyau géométrique (intersections, accrochage, transformations)
public/js/doc.js          Modèle de document : entités, calques, unités, historique
public/js/renderer.js     Moteur de rendu Canvas 2D (grille, cotes, sélection)
public/js/tools.js        Machine à états des outils (dessin, sélection, modification)
public/js/exporters.js    Export SVG / DXF / PNG / PDF, import DXF
public/js/view3d.js       Vue 3D filaire avec extrusion
public/js/app.js          Orchestration, panneaux, menus, commandes, raccourcis
test/                     Tests unitaires (node:test)
.github/workflows/ci.yml  Intégration continue + déploiement
```

## Fonctionnalités

**Dessin 2D** — ligne chaînée, polyligne, rectangle, cercle, arc 3 points, texte, cote linéaire.

**Modification** — sélection au clic ou au cadre, déplacement par glisser, copie, rotation,
mise à l'échelle, **miroir** (axe à deux points), **décalage** (par point de passage),
suppression, annuler/rétablir (120 niveaux).

**Édition directe** — chaque objet sélectionné affiche ses poignées : extrémités, sommets,
coins, centre, rayon, angles d'arc, décalage de cote. Glissez une poignée pour modifier
la géométrie sans passer par le panneau de propriétés.

**Réseaux** — répétition **rectangulaire** (colonnes, lignes, espacements) et **polaire**
(nombre d'éléments, angle total, centre), avec rotation des copies.

**Cotation professionnelle** — linéaire (horizontale/verticale), alignée, angulaire, rayon, diamètre.
Style global réglable : hauteur de texte, taille des flèches, décimales, suffixe d'unité.
Chaque cote reste éditable par ses poignées.

**Outils CAO** — **découper** (TRIM) sur lignes, cercles et arcs ; **prolonger** (EXTEND) jusqu'à la
première limite ; **raccordement** (FILLET) circulaire entre deux lignes avec ajustement automatique.

**Hachures** — motif de lignes parallèles découpé par le contour (rectangle, polyligne fermée, cercle),
angle et espacement réglables.

**Blocs et groupes** — création d'un bloc depuis une sélection, insertion multiple avec rotation et
échelle, décomposition ; groupement d'objets pour une sélection solidaire.

**Précision** — accrochage aux extrémités, milieux, centres, quadrants et **intersections** ;
mode orthogonal ; grille adaptative ; saisie `100,50`, `@50,0`, `@100<45` ; valeur numérique
directe pendant un déplacement, une rotation ou une mise à l'échelle.

**Calques** — création, renommage, couleur, visibilité, verrouillage, calque actif.

**Propriétés** — édition numérique de la géométrie, du calque, de la couleur et de l'épaisseur.

**Fichiers** — projets locaux, import JSON et DXF, export SVG, DXF R12, PNG, PDF.

**3D** — vue filaire avec extrusion des formes fermées, rotation, vues dessus/face/côté/iso.

**Mobile** — interface adaptative, panneaux en tiroirs, gestes tactiles, installation PWA.

**Thèmes** — thème sombre et thème clair, appliqués à l'interface et au plan de dessin.

**Récupération** — sauvegarde automatique toutes les 20 s ; au démarrage, l'application propose de
restaurer la session après une fermeture inattendue.

## Commandes

`LIGNE` `POLYLIGNE` `RECTANGLE` `CERCLE` `ARC` `TEXTE` `COTE` `MESURE` `EFFACER`
`DEPLACER` `COPIER` `TOURNER` `ECHELLE` `MIROIR` `DECALAGE` `RESEAU` `RESEAUPOLAIRE`
`ANNULER` `RETABLIR` `ZOOM` `SAUVER` `OUVRIR` `3D`

## Raccourcis

`S` sélection · `L` ligne · `P` polyligne · `R` rectangle · `C` cercle · `A` arc · `T` texte · `D` cote · `M` mesurer
`Suppr` supprimer · `Ctrl+Z` / `Ctrl+Y` · `Ctrl+S` enregistrer · `F3` accrochage · `F6` 3D · `F7` grille · `F8` orthogonal · `Échap` terminer

## Tests

```bash
npm test
```

132 tests couvrent le noyau géométrique (distances, intersections, transformations, cotations),
le modèle de document (calques, historique, sérialisation), les exports (DXF aller-retour, SVG, PDF),
les poignées et réseaux, les outils CAO (découpage, prolongement, raccordement, hachures, blocs),
la bibliothèque de symboles et le pré-filtre spatial de l'accrochage.

Voir `TESTING.md` pour le détail par fichier et l'état réel des exécutions.

## Évolution 3D

`view3d.js` consomme le même modèle d'entités que la 2D. Pour passer à la modélisation volumique :
ajouter une propriété `height` par entité, remplacer le rendu filaire par un rendu de faces
(tri + élimination des faces cachées), puis exposer les opérations booléennes dans `tools.js`.
