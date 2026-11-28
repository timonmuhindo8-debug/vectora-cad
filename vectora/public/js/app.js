/**
 * VECTORA — application principale
 * Orchestration : document, rendu, outils, panneaux, fichiers, commandes.
 */

import { Doc, UNITS } from "./doc.js";
import { Renderer, applyTheme } from "./renderer.js";
import { Tools } from "./tools.js";
import * as G from "./geometry.js";
import * as EX from "./exporters.js";
import { expandInsert, blockDefinition } from "./cad.js";
import { toPDFBlob } from "./pdf.js";
import { SYMBOLS, SYMBOL_CATEGORIES, symbolBlock } from "./symbols.js";
import { View3D } from "./view3d.js";

/* ------------------------------------------------------------------ */
/* Icônes                                                              */
/* ------------------------------------------------------------------ */

const ICONS = {
  select: '<path d="M5 3l7 17 2.4-6.6L21 11z"/>',
  line: '<path d="M4 20L20 4"/>',
  polyline: '<path d="M3 19l5-9 5 5 8-11"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  arc: '<path d="M4 18A10 10 0 0 1 20 10"/>',
  text: '<path d="M5 6h14M12 6v13"/>',
  dim: '<path d="M4 7v10M20 7v10M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3"/>',
  measure: '<path d="M3 14l11-11 7 7-11 11z"/><path d="M7 10l2 2M10 7l2 2M13 4l2 2"/>',
  move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/>',
  scale: '<path d="M4 20V9M4 20h11"/><path d="M4 20L20 4"/><path d="M15 4h5v5"/>',
  mirror: '<path d="M12 3v18" stroke-dasharray="3 3"/><path d="M9 7L4 12l5 5z"/><path d="M15 7l5 5-5 5z"/>',
  offset: '<path d="M4 18h16"/><path d="M4 10h16"/><path d="M12 15v-3"/><path d="M10 13l2-2 2 2"/>',
  arrayRect: '<rect x="3" y="3" width="5" height="5" rx="1"/><rect x="10" y="3" width="5" height="5" rx="1"/><rect x="17" y="3" width="4" height="5" rx="1"/><rect x="3" y="10" width="5" height="5" rx="1"/><rect x="10" y="10" width="5" height="5" rx="1"/><rect x="17" y="10" width="4" height="5" rx="1"/>',
  arrayPolar: '<circle cx="12" cy="12" r="2"/><circle cx="12" cy="4" r="1.6"/><circle cx="19" cy="8" r="1.6"/><circle cx="19" cy="16" r="1.6"/><circle cx="12" cy="20" r="1.6"/><circle cx="5" cy="16" r="1.6"/><circle cx="5" cy="8" r="1.6"/>',
  dimAligned: '<path d="M5 19L19 5"/><path d="M5 14v5h5M14 5h5v5"/>',
  dimAngular: '<path d="M4 20h16M4 20L18 6"/><path d="M12 20a8 8 0 0 0-2.3-5.6"/>',
  dimRadius: '<circle cx="11" cy="13" r="7"/><path d="M11 13l7-7M14 6h4v4"/>',
  dimDiameter: '<circle cx="12" cy="12" r="8"/><path d="M6 18L18 6M14 6h4v4M10 18H6v-4"/>',
  trim: '<path d="M4 4l16 16M20 4L4 20"/><circle cx="12" cy="12" r="2.5"/>',
  extend: '<path d="M4 12h9"/><path d="M13 12h7M17 9l3 3-3 3"/><path d="M4 6v12"/>',
  fillet: '<path d="M4 20V10a6 6 0 0 1 6-6h10"/><path d="M4 20h16" stroke-dasharray="2 3"/>',
  hatch: '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 12l8-8M4 20L20 4M12 20l8-8"/>',
  block: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.6"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 6.2A9.9 9.9 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.3 4M6.3 8.2A17 17 0 0 0 2 12s3.5 6 10 6a9.6 9.6 0 0 0 4-.9"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
};

/* ------------------------------------------------------------------ */
/* Définitions                                                         */
/* ------------------------------------------------------------------ */

const TOOLS = [
  { id: "select", label: "Sélection (S)", icon: "select" },
  { div: true },
  { id: "line", label: "Ligne (L)", icon: "line" },
  { id: "polyline", label: "Polyligne (P)", icon: "polyline" },
  { id: "rect", label: "Rectangle (R)", icon: "rect" },
  { id: "circle", label: "Cercle (C)", icon: "circle" },
  { id: "arc", label: "Arc 3 points (A)", icon: "arc" },
  { div: true },
  { id: "text", label: "Texte (T)", icon: "text" },
  { id: "dim", label: "Cote linéaire (D)", icon: "dim" },
  { id: "dim-aligned", label: "Cote alignée", icon: "dimAligned" },
  { id: "dim-angular", label: "Cote angulaire", icon: "dimAngular" },
  { id: "dim-radius", label: "Cote de rayon", icon: "dimRadius" },
  { id: "dim-diameter", label: "Cote de diamètre", icon: "dimDiameter" },
  { id: "measure", label: "Mesurer (M)", icon: "measure" },
  { div: true },
  { id: "trim", label: "Découper (TR)", icon: "trim" },
  { id: "extend", label: "Prolonger (EX)", icon: "extend" },
  { id: "fillet", label: "Raccordement (F)", icon: "fillet" },
  { id: "hatch", label: "Hachures (H)", icon: "hatch" },
  { id: "block-insert", label: "Insérer un bloc", icon: "block" },
  { div: true },
  { id: "move", label: "Déplacer", icon: "move", op: "move" },
  { id: "copy", label: "Copier", icon: "copy", op: "copy" },
  { id: "rotate", label: "Tourner", icon: "rotate", op: "rotate" },
  { id: "scale", label: "Échelle", icon: "scale", op: "scale" },
  { id: "mirror", label: "Miroir", icon: "mirror", op: "mirror" },
  { id: "offset", label: "Décalage", icon: "offset", op: "offset" },
  { id: "array-rect", label: "Réseau rectangulaire", icon: "arrayRect", cmd: "array-rect" },
  { id: "array-polar", label: "Réseau polaire", icon: "arrayPolar", cmd: "array-polar" },
  { div: true },
  { id: "delete", label: "Supprimer (Suppr)", icon: "trash", cmd: "delete" },
];

const MENUS = {
  Fichier: [
    { label: "Nouveau projet", key: "Ctrl+N", action: "new" },
    { label: "Ouvrir un projet…", key: "Ctrl+O", action: "open" },
    { sep: true },
    { label: "Enregistrer", key: "Ctrl+S", action: "save" },
    { label: "Enregistrer sous…", action: "saveAs" },
    { sep: true },
    { label: "Importer (DXF / VECTORA)…", action: "import" },
    { label: "Exporter en SVG", action: "export-svg" },
    { label: "Exporter en DXF", action: "export-dxf" },
    { label: "Exporter en PNG", action: "export-png" },
    { label: "Exporter en PDF", action: "export-pdf" },
  ],
  Édition: [
    { label: "Annuler", key: "Ctrl+Z", action: "undo" },
    { label: "Rétablir", key: "Ctrl+Y", action: "redo" },
    { sep: true },
    { label: "Tout sélectionner", key: "Ctrl+A", action: "selectAll" },
    { label: "Supprimer la sélection", key: "Suppr", action: "delete" },
    { sep: true },
    { label: "Déplacer", action: "op-move" },
    { label: "Copier", action: "op-copy" },
    { label: "Tourner", action: "op-rotate" },
    { label: "Échelle", action: "op-scale" },
    { label: "Miroir", action: "op-mirror" },
    { label: "Décalage", action: "op-offset" },
    { label: "Réseau rectangulaire…", action: "array-rect" },
    { label: "Réseau polaire…", action: "array-polar" },
  ],
  Affichage: [
    { label: "Zoom avant", action: "zoom-in" },
    { label: "Zoom arrière", action: "zoom-out" },
    { label: "Zoom étendu", action: "zoom-fit" },
    { sep: true },
    { label: "Grille", key: "F7", action: "toggle-grid" },
    { label: "Accrochage aux objets", key: "F3", action: "toggle-snap" },
    { label: "Accrochage grille", action: "toggle-gridsnap" },
    { label: "Mode orthogonal", key: "F8", action: "toggle-ortho" },
    { sep: true },
    { label: "Vue 3D", key: "F6", action: "3d" },
  ],
  Insertion: [
    { label: "Texte", action: "tool-text" },
    { label: "Cote linéaire", action: "tool-dim" },
    { label: "Cote alignée", action: "tool-dim-aligned" },
    { label: "Cote angulaire", action: "tool-dim-angular" },
    { label: "Cote de rayon", action: "tool-dim-radius" },
    { label: "Cote de diamètre", action: "tool-dim-diameter" },
    { sep: true },
    { label: "Hachures", action: "tool-hatch" },
    { label: "Bibliothèque de symboles…", action: "symbols" },
    { label: "Créer un bloc…", action: "block-create" },
    { label: "Insérer un bloc…", action: "block-insert" },
    { label: "Décomposer un bloc", action: "block-explode" },
  ],
  Outils: [
    { label: "Gestion des calques", action: "focus-layers" },
    { label: "Style de cotation…", action: "dim-style" },
    { label: "Grouper", action: "group" },
    { label: "Dégrouper", action: "ungroup" },
    { sep: true },
    { label: "Thème sombre", action: "theme-dark" },
    { label: "Thème clair", action: "theme-light" },
    { sep: true },
    { label: "Unités : millimètres", action: "units-mm" },
    { label: "Unités : centimètres", action: "units-cm" },
    { label: "Unités : mètres", action: "units-m" },
    { sep: true },
    { label: "Aide et raccourcis", action: "help" },
  ],
};

