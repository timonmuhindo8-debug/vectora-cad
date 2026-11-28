/**
 * VECTORA — bibliothèque de symboles techniques
 * Géométrie exprimée en unités de dessin, origine au point d'insertion.
 * Chaque symbole devient un bloc insérable (rotation et échelle libres).
 */

const L = (x1, y1, x2, y2) => ({ type: "line", x1, y1, x2, y2 });
const C = (cx, cy, r) => ({ type: "circle", cx, cy, r });
const A = (cx, cy, r, a0, a1) => ({ type: "arc", cx, cy, r, a0, a1 });
const R = (x, y, w, h) => ({ type: "rect", x, y, w, h });
const P = (points, closed = false) => ({ type: "polyline", points, closed });
const T = (x, y, text, height = 10) => ({ type: "text", x, y, text, height, rotation: 0 });

/** Porte battante : charnière à l'origine, ouverture vers +X. */
function door(width) {
  return [
    L(0, 0, 0, width),
    A(0, 0, width, 0, Math.PI / 2),
    L(0, 0, 0, -4),
    L(width, 0, width, -4),
  ];
}

/** Porte à double battant. */
function doubleDoor(width) {
  const half = width / 2;
  return [
    L(0, 0, 0, half),
    A(0, 0, half, 0, Math.PI / 2),
    L(width, 0, width, half),
    A(width, 0, half, Math.PI / 2, Math.PI),
  ];
}

/** Fenêtre en plan : deux tableaux et un vitrage. */
function windowSymbol(width) {
  return [
    L(0, -5, width, -5),
    L(0, 5, width, 5),
    L(0, 0, width, 0),
    L(0, -5, 0, 5),
    L(width, -5, width, 5),
  ];
}

/** Escalier droit : marches régulières et sens de montée. */
function straightStair(width = 100, length = 200, steps = 10) {
  const out = [R(0, 0, width, length)];
  for (let i = 1; i < steps; i++) {
    const y = (length / steps) * i;
    out.push(L(0, y, width, y));
  }
  out.push(L(width / 2, 10, width / 2, length - 10));
  out.push(P([{ x: width / 2, y: length - 10 }, { x: width / 2 - 5, y: length - 22 }, { x: width / 2 + 5, y: length - 22 }], true));
  return out;
}

/** Escalier en L : une volée droite et un palier. */
function lStair() {
  const out = [R(0, 0, 100, 200), R(0, 200, 200, 100)];
  for (let i = 1; i < 10; i++) out.push(L(0, 20 * i, 100, 20 * i));
  for (let i = 1; i < 5; i++) out.push(L(100 + 20 * i, 200, 100 + 20 * i, 300));
  return out;
}

export const SYMBOLS = {
  /* ---- Ouvertures ---- */
  "Porte 80": { category: "Ouvertures", entities: door(80) },
  "Porte 90": { category: "Ouvertures", entities: door(90) },
  "Porte double 160": { category: "Ouvertures", entities: doubleDoor(160) },
  "Fenêtre 100": { category: "Ouvertures", entities: windowSymbol(100) },
  "Fenêtre 140": { category: "Ouvertures", entities: windowSymbol(140) },

  /* ---- Circulations ---- */
  "Escalier droit": { category: "Circulations", entities: straightStair() },
  "Escalier en L": { category: "Circulations", entities: lStair() },

  /* ---- Sanitaires ---- */
  "WC suspendu": {
    category: "Sanitaires",
    entities: [R(0, 0, 40, 15), L(20, 15, 20, 22), C(20, 40, 18)],
  },
  "Lavabo": {
    category: "Sanitaires",
    entities: [R(0, 0, 60, 45), C(30, 20, 12), C(30, 38, 3)],
  },
  "Douche": {
    category: "Sanitaires",
    entities: [R(0, 0, 90, 90), L(0, 0, 90, 90), L(90, 0, 0, 90), C(45, 45, 4)],
  },
  "Baignoire": {
    category: "Sanitaires",
    entities: [R(0, 0, 170, 75), R(8, 8, 154, 59), C(150, 37, 5)],
  },
  "Évier": {
    category: "Sanitaires",
    entities: [R(0, 0, 60, 45), C(30, 20, 10), L(30, 38, 30, 45)],
  },

  /* ---- Électricité ---- */
  "Prise 16A": {
    category: "Électricité",
    entities: [C(0, 0, 6), L(-2, -3, -2, 3), L(2, -3, 2, 3)],
  },
  "Interrupteur": {
    category: "Électricité",
    entities: [C(0, 0, 6), L(0, 6, 0, 14)],
  },
  "Point lumineux": {
    category: "Électricité",
    entities: [C(0, 0, 8), L(-8, 0, 8, 0), L(0, -8, 0, 8)],
  },
  "Tableau électrique": {
    category: "Électricité",
    entities: [R(0, 0, 30, 20), L(0, 0, 30, 20)],
  },
  "Détecteur de fumée": {
    category: "Électricité",
    entities: [C(0, 0, 8), C(0, 0, 3)],
  },

  /* ---- Télécommunications ---- */
  "Prise RJ45": {
    category: "Télécom",
    entities: [R(0, 0, 14, 10), L(3, 10, 3, 4), L(11, 10, 11, 4), L(3, 7, 11, 7)],
  },
  "Prise téléphonique": {
    category: "Télécom",
    entities: [R(0, 0, 14, 10), C(7, 5, 2.5), L(7, 7.5, 7, 10)],
  },
  "Tableau de communication": {
    category: "Télécom",
    entities: [R(0, 0, 40, 30), L(0, 0, 40, 30), L(0, 30, 40, 0)],
  },

  /* ---- Repères ---- */
  "Flèche du Nord": {
    category: "Repères",
    entities: [
      L(0, 0, 0, 40),
      P([{ x: 0, y: 40 }, { x: -6, y: 30 }, { x: 0, y: 34 }, { x: 6, y: 30 }], true),
      T(8, 34, "N", 12),
    ],
  },
};

export const SYMBOL_CATEGORIES = [...new Set(Object.values(SYMBOLS).map((s) => s.category))];

/** Définition de bloc prête à enregistrer dans le document. */
export function symbolBlock(name) {
  const s = SYMBOLS[name];
  if (!s) return null;
  return {
    name,
    entities: s.entities.map((e) => ({ ...JSON.parse(JSON.stringify(e)), layer: "L0", color: null, lineWidth: null })),
  };
}

/** Nombre total d'entités de la bibliothèque (contrôle d'intégrité). */
export function symbolEntityCount() {
  return Object.values(SYMBOLS).reduce((n, s) => n + s.entities.length, 0);
}
