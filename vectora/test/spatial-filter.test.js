import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../public/js/geometry.js";

/**
 * VECTORA — non-régression du pré-filtre de bbox
 *
 * `App.snapPoint` et `App.pickEntity` écartent désormais toute entité dont la
 * bbox est à plus de `tol` du curseur, AVANT tout calcul coûteux.
 *
 * Ces tests vérifient l'invariant qui rend cette optimisation sûre :
 *   si un point d'accrochage est à ≤ tol du curseur,
 *   alors le curseur est dans la bbox de l'entité élargie de tol.
 * Si l'invariant tient, le filtre ne peut pas écarter une entité pertinente.
 */

const TOL = 12;

/** Réplique exacte de fastBBox() de app.js. */
function fastBBox(e) {
  if (e.type === "circle") return { minX: e.cx - e.r, minY: e.cy - e.r, maxX: e.cx + e.r, maxY: e.cy + e.r };
  if (e.type === "arc") {
    // Le centre d'un arc est un point d'accrochage, mais il peut tomber HORS
    // de la bbox de l'arc. On l'inclut, sinon l'accrochage au centre est perdu.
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

const inBox = (p, bb, tol) =>
  p.x >= bb.minX - tol && p.x <= bb.maxX + tol && p.y >= bb.minY - tol && p.y <= bb.maxY + tol;

/** Générateur déterministe : les tests doivent être reproductibles. */
function makeRng(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function sampleEntities() {
  const rnd = makeRng(7);
  const out = [];
  for (let i = 0; i < 40; i++) {
    const x = rnd() * 1000, y = rnd() * 1000;
    out.push({ type: "line", x1: x, y1: y, x2: x + rnd() * 300 - 150, y2: y + rnd() * 300 - 150 });
    out.push({ type: "circle", cx: x, cy: y, r: 5 + rnd() * 100 });
    out.push({ type: "rect", x, y, w: rnd() * 200 - 100, h: rnd() * 200 - 100 });
    out.push({ type: "arc", cx: x, cy: y, r: 5 + rnd() * 80, a0: rnd() * 6.28, a1: rnd() * 6.28 });
    out.push({ type: "polyline", points: Array.from({ length: 6 }, () => ({ x: x + rnd() * 200, y: y + rnd() * 200 })), closed: i % 2 === 0 });
    out.push({ type: "text", x, y, text: "Étage 2", height: 10 + rnd() * 20, rotation: 0 });
    out.push({ type: "dim", dimType: "linear", x1: x, y1: y, x2: x + 100, y2: y, offset: 20 });
    out.push({ type: "hatch", points: [{ x, y }, { x: x + 80, y }, { x: x + 80, y: y + 60 }, { x, y: y + 60 }], angle: 0.5, spacing: 8 });
  }
  return out;
}

test("pré-filtre — chaque point d'accrochage est dans sa propre bbox", () => {
  for (const e of sampleEntities()) {
    const bb = fastBBox(e);
    for (const sp of G.snapPoints(e)) {
      assert.ok(inBox(sp.p, bb, 1e-6), `${e.type} : point d'accrochage hors bbox`);
    }
  }
});

test("pré-filtre — accrochage : aucune entité pertinente écartée", () => {
  const rnd = makeRng(99);
  const ents = sampleEntities();
  let checked = 0;

  for (let i = 0; i < 4000; i++) {
    const p = { x: rnd() * 1200 - 100, y: rnd() * 1200 - 100 };
    for (const e of ents) {
      const bb = fastBBox(e);
      const close = inBox(p, bb, TOL);

      for (const sp of G.snapPoints(e)) {
        if (G.dist(p, sp.p) <= TOL) {
          checked++;
          assert.ok(close, `${e.type} : point d'accrochage à ≤ tol mais bbox écartée`);
        }
      }
    }
  }
  assert.ok(checked > 0, "aucun cas d'accrochage rencontré — test non significatif");
});

test("pré-filtre — sélection : aucun objet cliquable écarté", () => {
  const rnd = makeRng(1234);
  const ents = sampleEntities();
  let hits = 0;

  for (let i = 0; i < 4000; i++) {
    const p = { x: rnd() * 1200 - 100, y: rnd() * 1200 - 100 };
    for (const e of ents) {
      if (e.type === "text") continue; // bbox approximative, testée séparément
      if (G.hitTest(e, p, TOL)) {
        hits++;
        assert.ok(inBox(p, fastBBox(e), TOL), `${e.type} : hitTest vrai mais bbox écartée`);
      }
    }
  }
  assert.ok(hits > 0, "aucun clic retenu — test non significatif");
});

test("pré-filtre — texte : bbox et hitTest utilisent la même approximation", () => {
  const t = { type: "text", x: 100, y: 200, text: "Façade sud", height: 12, rotation: 0 };
  const bb = fastBBox(t);
  assert.deepEqual(bb, G.entityBBox(t));
  assert.ok(G.hitTest(t, { x: 110, y: 205 }, 1));
  assert.ok(inBox({ x: 110, y: 205 }, bb, 1));
});

test("pré-filtre — arc : le centre reste accrochable", () => {
  // Arc de 10° à 80°, rayon 10, centré à l'origine : le centre (0,0) est
  // en dehors de la bbox des points de l'arc. Sans inclusion explicite,
  // le pré-filtre écarterait l'entité et l'accrochage au centre disparaîtrait.
  const a = { type: "arc", cx: 0, cy: 0, r: 10, a0: (10 * Math.PI) / 180, a1: (80 * Math.PI) / 180 };
  const bb = fastBBox(a);
  assert.ok(bb.minX <= 0 && bb.minY <= 0, "le centre doit être dans la bbox");

  const centre = G.snapPoints(a).find((s) => s.t === "center");
  assert.ok(centre, "l'arc doit exposer un point d'accrochage central");
  assert.ok(inBox(centre.p, bb, 1e-9), "le centre doit être dans la bbox");
  assert.ok(inBox({ x: 0.5, y: 0.5 }, bb, TOL), "un curseur près du centre ne doit pas écarter l'arc");
});

test("pré-filtre — entité dégénérée : bbox infinie écartée sans erreur", () => {
  const e = { type: "polyline", points: [] };
  const bb = fastBBox(e);
  assert.ok(!Number.isFinite(bb.minX) || bb.minX === 0);
  assert.equal(inBox({ x: 0, y: 0 }, bb, TOL), false);
});

test("pré-filtre — bloc exclu du filtre (bbox d'insertion non représentative)", () => {
  const b = { type: "block", name: "B", x: 0, y: 0, rotation: 0, scale: 1 };
  const bb = fastBBox(b);
  // la bbox d'un bloc est réduite à son point d'insertion : c'est pourquoi
  // pickEntity ne lui applique pas le pré-filtre
  assert.equal(bb.minX, 0);
  assert.equal(bb.maxX, 0);
});