const COMMANDS = {
  LIGNE: "tool-line", LINE: "tool-line", L: "tool-line",
  POLYLIGNE: "tool-polyline", PLINE: "tool-polyline", PL: "tool-polyline", P: "tool-polyline",
  RECTANGLE: "tool-rect", RECT: "tool-rect", REC: "tool-rect", R: "tool-rect",
  CERCLE: "tool-circle", CIRCLE: "tool-circle", C: "tool-circle",
  ARC: "tool-arc", A: "tool-arc",
  TEXTE: "tool-text", TEXT: "tool-text", T: "tool-text",
  COTE: "tool-dim", DIM: "tool-dim", D: "tool-dim",
  MESURE: "tool-measure", MEASURE: "tool-measure", M: "tool-measure",
  SELECTION: "tool-select", SELECT: "tool-select", S: "tool-select",
  EFFACER: "delete", ERASE: "delete", EFF: "delete", E: "delete",
  DEPLACER: "op-move", MOVE: "op-move",
  COPIER: "op-copy", COPY: "op-copy", CO: "op-copy",
  TOURNER: "op-rotate", ROTATE: "op-rotate", RO: "op-rotate",
  ECHELLE: "op-scale", SCALE: "op-scale", SC: "op-scale",
  MIROIR: "op-mirror", MIRROR: "op-mirror", MI: "op-mirror",
  DECALAGE: "op-offset", OFFSET: "op-offset", DEC: "op-offset", O: "op-offset",
  RESEAU: "array-rect", RECTARRAY: "array-rect", AR: "array-rect",
  RESEAUPOLAIRE: "array-polar", POLARARRAY: "array-polar", AP: "array-polar",
  COTEALIGNEE: "tool-dim-aligned", DIMALIGNED: "tool-dim-aligned", DAL: "tool-dim-aligned",
  COTEANGULAIRE: "tool-dim-angular", DIMANGULAR: "tool-dim-angular", DAN: "tool-dim-angular",
  COTERAYON: "tool-dim-radius", DIMRADIUS: "tool-dim-radius", DRA: "tool-dim-radius",
  COTEDIAMETRE: "tool-dim-diameter", DIMDIAMETER: "tool-dim-diameter", DDI: "tool-dim-diameter",
  DECOUPER: "tool-trim", TRIM: "tool-trim", TR: "tool-trim",
  PROLONGER: "tool-extend", EXTEND: "tool-extend", EX: "tool-extend",
  RACCORD: "tool-fillet", RACCORDEMENT: "tool-fillet", FILLET: "tool-fillet", F: "tool-fillet",
  HACHURE: "tool-hatch", HATCH: "tool-hatch", H: "tool-hatch",
  BLOC: "block-create", BLOCK: "block-create", B: "block-create",
  SYMBOLE: "symbols", SYMBOLS: "symbols", BIBLIOTHEQUE: "symbols", SYM: "symbols",
  INSERER: "block-insert", INSERT: "block-insert", I: "block-insert",
  EXPLOSER: "block-explode", EXPLODE: "block-explode", X: "block-explode",
  GROUPE: "group", GROUP: "group",
  DEGROUPER: "ungroup", UNGROUP: "ungroup",
  STYLECOTE: "dim-style", DIMSTYLE: "dim-style",
  THEME: "theme-toggle",
  ANNULER: "undo", UNDO: "undo", U: "undo",
  RETABLIR: "redo", REDO: "redo",
  ZOOM: "zoom-fit", Z: "zoom-fit",
  GRILLE: "toggle-grid", GRID: "toggle-grid",
  ACCROCHAGE: "toggle-snap", OSNAP: "toggle-snap", OS: "toggle-snap",
  ORTHO: "toggle-ortho",
  SAUVER: "save", SAVE: "save", ENREGISTRER: "save",
  OUVRIR: "open", OPEN: "open",
  NOUVEAU: "new", NEW: "new",
  EXPORTER: "export-pdf", EXPORT: "export-pdf",
  AIDE: "help", HELP: "help", "?": "help",
  "3D": "3d",
};

const TOOL_LABELS = {
  select: "Sélection", line: "Ligne", polyline: "Polyligne", rect: "Rectangle",
  circle: "Cercle", arc: "Arc", text: "Texte", dim: "Cote linéaire", measure: "Mesure",
  "dim-aligned": "Cote alignée", "dim-angular": "Cote angulaire",
  "dim-radius": "Cote de rayon", "dim-diameter": "Cote de diamètre",
  trim: "Découper", extend: "Prolonger", fillet: "Raccordement",
  hatch: "Hachures", "block-insert": "Insertion de bloc",
};
const OP_LABELS = { move: "Déplacer", copy: "Copier", rotate: "Tourner", scale: "Échelle", mirror: "Miroir", offset: "Décalage" };

/** Bounding box rapide (évite l'échantillonnage des cercles à chaque déplacement de souris). */
function fastBBox(e) {
  if (e.type === "circle") return { minX: e.cx - e.r, minY: e.cy - e.r, maxX: e.cx + e.r, maxY: e.cy + e.r };
  if (e.type === "arc") {
    // Le centre d'un arc est un point d'accrochage, mais il peut tomber HORS
    // de la bbox de l'arc (arc de 10° à 80° par exemple). On l'inclut.
    const bb = G.entityBBox(e);
    return {
      minX: Math.min(bb.minX, e.cx),
      minY: Math.min(bb.minY, e.cy),
      maxX: Math.max(bb.maxX, e.cx),
      maxY: Math.max(bb.maxY, e.cy),
    };
  }
  if (e.type === "line") return { minX: Math.min(e.x1, e.x2), minY: Math.min(e.y1, e.y2), maxX: Math.max(e.x1, e.x2), maxY: Math.max(e.y1, e.y2) };
  if (e.type === "rect") return { minX: Math.min(e.x, e.x + e.w), minY: Math.min(e.y, e.y + e.h), maxX: Math.max(e.x, e.x + e.w), maxY: Math.max(e.y, e.y + e.h) };
  return G.entityBBox(e);
}

const STORE_KEY = "vectora.projects.v1";
const AUTOSAVE_KEY = "vectora.autosave.v1";

const escapeHtml = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const escapeAttr = escapeHtml;

/* ------------------------------------------------------------------ */
/* Application                                                         */
/* ------------------------------------------------------------------ */

class App {
  constructor() {
    this.doc = new Doc();
    this.canvas = document.getElementById("canvas");
    this.renderer = new Renderer(this.canvas);
    this.tools = new Tools(this);

    this.selection = new Set();
    this.settings = { grid: true, snap: true, ortho: false, gridSnap: false };
    this.preview = [];
    this.snapMarker = null;
    this.textHeight = 12;
    this.projectId = null;
    this.filletRadius = 10;
    this.hatchAngle = Math.PI / 4;
    this.hatchSpacing = 5;
    this.pendingBlock = null;

    this.pointers = new Map();
    this.pinch = null;
    this.panning = null;
    this.spaceDown = false;
    this._raf = null;
    this._toastTimer = null;
    this._dd = null;
  }

  /* ---------------- initialisation ---------------- */

  init() {
    this.renderer.resize();
    this.buildMenus();
    this.buildToolbar();
    this.bindCanvas();
    this.bindUI();
    this.bindKeyboard();

    applyTheme(this.doc.theme || "dark");
    this.renderer.themeName = this.doc.theme || "dark";
    document.documentElement.dataset.theme = this.doc.theme || "dark";

    const saved = this.readAutosave();
    if (saved) {
      this.openModal({
        title: "Récupération de session",
        body: `<p>Une sauvegarde automatique du ${new Date(saved.at).toLocaleString("fr-FR")} a été trouvée (${(saved.data.entities || []).length} objet(s)).</p>
               <p>Vous pouvez la restaurer ou repartir d'un dessin vide.</p>`,
        actions: [
          {
            label: "Ignorer",
            onClick: (close) => {
              close();
              try { localStorage.removeItem(AUTOSAVE_KEY); } catch { /* ignore */ }
            },
          },
          {
            label: "Restaurer", primary: true,
            onClick: (close) => {
              close();
              try {
                this.doc.loadJSON(saved.data);
                this.projectId = saved.projectId || null;
                this.setTheme(this.doc.theme || "dark");
                this.updateAll();
                this.fitView();
                this.toast("Session restaurée");
              } catch { this.toast("Sauvegarde illisible"); }
            },
          },
        ],
      });
    }

    this.updateAll();
    this.fitView();
    this.render();

    new ResizeObserver(() => {
      this.renderer.resize();
      this.requestRender();
    }).observe(document.getElementById("canvas-wrap"));

    setInterval(() => this.autosave(), 20000);
    window.addEventListener("beforeunload", () => this.autosave());

    if ("serviceWorker" in navigator && location.protocol === "https:") {
      navigator.serviceWorker.register("/sw.js").catch(() => { /* hors ligne indisponible */ });
    }

    const q = new URLSearchParams(location.search).get("action");
    if (q === "3d") setTimeout(() => this.action("3d"), 300);
    if (q === "new") setTimeout(() => this.action("new"), 300);
  }

