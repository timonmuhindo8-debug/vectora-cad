import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../public/js/geometry.js";
import {
  trimEntity, extendEntity, filletLines, hatchSegments, closedOutline,
  expandInsert, blockDefinition,
} from "../public/js/cad.js";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const line = (x1, y1, x2, y2) => ({ type: "line", x1, y1, x2, y2 });

/* ---------------- Découpage ---------------- */

test("trimEntity — supprime le tronçon cliqué", () => {
  const target = line(0, 0, 100, 0);
  const cutter = line(50, -10, 50, 10);
  const rest = trimEntity(target, [cutter], { x: 25, y: 0 });
  assert.equal(rest.length, 1);
  near(rest[0].x1, 50);
  near(rest[0].x2, 100);
});

test("trimEntity — conserve le tronçon opposé", () => {
  const target = line(0, 0, 100, 0);
  const cutter = line(50, -10, 50, 10);
  const rest = trimEntity(target, [cutter], { x: 75, y: 0 });
  assert.equal(rest.length, 1);
  near(rest[0].x1, 0);
  near(rest[0].x2, 50);
});

test("trimEntity — deux coupes, tronçon central retiré", () => {
  const target = line(0, 0, 100, 0);
  const cutters = [line(30, -10, 30, 10), line(70, -10, 70, 10)];
  const rest = trimEntity(target, cutters, { x: 50, y: 0 });
  assert.equal(rest.length, 2);
  near(rest[0].x2, 30);
  near(rest[1].x1, 70);
});

test("trimEntity — sans intersection, l'entité est intacte", () => {
  const target = line(0, 0, 100, 0);
  const rest = trimEntity(target, [line(0, 50, 100, 50)], { x: 50, y: 0 });
  assert.equal(rest.length, 1);
  assert.equal(rest[0], target);
});

test("trimEntity — cercle coupé par une droite", () => {
  const circle = { type: "circle", cx: 0, cy: 0, r: 10 };
  // le clic est dans la moitié supérieure : c'est elle qui disparaît
  const rest = trimEntity(circle, [line(-20, 0, 20, 0)], { x: 0, y: 10 });
  assert.equal(rest.length, 1);
  assert.equal(rest[0].type, "arc");
  near(rest[0].a0, Math.PI);
  near(rest[0].a1, Math.PI * 2);
});

test("trimEntity — cercle : clic dans la moitié inférieure", () => {
  const circle = { type: "circle", cx: 0, cy: 0, r: 10 };
  const rest = trimEntity(circle, [line(-20, 0, 20, 0)], { x: 0, y: -10 });
  assert.equal(rest.length, 1);
  near(rest[0].a0, 0);
  near(rest[0].a1, Math.PI);
});

/* ---------------- Prolongement ---------------- */

test("extendEntity — prolonge jusqu'à la limite", () => {
  const target = line(0, 0, 10, 0);
  const res = extendEntity(target, [line(30, -10, 30, 10)], { x: 9, y: 0 });
  assert.ok(res);
  near(res.x2, 30);
  near(res.x1, 0);
});

test("extendEntity — prolonge dans l'autre sens", () => {
  const target = line(0, 0, 10, 0);
  const res = extendEntity(target, [line(-30, -10, -30, 10)], { x: 1, y: 0 });
  assert.ok(res);
  near(res.x1, -30);
});

test("extendEntity — aucune limite rencontrée", () => {
  assert.equal(extendEntity(line(0, 0, 10, 0), [line(0, 50, 10, 50)], { x: 9, y: 0 }), null);
});

test("extendEntity — ignore les entités non linéaires", () => {
  assert.equal(extendEntity({ type: "circle", cx: 0, cy: 0, r: 5 }, [], { x: 1, y: 0 }), null);
});

/* ---------------- Raccordement ---------------- */

test("filletLines — raccord perpendiculaire", () => {
  const l1 = line(0, 0, 100, 0);
  const l2 = line(0, 0, 0, 100);
  const res = filletLines(l1, l2, 10);
  assert.ok(res);
  near(res.arc.r, 10);
  near(res.arc.cx, 10);
  near(res.arc.cy, 10);
  near(res.l1.x1, 10);
  near(res.l2.y1, 10);
});

test("filletLines — lignes parallèles refusées", () => {
  assert.equal(filletLines(line(0, 0, 100, 0), line(0, 10, 100, 10), 5), null);
});

test("filletLines — rayon nul refusé", () => {
  assert.equal(filletLines(line(0, 0, 100, 0), line(0, 0, 0, 100), 0), null);
});

/* ---------------- Hachures ---------------- */

test("hatchSegments — lignes parallèles dans un carré", () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  const segs = hatchSegments(square, 0, 2);
  assert.equal(segs.length, 4);
  for (const [a, b] of segs) {
    near(a.y, b.y);
    near(Math.abs(b.x - a.x), 10);
  }
});

test("hatchSegments — contour dégénéré", () => {
  assert.equal(hatchSegments([{ x: 0, y: 0 }, { x: 1, y: 1 }], 0, 1).length, 0);
});

test("hatchSegments — espacement invalide protégé", () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  assert.ok(hatchSegments(square, 0, 0).length > 0);
});

test("closedOutline — rectangle, cercle, polyligne", () => {
  assert.equal(closedOutline({ type: "rect", x: 0, y: 0, w: 10, h: 10 }).length, 4);
  assert.equal(closedOutline({ type: "circle", cx: 0, cy: 0, r: 5 }).length, 72);
  assert.equal(closedOutline({ type: "polyline", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], closed: true }).length, 3);
  assert.equal(closedOutline({ type: "polyline", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], closed: false }), null);
  assert.equal(closedOutline({ type: "line", x1: 0, y1: 0, x2: 1, y2: 1 }), null);
});

