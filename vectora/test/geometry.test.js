import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../public/js/geometry.js";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test("distToSegment — projection au milieu", () => {
  const r = G.distToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 });
  near(r.d, 3);
  near(r.point.x, 5);
  near(r.point.y, 0);
});

test("distToSegment — clamp au-delà de l'extrémité", () => {
  const r = G.distToSegment({ x: 20, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 });
  near(r.d, 10);
  near(r.point.x, 10);
});

test("circumcircle — triangle rectangle", () => {
  const c = G.circumcircle({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 });
  near(c.c.x, 5);
  near(c.c.y, 5);
  near(c.r, Math.sqrt(50));
});

test("circumcircle — points alignés", () => {
  assert.equal(G.circumcircle({ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 10 }), null);
});

test("arcSweep / angleOnArc", () => {
  near(G.arcSweep(0, Math.PI / 2), Math.PI / 2);
  near(G.arcSweep(Math.PI / 2, 0), (3 * Math.PI) / 2);
  assert.equal(G.angleOnArc(Math.PI / 4, 0, Math.PI / 2), true);
  assert.equal(G.angleOnArc(Math.PI, 0, Math.PI / 2), false);
});

test("entityPolylines — cercle fermé", () => {
  const p = G.entityPolylines({ type: "circle", cx: 0, cy: 0, r: 10 })[0];
  assert.equal(p.length, 73);
  near(p[0].x, p[72].x);
  near(p[0].y, p[72].y);
});

test("entityBBox — ligne, rectangle, cercle", () => {
  assert.deepEqual(G.entityBBox({ type: "line", x1: 0, y1: 0, x2: 10, y2: 5 }), { minX: 0, minY: 0, maxX: 10, maxY: 5 });
  assert.deepEqual(G.entityBBox({ type: "rect", x: 5, y: 5, w: 10, h: 20 }), { minX: 5, minY: 5, maxX: 15, maxY: 25 });
  const c = G.entityBBox({ type: "circle", cx: 0, cy: 0, r: 10 });
  near(c.minX, -10, 1e-3);
  near(c.maxY, 10, 1e-3);
});

test("transformations — translation, rotation, échelle", () => {
  const l = G.translateEntity({ type: "line", x1: 0, y1: 0, x2: 10, y2: 0 }, 5, 3);
  assert.deepEqual([l.x1, l.y1, l.x2, l.y2], [5, 3, 15, 3]);

  const r = G.rotateEntity({ type: "line", x1: 10, y1: 0, x2: 20, y2: 0 }, { x: 0, y: 0 }, Math.PI / 2);
  near(r.x1, 0); near(r.y1, 10); near(r.x2, 0); near(r.y2, 20);

  const rect = G.rotateEntity({ type: "rect", x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 0 }, Math.PI / 4);
  assert.equal(rect.type, "polyline");
  assert.equal(rect.closed, true);

  assert.equal(G.scaleEntity({ type: "circle", cx: 0, cy: 0, r: 5 }, { x: 0, y: 0 }, 2).r, 10);
});

test("hitTest — précision du clic", () => {
  const l = { type: "line", x1: 0, y1: 0, x2: 100, y2: 0 };
  assert.equal(G.hitTest(l, { x: 50, y: 2 }, 5), true);
  assert.equal(G.hitTest(l, { x: 50, y: 40 }, 5), false);
});

test("dimGeometry — cote horizontale et verticale", () => {
  const h = G.dimGeometry({ type: "dim", x1: 0, y1: 0, x2: 100, y2: 0, offset: 20 });
  assert.equal(h.text, "100");
  near(h.q1.y, 20);
  near(h.q2.y, 20);
  assert.equal(h.lines.length, 3);

  const v = G.dimGeometry({ type: "dim", x1: 0, y1: 0, x2: 0, y2: 100, offset: 20 });
  near(v.q1.x, -20);
  near(v.q2.x, -20);
});

test("dimGeometry — texte toujours lisible", () => {
  for (const [x1, y1, x2, y2] of [[100, 0, 0, 0], [100, 100, 0, 0], [0, 100, 0, 0], [0, 0, 100, 100]]) {
    const g = G.dimGeometry({ type: "dim", x1, y1, x2, y2, offset: 10 });
    assert.ok(Math.abs(g.angle) <= Math.PI / 2 + 1e-9, `angle ${g.angle} illisible`);
  }
});