  /* ---------------- rendu ---------------- */

  requestRender() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = null;
      this.render();
    });
  }

  render() {
    this.renderer.draw(this.doc, {
      grid: this.settings.grid,
      selection: this.selection,
      preview: this.preview,
      snap: this.snapMarker,
      box: this.tools.box,
    });
    this.updateHud();
    this.updateZoomLabel();
  }

  fitView() {
    const bb = this.doc.bbox();
    if (bb) this.renderer.fit(bb);
    else {
      this.renderer.view = { scale: 1, ox: this.renderer.w / 2, oy: this.renderer.h / 2 };
    }
    this.requestRender();
  }

  /* ---------------- accrochage ---------------- */

  snapPoint(world, ref) {
    const s = this.settings;
    const tol = 12 / this.renderer.view.scale;
    let best = null;

    if (s.snap) {
      const prio = { end: 0, mid: 1, center: 2, inter: 3, quad: 4 };
      const labels = { end: "Extrémité", mid: "Milieu", center: "Centre", inter: "Intersection", quad: "Quadrant" };
      let bestScore = Infinity;
      const near = [];

      for (const e of this.doc.entities) {
        const layer = this.doc.getLayer(e.layer);
        if (!layer || !layer.visible) continue;

        const bb = fastBBox(e);
        const close = world.x >= bb.minX - tol && world.x <= bb.maxX + tol &&
                      world.y >= bb.minY - tol && world.y <= bb.maxY + tol;
        // Une entité dont la bbox est hors tolérance ne peut produire aucun point
        // d'accrochage : on évite de calculer ses points (gain sur les grands dessins).
        if (!close) continue;

        if (near.length < 14) near.push(e);

        for (const sp of G.snapPoints(e)) {
          const d = G.dist(world, sp.p);
          if (d > tol) continue;
          const score = (prio[sp.t] ?? 9) * 1000 + d;
          if (score < bestScore) {
            bestScore = score;
            best = { point: sp.p, type: sp.t, label: labels[sp.t] };
          }
        }
      }

      for (let i = 0; i < near.length; i++) {
        for (let j = i + 1; j < near.length; j++) {
          for (const p of G.intersectionsOf(near[i], near[j])) {
            const d = G.dist(world, p);
            if (d > tol) continue;
            const score = prio.inter * 1000 + d;
            if (score < bestScore) {
              bestScore = score;
              best = { point: p, type: "inter", label: labels.inter };
            }
          }
        }
      }
    }

    if (!best && s.gridSnap) {
      const g = this.doc.gridSize || 10;
      best = {
        point: { x: Math.round(world.x / g) * g, y: Math.round(world.y / g) * g },
        type: "grid",
        label: "Grille",
      };
    }

    let point = best ? { ...best.point } : { x: world.x, y: world.y };

    if (s.ortho && ref) {
      const dx = point.x - ref.x;
      const dy = point.y - ref.y;
      point = Math.abs(dx) >= Math.abs(dy) ? { x: point.x, y: ref.y } : { x: ref.x, y: point.y };
      best = { point, type: best ? best.type : "ortho", label: best ? best.label : "Ortho" };
    }

    const showMarker = this.tools.name !== "select" || this.tools.op;
    this.snapMarker = showMarker ? best : null;
    return { point, type: best ? best.type : null };
  }

  pickEntity(world, tol) {
    for (let i = this.doc.entities.length - 1; i >= 0; i--) {
      const e = this.doc.entities[i];
      if (this.doc.isLocked(e)) continue;

      if (e.type === "block") {
        const kids = expandInsert(e, this.doc.blocks);
        if (kids.some((k) => G.hitTest(k, world, tol))) return e;
        continue;
      }

      // Pré-filtre : inutile de tester finement une entité dont la bbox est loin.
      const bb = fastBBox(e);
      if (world.x < bb.minX - tol || world.x > bb.maxX + tol ||
          world.y < bb.minY - tol || world.y > bb.maxY + tol) continue;

      if (G.hitTest(e, world, tol)) return e;
    }
    return null;
  }

  /* ---------------- interface ---------------- */

  buildMenus() {
    const bar = document.getElementById("menubar");
    bar.innerHTML = "";
    for (const name of Object.keys(MENUS)) {
      const btn = document.createElement("button");
      btn.className = "menu-btn";
      btn.textContent = name;
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.openMenu(btn, MENUS[name]);
      });
      bar.appendChild(btn);
    }
  }

  openMenu(btn, items) {
    this.closeMenu();
    document.querySelectorAll(".menu-btn").forEach((b) => b.classList.remove("open"));
    btn.classList.add("open");

    const dd = document.createElement("div");
    dd.className = "dropdown";
    const r = btn.getBoundingClientRect();
    dd.style.left = Math.min(r.left, window.innerWidth - 250) + "px";
    dd.style.top = r.bottom + 4 + "px";

    for (const it of items) {
      if (it.sep) {
        const s = document.createElement("div");
        s.className = "sep";
        dd.appendChild(s);
        continue;
      }
      const b = document.createElement("button");
      b.className = "item";
      b.innerHTML = `<span>${escapeHtml(it.label)}</span>${it.key ? `<span class="k">${escapeHtml(it.key)}</span>` : ""}`;
      b.addEventListener("click", () => {
        this.closeMenu();
        this.action(it.action);
      });
      dd.appendChild(b);
    }
    document.body.appendChild(dd);
    this._dd = dd;
  }

  closeMenu() {
    if (this._dd) {
      this._dd.remove();
      this._dd = null;
    }
    document.querySelectorAll(".menu-btn").forEach((b) => b.classList.remove("open"));
  }

  buildToolbar() {
    const tb = document.getElementById("toolbar");
    tb.innerHTML = "";
    for (const t of TOOLS) {
      if (t.div) {
        const d = document.createElement("div");
        d.className = "tool-div";
        tb.appendChild(d);
        continue;
      }
      const b = document.createElement("button");
      b.className = "tool-btn";
      b.dataset.tool = t.id;
      b.title = t.label;
      b.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[t.icon]}</svg><span class="tip">${escapeHtml(t.label)}</span>`;
      b.addEventListener("click", () => {
        if (t.op) this.tools.startOp(t.op);
        else if (t.cmd) this.action(t.cmd);
        else this.setTool(t.id);
      });
      tb.appendChild(b);
    }
  }

  syncToolbar() {
    document.querySelectorAll(".tool-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tool === this.tools.name && !this.tools.op);
    });
  }

  setTool(name) {
    this.tools.setTool(name);
    this.syncToolbar();
    this.updateHud();
  }

  updateHud() {
    const t = this.tools;
    const label = t.op ? OP_LABELS[t.op.kind] : TOOL_LABELS[t.name] || "";
    document.getElementById("hud-tool").textContent = label;
    document.getElementById("hud-hint").textContent = t.hint();
  }

  updateZoomLabel() {
    document.getElementById("zoom-label").textContent = `${Math.round(this.renderer.view.scale * 100)} %`;
  }

  updateCoords(p) {
    document.getElementById("coords").textContent = `${p.x.toFixed(2)}, ${p.y.toFixed(2)}`;
  }

  updateTitle() {
    const el = document.getElementById("doc-name");
    el.textContent = `${this.doc.name}${this.doc.dirty ? " •" : ""}`;
    document.title = `${this.doc.name} — VECTORA`;
  }

  updateAll() {
    this.updateLayers();
    this.updateProps();
    this.updateTitle();
    this.syncChips();
    this.syncToolbar();
    this.updateUndoButtons();
    this.requestRender();
  }

  afterChange() {
    this.doc.dirty = true;
    this.updateProps();
    this.updateTitle();
    this.updateUndoButtons();
    this.requestRender();
  }

  updateUndoButtons() {
    document.getElementById("btn-undo").disabled = !this.doc.undoStack.length;
    document.getElementById("btn-redo").disabled = !this.doc.redoStack.length;
  }

  syncChips() {
    document.querySelectorAll("[data-toggle]").forEach((b) => {
      b.classList.toggle("on", !!this.settings[b.dataset.toggle]);
    });
  }

  /* ---------------- calques ---------------- */

  updateLayers() {
    const list = document.getElementById("layer-list");
    list.innerHTML = "";

    for (const l of this.doc.layers) {
      const row = document.createElement("div");
      row.className = "layer-row" +
        (l.id === this.doc.activeLayer ? " active" : "") +
        (!l.visible ? " off" : "") +
        (l.locked ? " locked" : "");
      row.innerHTML = `
        <span class="swatch" style="background:${l.color}"></span>
        <span class="name">${escapeHtml(l.name)}</span>
        <button class="eye" data-act="vis" title="Visibilité">
          <svg viewBox="0 0 24 24">${l.visible ? ICONS.eye : ICONS.eyeOff}</svg>
        </button>
        <button class="lock" data-act="lock" title="Verrouillage">
          <svg viewBox="0 0 24 24">${l.locked ? ICONS.lock : ICONS.unlock}</svg>
        </button>`;

      row.addEventListener("click", (ev) => {
        const act = ev.target.closest("[data-act]");
        if (act) {
          if (act.dataset.act === "vis") l.visible = !l.visible;
          else l.locked = !l.locked;
          this.doc.dirty = true;
        } else {
          this.doc.activeLayer = l.id;
        }
        this.updateLayers();
        this.requestRender();
      });

      row.addEventListener("dblclick", () => {
        this.promptValue("Renommer le calque", "Nom", l.name, (v) => {
          if (v) { l.name = v; this.doc.dirty = true; this.updateLayers(); }
        });
      });

      list.appendChild(row);
    }

    const sel = document.getElementById("active-layer");
    sel.innerHTML = this.doc.layers
      .map((l) => `<option value="${l.id}" ${l.id === this.doc.activeLayer ? "selected" : ""}>${escapeHtml(l.name)}</option>`)
      .join("");
  }

  /* ---------------- propriétés ---------------- */

  updateProps() {
    this.applyGroups();
    const body = document.getElementById("props-body");
    const ids = [...this.selection].filter((id) => this.doc.get(id));
    document.getElementById("sel-count").textContent = ids.length;

    if (!ids.length) {
      body.innerHTML = `<div class="empty-state">Aucun objet sélectionné.<br><br>Cliquez sur un objet ou tracez un cadre de sélection pour afficher ses propriétés.</div>`;
      return;
    }

    const ents = ids.map((id) => this.doc.get(id));
    const layerOptions = (cur) =>
      this.doc.layers.map((l) => `<option value="${l.id}" ${l.id === cur ? "selected" : ""}>${escapeHtml(l.name)}</option>`).join("");

    if (ents.length > 1) {
      const first = ents[0];
      const layer = this.doc.getLayer(first.layer);
      body.innerHTML = `
        <div class="prop-group">
          <h3>${ents.length} objets sélectionnés</h3>
          <div class="prop-row single">
            <div class="field"><label>Calque</label>
              <select data-prop="layer" data-multi="1">${layerOptions(first.layer)}</select>
            </div>
          </div>
          <div class="prop-row single">
            <div class="field"><label>Épaisseur de ligne</label>
              <input type="number" data-prop="lineWidth" data-multi="1" min="0.1" step="0.1" value="${first.lineWidth || layer.lineWidth || 1}">
            </div>
          </div>
          <div class="prop-row single">
            <div class="field"><label>Couleur</label>
              <div class="color-field">
                <input type="color" data-prop="color" data-multi="1" value="${first.color || layer.color}">
                <button class="btn" data-act="bylayer" data-multi="1" style="padding:4px 8px;font-size:11px">Du calque</button>
              </div>
            </div>
          </div>
        </div>`;
      this.bindPropEvents(body, ids);
      return;
    }

    const e = ents[0];
    const layer = this.doc.getLayer(e.layer);
    const num = (label, prop, value, step = 1) => `
      <div class="field"><label>${label}</label>
        <input type="number" data-prop="${prop}" data-id="${e.id}" step="${step}" value="${Number(value).toFixed(3)}">
      </div>`;
    const ro = (label, value) => `
      <div class="field"><label>${label}</label><input type="text" readonly value="${value}"></div>`;

    let fields = "";
    switch (e.type) {
      case "line":
        fields = `<div class="prop-row">${num("X₁", "x1", e.x1)}${num("Y₁", "y1", e.y1)}</div>
                  <div class="prop-row">${num("X₂", "x2", e.x2)}${num("Y₂", "y2", e.y2)}</div>
                  <div class="prop-row">${ro("Longueur", G.formatNumber(G.entityLength(e)))}${ro("Angle (°)", G.formatNumber((Math.atan2(e.y2 - e.y1, e.x2 - e.x1) * 180) / Math.PI, 1))}</div>`;
        break;
      case "rect":
        fields = `<div class="prop-row">${num("X", "x", e.x)}${num("Y", "y", e.y)}</div>
                  <div class="prop-row">${num("Largeur", "w", e.w)}${num("Hauteur", "h", e.h)}</div>
                  <div class="prop-row">${ro("Surface", G.formatNumber(Math.abs(e.w * e.h)))}${ro("Périmètre", G.formatNumber(G.entityLength(e)))}</div>`;
        break;
      case "circle":
        fields = `<div class="prop-row">${num("Centre X", "cx", e.cx)}${num("Centre Y", "cy", e.cy)}</div>
                  <div class="prop-row">${num("Rayon", "r", e.r, 0.5)}${ro("Diamètre", G.formatNumber(e.r * 2))}</div>
                  <div class="prop-row">${ro("Circonférence", G.formatNumber(G.entityLength(e)))}${ro("Surface", G.formatNumber(Math.PI * e.r * e.r))}</div>`;
        break;
      case "arc":
        fields = `<div class="prop-row">${num("Centre X", "cx", e.cx)}${num("Centre Y", "cy", e.cy)}</div>
                  <div class="prop-row">${num("Rayon", "r", e.r, 0.5)}${ro("Longueur", G.formatNumber(G.entityLength(e)))}</div>
                  <div class="prop-row">${num("Angle début (°)", "a0deg", (e.a0 * 180) / Math.PI, 1)}${num("Angle fin (°)", "a1deg", (e.a1 * 180) / Math.PI, 1)}</div>`;
        break;
      case "polyline":
        fields = `<div class="prop-row">${ro("Sommets", e.points.length)}${ro("Longueur", G.formatNumber(G.entityLength(e)))}</div>
                  <div class="prop-row single">
                    <div class="field"><label>Fermée</label>
                      <select data-prop="closed" data-id="${e.id}">
                        <option value="0" ${!e.closed ? "selected" : ""}>Non</option>
                        <option value="1" ${e.closed ? "selected" : ""}>Oui</option>
                      </select>
                    </div>
                  </div>`;
        break;
      case "text":
        fields = `<div class="prop-row single">
                    <div class="field"><label>Contenu</label>
                      <input type="text" data-prop="text" data-id="${e.id}" value="${escapeAttr(e.text || "")}">
                    </div>
                  </div>
                  <div class="prop-row">${num("X", "x", e.x)}${num("Y", "y", e.y)}</div>
                  <div class="prop-row">${num("Hauteur", "height", e.height || 12, 0.5)}${num("Rotation (°)", "rotationDeg", ((e.rotation || 0) * 180) / Math.PI, 1)}</div>`;
        break;
      case "dim":
        fields = `<div class="prop-row">${num("X₁", "x1", e.x1)}${num("Y₁", "y1", e.y1)}</div>
                  <div class="prop-row">${num("X₂", "x2", e.x2)}${num("Y₂", "y2", e.y2)}</div>
                  <div class="prop-row">${num("Décalage", "offset", e.offset)}${ro("Mesure", G.formatNumber(G.entityLength(e)))}</div>`;
        break;
      default:
        fields = "";
    }

    body.innerHTML = `
      <div class="prop-group">
        <h3>${e.type === "polyline" ? "Polyligne" : e.type.charAt(0).toUpperCase() + e.type.slice(1)}</h3>
        <div class="prop-row single">
          <div class="field"><label>Calque</label>
            <select data-prop="layer" data-id="${e.id}">${layerOptions(e.layer)}</select>
          </div>
        </div>
        <div class="prop-row single">
          <div class="field"><label>Couleur</label>
            <div class="color-field">
              <input type="color" data-prop="color" data-id="${e.id}" value="${e.color || layer.color}">
              <button class="btn" data-act="bylayer" data-id="${e.id}" style="padding:4px 8px;font-size:11px">Du calque</button>
            </div>
          </div>
        </div>
        <div class="prop-row single">
          <div class="field"><label>Épaisseur de ligne</label>
            <input type="number" data-prop="lineWidth" data-id="${e.id}" min="0.1" step="0.1" value="${e.lineWidth || layer.lineWidth || 1}">
          </div>
        </div>
      </div>
      <div class="prop-group">
        <h3>Géométrie</h3>
        ${fields}
      </div>`;

    this.bindPropEvents(body, [e.id]);
  }

  bindPropEvents(body, ids) {
    body.querySelectorAll("[data-prop]").forEach((el) => {
      el.addEventListener("change", () => {
        const prop = el.dataset.prop;
        const multi = el.dataset.multi === "1";
        const targets = multi ? ids.map((id) => this.doc.get(id)).filter(Boolean) : [this.doc.get(el.dataset.id)];
        if (!targets.length) return;

        this.doc.pushUndo();

        for (const e of targets) {
          if (prop === "layer") e.layer = el.value;
          else if (prop === "lineWidth") {
            const v = parseFloat(el.value);
            e.lineWidth = isFinite(v) && v > 0 ? v : null;
          } else if (prop === "color") {
            e.color = el.value;
          } else if (prop === "closed") {
            e.closed = el.value === "1";
          } else if (prop === "a0deg") {
            e.a0 = (parseFloat(el.value) * Math.PI) / 180;
          } else if (prop === "a1deg") {
            e.a1 = (parseFloat(el.value) * Math.PI) / 180;
          } else if (prop === "rotationDeg") {
            e.rotation = (parseFloat(el.value) * Math.PI) / 180;
          } else if (el.type === "number") {
            const v = parseFloat(el.value);
            if (isFinite(v)) e[prop] = v;
          } else {
            e[prop] = el.value;
          }
        }
        this.afterChange();
      });
    });

    body.querySelectorAll('[data-act="bylayer"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const multi = btn.dataset.multi === "1";
        const targets = multi ? ids.map((id) => this.doc.get(id)).filter(Boolean) : [this.doc.get(btn.dataset.id)];
        this.doc.pushUndo();
        targets.forEach((e) => { if (e) e.color = null; });
        this.afterChange();
      });
    });
  }

  /* ---------------- actions ---------------- */

  action(name) {
    switch (name) {
      case "new": this.newProject(); break;
      case "open": this.openProjectModal(); break;
      case "save": this.saveProject(false); break;
      case "saveAs": this.saveProject(true); break;
      case "import": document.getElementById("file-input").click(); break;
      case "export-svg":
        EX.download(`${EX.safeName(this.doc.name)}.svg`, EX.toSVG(this.doc), "image/svg+xml");
        this.toast("Export SVG généré");
        break;
      case "export-dxf":
        EX.download(`${EX.safeName(this.doc.name)}.dxf`, EX.toDXF(this.doc), "application/dxf");
        this.toast("Export DXF généré");
        break;
      case "export-png": this.exportPNG(); break;
      case "export-pdf": this.exportPDF(); break;
      case "symbols": this.symbolLibrary(); break;
      case "undo":
        if (this.doc.undo()) { this.selection.clear(); this.updateAll(); }
        break;
      case "redo":
        if (this.doc.redo()) { this.selection.clear(); this.updateAll(); }
        break;
      case "delete": this.deleteSelection(); break;
      case "selectAll":
        this.selection = new Set(this.doc.entities.filter((e) => !this.doc.isLocked(e)).map((e) => e.id));
        this.updateProps();
        this.requestRender();
        break;
      case "zoom-in": this.renderer.zoomAt({ x: this.renderer.w / 2, y: this.renderer.h / 2 }, 1.25); this.requestRender(); break;
      case "zoom-out": this.renderer.zoomAt({ x: this.renderer.w / 2, y: this.renderer.h / 2 }, 0.8); this.requestRender(); break;
      case "zoom-fit": this.fitView(); break;
      case "toggle-grid": this.toggle("grid"); break;
      case "toggle-snap": this.toggle("snap"); break;
      case "toggle-ortho": this.toggle("ortho"); break;
      case "toggle-gridsnap": this.toggle("gridSnap"); break;
      case "3d": this.open3D(); break;
      case "help": this.showHelp(); break;
      case "units-mm": this.setUnits("mm"); break;
      case "units-cm": this.setUnits("cm"); break;
      case "units-m": this.setUnits("m"); break;
      case "focus-layers":
        document.getElementById("panel-layers").classList.toggle("open");
        break;
      case "op-move": this.tools.startOp("move"); break;
      case "op-copy": this.tools.startOp("copy"); break;
      case "op-rotate": this.tools.startOp("rotate"); break;
      case "op-scale": this.tools.startOp("scale"); break;
      case "op-mirror": this.tools.startOp("mirror"); break;
      case "op-offset": this.tools.startOp("offset"); break;
      case "array-rect": this.arrayRectangular(); break;
      case "array-polar": this.arrayPolar(); break;
      case "tool-dim-aligned": this.setTool("dim-aligned"); break;
      case "tool-dim-angular": this.setTool("dim-angular"); break;
      case "tool-dim-radius": this.setTool("dim-radius"); break;
      case "tool-dim-diameter": this.setTool("dim-diameter"); break;
      case "tool-trim": this.setTool("trim"); break;
      case "tool-extend": this.setTool("extend"); break;
      case "tool-fillet": this.setTool("fillet"); break;
      case "tool-hatch": this.setTool("hatch"); break;
      case "block-create": this.createBlock(); break;
      case "block-insert": this.insertBlockDialog(); break;
      case "block-explode": this.explodeSelection(); break;
      case "group": this.groupSelection(); break;
      case "ungroup": this.ungroupSelection(); break;
      case "dim-style": this.dimStyleDialog(); break;
      case "theme-dark": this.setTheme("dark"); break;
      case "theme-light": this.setTheme("light"); break;
      case "theme-toggle": this.setTheme(this.doc.theme === "light" ? "dark" : "light"); break;
      case "tool-line": this.setTool("line"); break;
      case "tool-polyline": this.setTool("polyline"); break;
      case "tool-rect": this.setTool("rect"); break;
      case "tool-circle": this.setTool("circle"); break;
      case "tool-arc": this.setTool("arc"); break;
      case "tool-text": this.setTool("text"); break;
      case "tool-dim": this.setTool("dim"); break;
      case "tool-measure": this.setTool("measure"); break;
      case "tool-select": this.setTool("select"); break;
      default:
        this.toast("Action indisponible");
    }
  }

  toggle(key) {
    this.settings[key] = !this.settings[key];
    this.syncChips();
    this.requestRender();
  }

  setUnits(u) {
    if (!UNITS[u]) return;
    this.doc.units = u;
    this.doc.gridSize = UNITS[u].grid;
    this.doc.dirty = true;
    this.toast(`Unités : ${UNITS[u].label}`);
    this.afterChange();
  }

  /* ---------------- réseaux ---------------- */

  selectionBBox() {
    let bb = null;
    for (const id of this.selection) {
      const e = this.doc.get(id);
      if (e) bb = G.bboxUnion(bb, G.entityBBox(e));
    }
    return bb;
  }

  arrayRectangular() {
    if (!this.selection.size) { this.toast("Sélectionnez d'abord un ou plusieurs objets"); return; }
    const bb = this.selectionBBox();
    const w = Math.max(1, bb.maxX - bb.minX);
    const h = Math.max(1, bb.maxY - bb.minY);

    this.openModal({
      title: "Réseau rectangulaire",
      body: `
        <p>Répète la sélection en lignes et colonnes.</p>
        <div class="prop-row" style="margin-top:12px">
          <div class="field"><label>Colonnes</label><input type="number" id="ar-cols" value="3" min="1" max="200" step="1"></div>
          <div class="field"><label>Lignes</label><input type="number" id="ar-rows" value="2" min="1" max="200" step="1"></div>
        </div>
        <div class="prop-row">
          <div class="field"><label>Espacement X</label><input type="number" id="ar-dx" value="${(w * 1.2).toFixed(2)}" step="1"></div>
          <div class="field"><label>Espacement Y</label><input type="number" id="ar-dy" value="${(h * 1.2).toFixed(2)}" step="1"></div>
        </div>`,
      actions: [
        { label: "Annuler" },
        {
          label: "Créer", primary: true, onClick: (close) => {
            const cols = Math.max(1, Math.min(200, parseInt(document.getElementById("ar-cols").value, 10) || 1));
            const rows = Math.max(1, Math.min(200, parseInt(document.getElementById("ar-rows").value, 10) || 1));
            const dx = parseFloat(document.getElementById("ar-dx").value) || 0;
            const dy = parseFloat(document.getElementById("ar-dy").value) || 0;
            close();
            this.buildRectArray(cols, rows, dx, dy);
          },
        },
      ],
    });
  }

  buildRectArray(cols, rows, dx, dy) {
    const ents = [...this.selection].map((id) => this.doc.get(id)).filter(Boolean);
    if (!ents.length) return;
    if (cols * rows * ents.length > 2000) {
      this.toast("Réseau trop volumineux (2000 objets maximum)");
      return;
    }
    this.doc.pushUndo();
    const copies = G.rectArrayCopies(ents, cols, rows, dx, dy);
    for (const copy of copies) {
      delete copy.id;
      this.doc.add(copy);
    }
    this.afterChange();
    this.toast(`${copies.length} objet(s) créé(s) — réseau ${cols} × ${rows}`);
  }

  arrayPolar() {
    if (!this.selection.size) { this.toast("Sélectionnez d'abord un ou plusieurs objets"); return; }
    const bb = this.selectionBBox();
    const cx = ((bb.minX + bb.maxX) / 2).toFixed(2);
    const cy = ((bb.minY + bb.maxY) / 2).toFixed(2);

    this.openModal({
      title: "Réseau polaire",
      body: `
        <p>Répète la sélection autour d'un centre, avec rotation des objets.</p>
        <div class="prop-row" style="margin-top:12px">
          <div class="field"><label>Nombre d'éléments</label><input type="number" id="ap-count" value="6" min="2" max="200" step="1"></div>
          <div class="field"><label>Angle total (°)</label><input type="number" id="ap-angle" value="360" min="1" max="360" step="15"></div>
        </div>
        <div class="prop-row">
          <div class="field"><label>Centre X</label><input type="number" id="ap-cx" value="${cx}" step="1"></div>
          <div class="field"><label>Centre Y</label><input type="number" id="ap-cy" value="${cy}" step="1"></div>
        </div>`,
      actions: [
        { label: "Annuler" },
        {
          label: "Créer", primary: true, onClick: (close) => {
            const count = Math.max(2, Math.min(200, parseInt(document.getElementById("ap-count").value, 10) || 2));
            const angle = Math.max(1, Math.min(360, parseFloat(document.getElementById("ap-angle").value) || 360));
            const center = {
              x: parseFloat(document.getElementById("ap-cx").value) || 0,
              y: parseFloat(document.getElementById("ap-cy").value) || 0,
            };
            close();
            this.buildPolarArray(count, angle, center);
          },
        },
      ],
    });
  }

  buildPolarArray(count, angleDeg, center) {
    const ents = [...this.selection].map((id) => this.doc.get(id)).filter(Boolean);
    if (!ents.length) return;
    if (count * ents.length > 2000) {
      this.toast("Réseau trop volumineux (2000 objets maximum)");
      return;
    }
    this.doc.pushUndo();
    const copies = G.polarArrayCopies(ents, count, angleDeg, center);
    for (const copy of copies) {
      delete copy.id;
      this.doc.add(copy);
    }
    this.afterChange();
    this.toast(`${copies.length} objet(s) créé(s) — réseau polaire de ${count}`);
  }

  /* ---------------- thème ---------------- */

  setTheme(name) {
    const t = name === "light" ? "light" : "dark";
    this.doc.theme = t;
    this.renderer.themeName = t;
    applyTheme(t);
    document.documentElement.dataset.theme = t;
    this.requestRender();
    this.toast(t === "light" ? "Thème clair" : "Thème sombre");
  }

  /* ---------------- groupes ---------------- */

  applyGroups() {
    if (!this.selection.size) return;
    const groups = new Set();
    for (const id of this.selection) {
      const e = this.doc.get(id);
      if (e && e.group) groups.add(e.group);
    }
    if (!groups.size) return;
    for (const e of this.doc.entities) {
      if (e.group && groups.has(e.group)) this.selection.add(e.id);
    }
  }

  groupSelection() {
    const ids = [...this.selection];
    if (ids.length < 2) { this.toast("Sélectionnez au moins deux objets"); return; }
    const gid = "G" + Date.now().toString(36);
    this.doc.pushUndo();
    for (const id of ids) {
      const e = this.doc.get(id);
      if (e) e.group = gid;
    }
    this.afterChange();
    this.toast(`${ids.length} objets groupés`);
  }

  ungroupSelection() {
    const ids = [...this.selection];
    if (!ids.length) { this.toast("Aucun objet sélectionné"); return; }
    this.doc.pushUndo();
    for (const id of ids) {
      const e = this.doc.get(id);
      if (e) delete e.group;
    }
    this.afterChange();
    this.toast("Groupe dissous");
  }

  /* ---------------- blocs ---------------- */

  createBlock() {
    const ids = [...this.selection];
    if (!ids.length) { this.toast("Sélectionnez les objets à regrouper en bloc"); return; }
    const bb = this.selectionBBox();
    const base = { x: bb.minX, y: bb.minY };

    this.promptValue("Créer un bloc", "Nom du bloc", `Bloc ${Object.keys(this.doc.blocks).length + 1}`, (name) => {
      if (!name) return;
      if (this.doc.blocks[name]) { this.toast("Ce nom de bloc existe déjà"); return; }
      const ents = ids.map((id) => this.doc.get(id)).filter(Boolean);
      this.doc.pushUndo();
      this.doc.blocks[name] = { name, entities: blockDefinition(ents, base) };
      this.doc.remove(ids);
      this.doc.add({
        type: "block", name, x: base.x, y: base.y, rotation: 0, scale: 1,
        layer: this.doc.activeLayer, color: null, lineWidth: null,
      });
      this.selection.clear();
      this.afterChange();
      this.toast(`Bloc « ${name} » créé`);
    });
  }

  insertBlockDialog() {
    const names = Object.keys(this.doc.blocks);
    if (!names.length) {
      this.toast("Aucun bloc défini — sélectionnez des objets puis « Créer un bloc »");
      return;
    }
    const body = names
      .map((n) => `<button class="btn" data-block="${escapeAttr(n)}" style="display:block;width:100%;text-align:left;margin-bottom:6px">${escapeHtml(n)}</button>`)
      .join("");
    const close = this.openModal({ title: "Insérer un bloc", body, actions: [{ label: "Annuler" }] });
    document.querySelectorAll("[data-block]").forEach((b) => {
      b.addEventListener("click", () => {
        this.pendingBlock = b.dataset.block;
        close();
        this.setTool("block-insert");
        this.toast(`Cliquez pour insérer « ${this.pendingBlock} »`);
      });
    });
  }

  explodeSelection() {
    const ids = [...this.selection].filter((id) => this.doc.get(id)?.type === "block");
    if (!ids.length) { this.toast("Sélectionnez un bloc à décomposer"); return; }
    this.doc.pushUndo();
    let n = 0;
    for (const id of ids) {
      const ins = this.doc.get(id);
      const kids = expandInsert(ins, this.doc.blocks);
      this.doc.remove([id]);
      for (const k of kids) {
        delete k.id;
        k.layer = ins.layer;
        this.doc.add(k);
        n++;
      }
    }
    this.selection.clear();
    this.afterChange();
    this.toast(`${n} objet(s) obtenu(s)`);
  }

  /* ---------------- export PDF vectoriel ---------------- */

  exportPDF() {
    try {
      const blob = toPDFBlob(this.doc, { pageSize: "A4", landscape: true, margin: 10 });
      EX.download(`${EX.safeName(this.doc.name)}.pdf`, blob, "application/pdf");
      this.toast("PDF vectoriel généré");
    } catch (err) {
      this.toast("Export PDF impossible : " + err.message);
    }
  }

  /* ---------------- bibliothèque de symboles ---------------- */

  symbolLibrary() {
    const body = SYMBOL_CATEGORIES.map((cat) => {
      const items = Object.entries(SYMBOLS).filter(([, s]) => s.category === cat);
      return `<h4 style="margin:14px 0 8px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--dim-2)">${escapeHtml(cat)}</h4>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          ${items.map(([name]) => `<button class="btn" data-symbol="${escapeAttr(name)}" style="text-align:left;padding:7px 10px;font-size:12px">${escapeHtml(name)}</button>`).join("")}
        </div>`;
    }).join("");

    const close = this.openModal({
      title: "Bibliothèque de symboles",
      body: `<p>Choisissez un symbole, puis cliquez sur le plan pour l'insérer.</p>${body}`,
      actions: [{ label: "Fermer" }],
    });

    document.querySelectorAll("[data-symbol]").forEach((b) => {
      b.addEventListener("click", () => {
        const name = b.dataset.symbol;
        if (!this.doc.blocks[name]) {
          const def = symbolBlock(name);
          if (def) this.doc.blocks[name] = def;
        }
        this.pendingBlock = name;
        close();
        this.setTool("block-insert");
        this.toast(`Cliquez pour insérer « ${name} »`);
      });
    });
  }

  /* ---------------- style de cotation ---------------- */

  dimStyleDialog() {
    const s = this.doc.dimStyle;
    this.openModal({
      title: "Style de cotation",
      body: `
        <div class="prop-row">
          <div class="field"><label>Hauteur du texte</label><input type="number" id="ds-h" value="${s.textHeight}" min="0.5" step="0.5"></div>
          <div class="field"><label>Taille des flèches</label><input type="number" id="ds-a" value="${s.arrowSize}" min="0.5" step="0.5"></div>
        </div>
        <div class="prop-row">
          <div class="field"><label>Décimales</label><input type="number" id="ds-p" value="${s.precision}" min="0" max="4" step="1"></div>
          <div class="field"><label>Suffixe</label><input type="text" id="ds-s" value="${escapeAttr(s.suffix)}" placeholder="mm"></div>
        </div>`,
      actions: [
        { label: "Annuler" },
        {
          label: "Appliquer", primary: true,
          onClick: (close) => {
            this.doc.pushUndo();
            this.doc.dimStyle = {
              textHeight: Math.max(0.5, parseFloat(document.getElementById("ds-h").value) || 3.2),
              arrowSize: Math.max(0.5, parseFloat(document.getElementById("ds-a").value) || 3.2),
              precision: Math.max(0, Math.min(4, parseInt(document.getElementById("ds-p").value, 10) || 0)),
              suffix: document.getElementById("ds-s").value.trim(),
            };
            close();
            this.afterChange();
            this.toast("Style de cotation appliqué");
          },
        },
      ],
    });
  }

  deleteSelection() {
    if (!this.selection.size) { this.toast("Aucun objet sélectionné"); return; }
    this.doc.pushUndo();
    const n = this.doc.remove([...this.selection]);
    this.selection.clear();
    this.afterChange();
    this.toast(`${n} objet(s) supprimé(s)`);
  }

  /* ---------------- fichiers ---------------- */

  newProject() {
    this.openModal({
      title: "Nouveau projet",
      body: `<p>Le dessin en cours sera remplacé. Pensez à l'enregistrer si nécessaire.</p>`,
      actions: [
        { label: "Annuler" },
        {
          label: "Créer", primary: true, onClick: (close) => {
            close();
            this.doc.reset();
            this.selection.clear();
            this.projectId = null;
            this.tools.cancel();
            this.updateAll();
            this.fitView();
            this.toast("Nouveau projet créé");
          },
        },
      ],
    });
  }

  listProjects() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}"); } catch { return {}; }
  }

  saveProject(asNew) {
    const doSave = (name) => {
      if (name) this.doc.name = name;
      const id = asNew || !this.projectId ? "p" + Date.now().toString(36) : this.projectId;
      this.projectId = id;
      const all = this.listProjects();
      all[id] = { id, name: this.doc.name, updated: Date.now(), data: this.doc.toJSON() };
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(all));
      } catch {
        this.toast("Espace de stockage insuffisant — exportez le projet");
        return;
      }
      this.doc.dirty = false;
      this.updateTitle();
      this.toast(`« ${this.doc.name} » enregistré`);
    };

    if (asNew || !this.projectId) {
      this.promptValue("Enregistrer le projet", "Nom du projet", this.doc.name, (v) => {
        if (v) doSave(v);
      });
    } else {
      doSave(null);
    }
  }

  openProjectModal() {
    const all = this.listProjects();
    const list = Object.values(all).sort((a, b) => b.updated - a.updated);

    const body = list.length
      ? list.map((p) => `
        <div class="project-row">
          <div class="info">
            <strong>${escapeHtml(p.name)}</strong>
            <span>${new Date(p.updated).toLocaleString("fr-FR")} — ${(p.data.entities || []).length} objet(s)</span>
          </div>
          <div class="actions">
            <button class="btn" data-open="${p.id}" style="padding:5px 11px">Ouvrir</button>
            <button class="btn danger" data-del="${p.id}" style="padding:5px 9px">✕</button>
          </div>
        </div>`).join("")
      : `<div class="empty-state">Aucun projet enregistré pour le moment.</div>`;

    const close = this.openModal({
      title: "Ouvrir un projet",
      body,
      actions: [{ label: "Fermer" }],
    });

    document.querySelectorAll("[data-open]").forEach((b) => {
      b.addEventListener("click", () => {
        const p = this.listProjects()[b.dataset.open];
        if (!p) return;
        this.doc.loadJSON(p.data);
        this.projectId = p.id;
        this.selection.clear();
        this.tools.cancel();
        close();
        this.updateAll();
        this.fitView();
        this.toast(`« ${p.name} » ouvert`);
      });
    });

    document.querySelectorAll("[data-del]").forEach((b) => {
      b.addEventListener("click", () => {
        const all2 = this.listProjects();
        delete all2[b.dataset.del];
        localStorage.setItem(STORE_KEY, JSON.stringify(all2));
        close();
        this.openProjectModal();
      });
    });
  }

  async exportPNG() {
    try {
      this.toast("Génération du PNG…");
      const blob = await EX.toPNGBlob(this.doc, 2);
      if (!blob) throw new Error("échec du rendu");
      EX.download(`${EX.safeName(this.doc.name)}.png`, blob, "image/png");
      this.toast("Export PNG généré");
    } catch (err) {
      this.toast("Export PNG impossible : " + err.message);
    }
  }

  handleFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      try {
        const isDXF = /\.dxf$/i.test(file.name) || /^\s*0\s*[\r\n]+SECTION/i.test(text);
        if (isDXF) {
          const { entities, layerNames } = EX.parseDXF(text);
          if (!entities.length) throw new Error("aucune entité reconnue");
          this.doc.pushUndo();

          const map = new Map(this.doc.layers.map((l) => [l.name, l.id]));
          for (const name of layerNames) {
            if (!map.has(name)) map.set(name, this.doc.addLayer(name));
          }
          for (const e of entities) {
            const { layerName, ...rest } = e;
            this.doc.add({ ...rest, layer: map.get(layerName) || this.doc.activeLayer, color: null, lineWidth: null });
          }
          this.toast(`${entities.length} objet(s) importé(s) depuis le DXF`);
        } else {
          this.doc.loadJSON(JSON.parse(text));
          this.toast("Projet importé");
        }
        this.selection.clear();
        this.updateAll();
        this.fitView();
      } catch (err) {
        this.toast("Import impossible : " + err.message);
      }
    };
    reader.readAsText(file);
  }

  autosave() {
    if (!this.doc.entities.length && !this.doc.dirty) return;
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
        projectId: this.projectId,
        data: this.doc.toJSON(),
        at: Date.now(),
      }));
    } catch { /* quota */ }
  }

  readAutosave() {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !s.data || !Array.isArray(s.data.entities) || !s.data.entities.length) return null;
      return s;
    } catch { return null; }
  }

  /* ---------------- commandes ---------------- */

  runCommand(raw) {
    const s = raw.trim();
    if (!s) return;

    if (this.tools.op && this.tools.op.base && /^-?\d+(\.\d+)?$/.test(s)) {
      this.tools.applyOpValue(parseFloat(s));
      return;
    }

    const coord = this.parseCoord(s);
    if (coord) {
      this.tools.onDown(coord, { shiftKey: false });
      return;
    }

    const cmd = COMMANDS[s.toUpperCase()];
    if (cmd) { this.action(cmd); return; }

    this.toast(`Commande inconnue : ${s}`);
  }

  parseCoord(s) {
    const ref = this.tools.refPoint() || { x: 0, y: 0 };
    let m = s.match(/^(@)?\s*(-?\d*\.?\d+)\s*<\s*(-?\d*\.?\d+)$/);
    if (m) {
      const d = parseFloat(m[2]);
      const a = (parseFloat(m[3]) * Math.PI) / 180;
      const base = m[1] ? ref : { x: 0, y: 0 };
      return { x: base.x + d * Math.cos(a), y: base.y + d * Math.sin(a) };
    }
    m = s.match(/^(@)?\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)$/);
    if (m) {
      const base = m[1] ? ref : { x: 0, y: 0 };
      return { x: base.x + parseFloat(m[2]), y: base.y + parseFloat(m[3]) };
    }
    return null;
  }

  /* ---------------- modales ---------------- */

  openModal({ title, body, actions }) {
    const root = document.getElementById("modal-root");
    document.getElementById("modal-title").textContent = title;
    document.getElementById("modal-body").innerHTML = body;

    const foot = document.getElementById("modal-foot");
    foot.innerHTML = "";

    const close = () => { root.hidden = true; };

    for (const a of actions || []) {
      const b = document.createElement("button");
      b.className = "btn" + (a.primary ? " primary" : "") + (a.danger ? " danger" : "");
      b.textContent = a.label;
      b.addEventListener("click", () => (a.onClick ? a.onClick(close) : close()));
      foot.appendChild(b);
    }

    root.querySelectorAll("[data-close]").forEach((el) => {
      el.onclick = close;
    });

    root.hidden = false;
    setTimeout(() => {
      const i = root.querySelector("input");
      if (i) i.focus();
    }, 40);
    return close;
  }

  promptValue(title, label, value, cb, okLabel = "Valider") {
    this.openModal({
      title,
      body: `<div class="field"><label>${escapeHtml(label)}</label>
             <input type="text" id="m-input" value="${escapeAttr(value)}"></div>`,
      actions: [
        { label: "Annuler" },
        {
          label: okLabel, primary: true, onClick: (close) => {
            const el = document.getElementById("m-input");
            const v = el ? el.value.trim() : "";
            close();
            cb(v);
          },
        },
      ],
    });
    setTimeout(() => {
      const el = document.getElementById("m-input");
      if (!el) return;
      el.focus();
      el.select();
      el.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          document.querySelector("#modal-foot .primary")?.click();
        }
      });
    }, 60);
  }

  promptText(defaultValue, cb) {
    this.openModal({
      title: "Insérer un texte",
      body: `<div class="field"><label>Contenu</label>
               <input type="text" id="m-text" value="${escapeAttr(defaultValue)}" placeholder="Ex. Façade sud">
             </div>
             <div class="field" style="margin-top:10px"><label>Hauteur (unités)</label>
               <input type="number" id="m-height" value="${this.textHeight}" min="1" step="1">
             </div>`,
      actions: [
        { label: "Annuler" },
        {
          label: "Insérer", primary: true, onClick: (close) => {
            const t = document.getElementById("m-text").value;
            const h = parseFloat(document.getElementById("m-height").value);
            if (isFinite(h) && h > 0) this.textHeight = h;
            close();
            cb(t);
          },
        },
      ],
    });
    setTimeout(() => {
      const el = document.getElementById("m-text");
      if (!el) return;
      el.focus();
      el.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          document.querySelector("#modal-foot .primary")?.click();
        }
      });
    }, 60);
  }

  showHelp() {
    this.openModal({
      title: "VECTORA — aide et raccourcis",
      body: `
        <p><strong>VECTORA</strong> est un studio de dessin technique 2D/3D. Chaque outil se termine par <kbd>Échap</kbd>.</p>
        <h4>Outils</h4>
        <div class="kbd-grid">
          <div><span>Sélection</span><kbd>S</kbd></div>
          <div><span>Ligne</span><kbd>L</kbd></div>
          <div><span>Polyligne</span><kbd>P</kbd></div>
          <div><span>Rectangle</span><kbd>R</kbd></div>
          <div><span>Cercle</span><kbd>C</kbd></div>
          <div><span>Arc 3 points</span><kbd>A</kbd></div>
          <div><span>Texte</span><kbd>T</kbd></div>
          <div><span>Cote</span><kbd>D</kbd></div>
          <div><span>Mesurer</span><kbd>M</kbd></div>
          <div><span>Supprimer</span><kbd>Suppr</kbd></div>
        </div>
        <h4>Navigation</h4>
        <div class="kbd-grid">
          <div><span>Zoom molette / pincement</span><kbd>—</kbd></div>
          <div><span>Déplacer la vue</span><kbd>Espace + glisser</kbd></div>
          <div><span>Zoom étendu</span><kbd>Z</kbd></div>
          <div><span>Vue 3D</span><kbd>F6</kbd></div>
        </div>
        <h4>Aides au dessin</h4>
        <div class="kbd-grid">
          <div><span>Grille</span><kbd>F7</kbd></div>
          <div><span>Accrochage objets</span><kbd>F3</kbd></div>
          <div><span>Orthogonal</span><kbd>F8</kbd></div>
          <div><span>Annuler / Rétablir</span><kbd>Ctrl+Z / Ctrl+Y</kbd></div>
        </div>
        <h4>Barre de commandes</h4>
        <p>Coordonnées absolues <code>100,50</code> — relatives <code>@50,0</code> — polaires <code>@100&lt;45</code>.
        Pendant un déplacement, une rotation ou une mise à l'échelle, tapez directement la valeur (distance, angle en degrés, facteur).</p>`,
      actions: [{ label: "Fermer", primary: true }],
    });
  }

  toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  /* ---------------- vue 3D ---------------- */

  open3D() {
    const wrap = document.getElementById("view3d");
    wrap.hidden = false;
    if (!this.view3d) this.view3d = new View3D(document.getElementById("canvas3d"));
    this.view3d.resize();
    const h = parseFloat(document.getElementById("v3d-height").value) || 0;
    this.view3d.build(this.doc, h);
    this.view3d.draw();
  }

  /* ---------------- événements ---------------- */

  evPos(ev) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  bindCanvas() {
    const c = this.canvas;

    c.addEventListener("pointerdown", (ev) => {
      c.focus();
      try { c.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
      const s = this.evPos(ev);
      this.pointers.set(ev.pointerId, s);

      if (this.pointers.size === 2) {
        this.startPinch();
        return;
      }
      if (this.pointers.size > 2) return;

      if (ev.button === 1 || (ev.button === 0 && this.spaceDown)) {
        this.panning = { start: s, view: { ...this.renderer.view } };
        c.classList.add("panning");
        return;
      }
      if (ev.button === 2) return;

      const w = this.renderer.toWorld(s);
      this.tools.onDown(w, ev);
      this.updateHud();
    });

    c.addEventListener("pointermove", (ev) => {
      const s = this.evPos(ev);
      if (this.pointers.has(ev.pointerId)) this.pointers.set(ev.pointerId, s);

      if (this.pointers.size === 2 && this.pinch) {
        this.updatePinch();
        return;
      }

      if (this.panning) {
        this.renderer.view.ox = this.panning.view.ox + (s.x - this.panning.start.x);
        this.renderer.view.oy = this.panning.view.oy + (s.y - this.panning.start.y);
        this.requestRender();
        return;
      }

      const w = this.renderer.toWorld(s);
      this.updateCoords(w);
      this.tools.onMove(w);
    });

    const end = (ev) => {
      const wasPinching = !!this.pinch;
      this.pointers.delete(ev.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.panning) {
        this.panning = null;
        c.classList.remove("panning");
        return;
      }
      if (wasPinching) return;
      this.tools.onUp();
      this.updateHud();
    };

    c.addEventListener("pointerup", end);
    c.addEventListener("pointercancel", end);
    c.addEventListener("pointerleave", () => {
      this.snapMarker = null;
      this.requestRender();
    });

    c.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const s = this.evPos(ev);
      this.renderer.zoomAt(s, Math.exp(-ev.deltaY * 0.0015));
      this.requestRender();
    }, { passive: false });

    c.addEventListener("dblclick", () => this.tools.onDblClick());
    c.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      this.tools.cancel();
      this.updateHud();
    });
  }

  startPinch() {
    const pts = [...this.pointers.values()];
    this.pinch = {
      dist: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
      mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
      scale: this.renderer.view.scale,
      ox: this.renderer.view.ox,
      oy: this.renderer.view.oy,
    };
    this.tools.cancel();
  }

  updatePinch() {
    const pts = [...this.pointers.values()];
    if (pts.length < 2) return;
    const d = Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
    const m = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    const p = this.pinch;
    const k = d / p.dist;
    const wx = (p.mid.x - p.ox) / p.scale;
    const wy = (p.oy - p.mid.y) / p.scale;
    const v = this.renderer.view;
    v.scale = Math.max(1e-5, Math.min(1e6, p.scale * k));
    v.ox = m.x - wx * v.scale;
    v.oy = m.y + wy * v.scale;
    this.requestRender();
  }

  bindUI() {
    document.getElementById("btn-undo").addEventListener("click", () => this.action("undo"));
    document.getElementById("btn-redo").addEventListener("click", () => this.action("redo"));
    document.getElementById("btn-help").addEventListener("click", () => this.action("help"));
    document.getElementById("btn-3d").addEventListener("click", () => this.action("3d"));

    document.getElementById("layer-add").addEventListener("click", () => {
      this.doc.pushUndo();
      const id = this.doc.addLayer();
      this.doc.activeLayer = id;
      this.updateLayers();
      this.requestRender();
    });

    document.getElementById("active-layer").addEventListener("change", (ev) => {
      this.doc.activeLayer = ev.target.value;
      this.updateLayers();
    });

    document.querySelectorAll("[data-toggle]").forEach((b) => {
      b.addEventListener("click", () => this.toggle(b.dataset.toggle));
    });

    document.querySelectorAll("[data-zoom]").forEach((b) => {
      b.addEventListener("click", () => {
        const z = b.dataset.zoom;
        if (z === "fit") this.action("zoom-fit");
        else if (z === "in") this.action("zoom-in");
        else this.action("zoom-out");
      });
    });

    document.getElementById("btn-toggle-left").addEventListener("click", () => {
      document.getElementById("panel-layers").classList.toggle("open");
      document.getElementById("panel-props").classList.remove("open");
    });
    document.getElementById("btn-toggle-right").addEventListener("click", () => {
      document.getElementById("panel-props").classList.toggle("open");
      document.getElementById("panel-layers").classList.remove("open");
    });

    const cmd = document.getElementById("cmd-input");
    cmd.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        this.runCommand(cmd.value);
        cmd.value = "";
      } else if (ev.key === "Escape") {
        cmd.value = "";
        cmd.blur();
      }
    });

    document.getElementById("file-input").addEventListener("change", (ev) => {
      const f = ev.target.files && ev.target.files[0];
      if (f) this.handleFile(f);
      ev.target.value = "";
    });

    document.addEventListener("click", () => this.closeMenu());

    // Vue 3D
    document.getElementById("v3d-close").addEventListener("click", () => {
      document.getElementById("view3d").hidden = true;
    });
    document.querySelectorAll("[data-view]").forEach((b) => {
      b.addEventListener("click", () => this.view3d && this.view3d.setView(b.dataset.view));
    });
    document.getElementById("v3d-height").addEventListener("change", () => {
      if (!this.view3d) return;
      this.view3d.build(this.doc, parseFloat(document.getElementById("v3d-height").value) || 0);
      this.view3d.draw();
    });

    const c3 = document.getElementById("canvas3d");
    let drag3 = null;
    c3.addEventListener("pointerdown", (ev) => {
      drag3 = { x: ev.clientX, y: ev.clientY };
      c3.setPointerCapture(ev.pointerId);
    });
    c3.addEventListener("pointermove", (ev) => {
      if (!drag3 || !this.view3d) return;
      const dx = ev.clientX - drag3.x;
      const dy = ev.clientY - drag3.y;
      drag3 = { x: ev.clientX, y: ev.clientY };
      this.view3d.yaw += dx * 0.008;
      this.view3d.pitch = Math.max(-1.5, Math.min(1.5, this.view3d.pitch - dy * 0.008));
      this.view3d.draw();
    });
    c3.addEventListener("pointerup", () => { drag3 = null; });
    c3.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      if (!this.view3d) return;
      this.view3d.zoom = Math.max(0.02, this.view3d.zoom * Math.exp(-ev.deltaY * 0.0015));
      this.view3d.draw();
    }, { passive: false });
  }

  bindKeyboard() {
    window.addEventListener("keydown", (ev) => {
      const tag = (ev.target.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (ev.key === " ") { this.spaceDown = true; }

      if (ev.ctrlKey || ev.metaKey) {
        const k = ev.key.toLowerCase();
        if (k === "z") { ev.preventDefault(); this.action(ev.shiftKey ? "redo" : "undo"); return; }
        if (k === "y") { ev.preventDefault(); this.action("redo"); return; }
        if (k === "s") { ev.preventDefault(); this.action("save"); return; }
        if (k === "o") { ev.preventDefault(); this.action("open"); return; }
        if (k === "n") { ev.preventDefault(); this.action("new"); return; }
        if (k === "a") { ev.preventDefault(); this.action("selectAll"); return; }
        return;
      }

      if (this.tools.onKey(ev)) {
        ev.preventDefault();
        this.updateHud();
        return;
      }

      switch (ev.key) {
        case "Escape":
          this.tools.cancel();
          this.selection.clear();
          this.updateProps();
          this.updateHud();
          this.requestRender();
          return;
        case "Delete":
        case "Backspace":
          ev.preventDefault();
          this.action("delete");
          return;
        case "F3": ev.preventDefault(); this.toggle("snap"); return;
        case "F6": ev.preventDefault(); this.action("3d"); return;
        case "F7": ev.preventDefault(); this.toggle("grid"); return;
        case "F8": ev.preventDefault(); this.toggle("ortho"); return;
      }

      const map = {
        l: "line", p: "polyline", r: "rect", c: "circle", a: "arc",
        t: "text", d: "dim", s: "select", m: "measure",
      };
      const t = map[ev.key.toLowerCase()];
      if (t) {
        this.setTool(t);
      } else if (ev.key.toLowerCase() === "e") {
        this.action("delete");
      }
    });

    window.addEventListener("keyup", (ev) => {
      if (ev.key === " ") this.spaceDown = false;
    });
  }
}

/* ------------------------------------------------------------------ */

const app = new App();
app.init();
window.vectora = app;