/* ---------------- Blocs ---------------- */

test("bloc — définition ramenée à l'origine", () => {
  const def = blockDefinition([line(10, 10, 20, 10)], { x: 10, y: 10 });
  near(def[0].x1, 0);
  near(def[0].y1, 0);
  near(def[0].x2, 10);
});

test("bloc — insertion translatée", () => {
  const blocks = { B: { entities: [line(0, 0, 10, 0)] } };
  const kids = expandInsert({ type: "block", name: "B", x: 100, y: 50, rotation: 0, scale: 1 }, blocks);
  assert.equal(kids.length, 1);
  near(kids[0].x1, 100);
  near(kids[0].y1, 50);
  near(kids[0].x2, 110);
});

test("bloc — insertion tournée et mise à l'échelle", () => {
  const blocks = { B: { entities: [line(0, 0, 10, 0)] } };
  const kids = expandInsert({ type: "block", name: "B", x: 0, y: 0, rotation: Math.PI / 2, scale: 2 }, blocks);
  near(kids[0].x2, 0, 1e-9);
  near(kids[0].y2, 20, 1e-9);
});

test("bloc — cercle et texte transformés", () => {
  const blocks = { B: { entities: [{ type: "circle", cx: 5, cy: 0, r: 5 }, { type: "text", x: 0, y: 0, text: "A", height: 10, rotation: 0 }] } };
  const kids = expandInsert({ type: "block", name: "B", x: 0, y: 0, rotation: 0, scale: 3 }, blocks);
  near(kids[0].cx, 15);
  near(kids[0].r, 15);
  near(kids[1].height, 30);
});

test("bloc — nom inconnu renvoie une liste vide", () => {
  assert.deepEqual(expandInsert({ type: "block", name: "X", x: 0, y: 0 }, {}), []);
});

/* ---------------- Cotations ---------------- */

test("cotation linéaire — horizontale", () => {
  const g = G.dimGeometry({ type: "dim", dimType: "linear", x1: 0, y1: 0, x2: 100, y2: 0, offset: 20 });
  assert.equal(g.text, "100");
  near(g.angle, 0);
  near(g.q1.y, 20);
  assert.equal(g.arrows.length, 2);
});

test("cotation linéaire — verticale", () => {
  const g = G.dimGeometry({ type: "dim", dimType: "linear", x1: 0, y1: 0, x2: 0, y2: 100, offset: 20 });
  assert.equal(g.text, "100");
  near(g.angle, Math.PI / 2);
  near(g.q1.x, 20);
});

test("cotation alignée — mesure la vraie longueur", () => {
  const g = G.dimGeometry({ type: "dim", dimType: "aligned", x1: 0, y1: 0, x2: 30, y2: 40, offset: 10 });
  assert.equal(g.text, "50");
});

test("cotation angulaire — 90°", () => {
  const g = G.dimGeometry({ type: "dim", dimType: "angular", cx: 0, cy: 0, x1: 10, y1: 0, x2: 0, y2: 10, radius: 20 });
  assert.equal(g.text, "90°");
  assert.equal(g.arcs.length, 1);
  near(g.arcs[0].r, 20);
});

test("cotation angulaire — 45°", () => {
  const g = G.dimGeometry({ type: "dim", dimType: "angular", cx: 0, cy: 0, x1: 10, y1: 0, x2: 10, y2: 10, radius: 20 });
  assert.equal(g.text, "45°");
});

test("cotation de rayon", () => {
  const g = G.dimGeometry({ type: "dim", dimType: "radius", cx: 0, cy: 0, r: 25, angle: 0 });
  assert.equal(g.text, "R25");
  assert.equal(g.arrows.length, 1);
});

test("cotation de diamètre", () => {
  const g = G.dimGeometry({ type: "dim", dimType: "diameter", cx: 0, cy: 0, r: 25, angle: 0 });
  assert.equal(g.text, "Ø50");
  assert.equal(g.arrows.length, 2);
});

test("cotation — style : décimales et suffixe", () => {
  const g = G.dimGeometry(
    { type: "dim", dimType: "linear", x1: 0, y1: 0, x2: 100, y2: 0, offset: 20 },
    { precision: 1, suffix: "mm" }
  );
  assert.equal(g.text, "100 mm");
});

test("cotation — style : précision appliquée", () => {
  const g = G.dimGeometry(
    { type: "dim", dimType: "linear", x1: 0, y1: 0, x2: 33.3333, y2: 0, offset: 20 },
    { precision: 1 }
  );
  assert.equal(g.text, "33.3");
});

test("cotation — poignées par type", () => {
  assert.equal(G.gripsOf({ type: "dim", dimType: "linear", x1: 0, y1: 0, x2: 10, y2: 0, offset: 5 }).length, 3);
  assert.equal(G.gripsOf({ type: "dim", dimType: "angular", cx: 0, cy: 0, x1: 1, y1: 0, x2: 0, y2: 1, radius: 5 }).length, 4);
  assert.equal(G.gripsOf({ type: "dim", dimType: "radius", cx: 0, cy: 0, r: 5, angle: 0 }).length, 2);
});

test("cotation — poignée de rayon modifie le rayon", () => {
  const e = { type: "dim", dimType: "radius", cx: 0, cy: 0, r: 5, angle: 0 };
  const out = G.applyGrip(e, { kind: "radius" }, { x: 12, y: 0 });
  near(out.r, 12);
});

test("cotation — bbox inclut l'arc angulaire", () => {
  const bb = G.entityBBox({ type: "dim", dimType: "angular", cx: 0, cy: 0, x1: 10, y1: 0, x2: 0, y2: 10, radius: 20 });
  assert.ok(bb.maxX > 0 && bb.maxY > 0);
});