test("intersections — droite / droite", () => {
  const p = G.lineLineIntersection({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 });
  near(p.x, 5); near(p.y, 5);
  assert.equal(G.lineLineIntersection({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 }), null);
  assert.equal(G.lineLineIntersection({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 5, y: 0 }, { x: 6, y: 0 }), null);
});

test("intersections — droite / cercle", () => {
  const pts = G.lineCircleIntersections({ x: -20, y: 0 }, { x: 20, y: 0 }, { x: 0, y: 0 }, 10);
  assert.equal(pts.length, 2);
  near(pts[0].x, -10); near(pts[1].x, 10);
  assert.equal(G.lineCircleIntersections({ x: -20, y: 50 }, { x: 20, y: 50 }, { x: 0, y: 0 }, 10).length, 0);
});

test("intersections — cercle / cercle", () => {
  const pts = G.circleCircleIntersections({ x: 0, y: 0 }, 10, { x: 10, y: 0 }, 10);
  assert.equal(pts.length, 2);
  near(pts[0].x, 5);
  assert.equal(G.circleCircleIntersections({ x: 0, y: 0 }, 1, { x: 100, y: 0 }, 1).length, 0);
});

test("intersectionsOf — arc filtré par son balayage", () => {
  const arc = { type: "arc", cx: 0, cy: 0, r: 10, a0: 0, a1: Math.PI / 2 };
  const line = { type: "line", x1: -20, y1: 0, x2: 20, y2: 0 };
  const pts = G.intersectionsOf(arc, line);
  assert.equal(pts.length, 1);
  near(pts[0].x, 10);
});

test("mirrorEntity — symétrie axiale", () => {
  const l = G.mirrorEntity({ type: "line", x1: 1, y1: 2, x2: 3, y2: 4 }, { x: 0, y: 0 }, { x: 0, y: 10 });
  near(l.x1, -1); near(l.y1, 2); near(l.x2, -3); near(l.y2, 4);

  const c = G.mirrorEntity({ type: "circle", cx: 5, cy: 5, r: 2 }, { x: 0, y: 0 }, { x: 0, y: 10 });
  near(c.cx, -5); near(c.cy, 5); assert.equal(c.r, 2);
});

test("mirrorEntity — arc conserve son orientation", () => {
  const a = G.mirrorEntity({ type: "arc", cx: 10, cy: 0, r: 5, a0: 0, a1: Math.PI / 2 }, { x: 0, y: 0 }, { x: 0, y: 10 });
  near(a.cx, -10);
  const sweep = G.arcSweep(a.a0, a.a1);
  near(sweep, Math.PI / 2, 1e-9);
});

test("offsetEntity — ligne, cercle, rectangle", () => {
  const l = G.offsetEntity({ type: "line", x1: 0, y1: 0, x2: 10, y2: 0 }, 5);
  near(l.y1, 5); near(l.y2, 5);

  const c = G.offsetEntity({ type: "circle", cx: 0, cy: 0, r: 10 }, 5);
  assert.equal(c.r, 15);

  const r = G.offsetEntity({ type: "rect", x: 0, y: 0, w: 20, h: 20 }, 5);
  assert.deepEqual([r.x, r.y, r.w, r.h], [-5, -5, 30, 30]);
});

test("offsetEntity — rayon jamais négatif", () => {
  assert.ok(G.offsetEntity({ type: "circle", cx: 0, cy: 0, r: 2 }, -10).r > 0);
});

test("signedOffsetDistance — signe selon le côté", () => {
  const l = { type: "line", x1: 0, y1: 0, x2: 10, y2: 0 };
  assert.ok(G.signedOffsetDistance(l, { x: 5, y: 3 }) > 0);
  assert.ok(G.signedOffsetDistance(l, { x: 5, y: -3 }) < 0);
});

test("entityLength — polyligne fermée et arc", () => {
  near(G.entityLength({ type: "polyline", points: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }], closed: true }), 12);
  near(G.entityLength({ type: "arc", cx: 0, cy: 0, r: 10, a0: 0, a1: Math.PI / 2 }), 5 * Math.PI);
});

test("formatNumber — arrondi", () => {
  assert.equal(G.formatNumber(3.14159), "3.14");
  assert.equal(G.formatNumber(0), "0");
});
