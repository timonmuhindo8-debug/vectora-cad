import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../public/js/geometry.js";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test("gripsOf — nombre de poignées par type", () => {
  assert.equal(G.gripsOf({ type: "line", x1: 0, y1: 0, x2: 10, y2: 0 }).length, 3);
  assert.equal(G.gripsOf({ type: "rect", x: 0, y: 0, w: 10, h: 10 }).length, 5);
  assert.equal(G.gripsOf({ type: "circle", cx: 0, cy: 0, r: 10 }).length, 5);
  assert.equal(G.gripsOf({ type: "arc", cx: 0, cy: 0, r: 10, a0: 0, a1: 1 }).length, 3);
  assert.equal(G.gripsOf({ type: "polyline", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }] }).length, 3);
  assert.equal(G.gripsOf({ type: "text", x: 0, y: 0, text: "a" }).length, 1);
  assert.equal(G.gripsOf({ type: "dim", x1: 0, y1: 0, x2: 10, y2: 0, offset: 5 }).length, 3);
});

test("applyGrip — extrémité de ligne", () => {
  const l = { type: "line", x1: 0, y1: 0, x2: 10, y2: 0 };
  const a = G.applyGrip(l, { kind: "p1" }, { x: 5, y: 5 });
  assert.deepEqual([a.x1, a.y1, a.x2, a.y2], [5, 5, 10, 0]);
  const b = G.applyGrip(l, { kind: "p2" }, { x: 20, y: -3 });
  assert.deepEqual([b.x1, b.y1, b.x2, b.y2], [0, 0, 20, -3]);
});

test("applyGrip — déplacement par le milieu", () => {
  const l = { type: "line", x1: 0, y1: 0, x2: 10, y2: 0 };
  const m = G.applyGrip(l, { kind: "move" }, { x: 15, y: 5 });
  assert.deepEqual([m.x1, m.y1, m.x2, m.y2], [10, 5, 20, 5]);
});

test("applyGrip — coin de rectangle garde le coin opposé fixe", () => {
  const r = { type: "rect", x: 0, y: 0, w: 10, h: 10 };
  const a = G.applyGrip(r, { kind: "c0" }, { x: -5, y: -5 });
  assert.deepEqual([a.x, a.y, a.w, a.h], [-5, -5, 15, 15]);

  const b = G.applyGrip(r, { kind: "c2" }, { x: 20, y: 30 });
  assert.deepEqual([b.x, b.y, b.w, b.h], [0, 0, 20, 30]);
});

test("applyGrip — rayon de cercle", () => {
  const c = { type: "circle", cx: 0, cy: 0, r: 10 };
  const a = G.applyGrip(c, { kind: "r" }, { x: 25, y: 0 });
  assert.equal(a.r, 25);
  const b = G.applyGrip(c, { kind: "move" }, { x: 7, y: 8 });
  assert.deepEqual([b.cx, b.cy, b.r], [7, 8, 10]);
});

test("applyGrip — rayon jamais nul", () => {
  const c = { type: "circle", cx: 0, cy: 0, r: 10 };
  assert.ok(G.applyGrip(c, { kind: "r" }, { x: 0, y: 0 }).r > 0);
});

test("applyGrip — angles d'arc", () => {
  const a = { type: "arc", cx: 0, cy: 0, r: 10, a0: 0, a1: Math.PI / 2 };
  const g = G.applyGrip(a, { kind: "a1" }, { x: 0, y: 10 });
  near(g.a1, Math.PI / 2);
  const h = G.applyGrip(a, { kind: "a0" }, { x: 0, y: -10 });
  near(h.a0, -Math.PI / 2);
});

test("applyGrip — sommet de polyligne", () => {
  const p = { type: "polyline", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] };
  const a = G.applyGrip(p, { kind: "v", index: 1 }, { x: 15, y: 5 });
  assert.deepEqual(a.points[1], { x: 15, y: 5 });
  assert.deepEqual(a.points[0], { x: 0, y: 0 });
});

test("applyGrip — décalage de cote", () => {
  const d = { type: "dim", x1: 0, y1: 0, x2: 100, y2: 0, offset: 20 };
  const a = G.applyGrip(d, { kind: "offset" }, { x: 50, y: 40 });
  near(a.offset, 40);
});

test("applyGrip — ne modifie pas l'entité d'origine", () => {
  const l = { type: "line", x1: 0, y1: 0, x2: 10, y2: 0 };
  G.applyGrip(l, { kind: "p1" }, { x: 99, y: 99 });
  assert.deepEqual([l.x1, l.y1], [0, 0]);
});

test("rectArrayCopies — nombre et positions", () => {
  const ents = [{ type: "line", x1: 0, y1: 0, x2: 1, y2: 0 }];
  const copies = G.rectArrayCopies(ents, 3, 2, 10, 5);
  assert.equal(copies.length, 5);
  const xs = copies.map((c) => c.x1).sort((a, b) => a - b);
  assert.deepEqual(xs, [0, 10, 10, 20, 20]);
});

test("rectArrayCopies — 1×1 ne crée rien", () => {
  assert.equal(G.rectArrayCopies([{ type: "line", x1: 0, y1: 0, x2: 1, y2: 0 }], 1, 1, 10, 10).length, 0);
});

test("polarArrayCopies — 360° répartit sans doublon", () => {
  const ents = [{ type: "circle", cx: 10, cy: 0, r: 1 }];
  const copies = G.polarArrayCopies(ents, 6, 360, { x: 0, y: 0 });
  assert.equal(copies.length, 5);
  const angles = copies
    .map((c) => ((Math.round((Math.atan2(c.cy, c.cx) * 180) / Math.PI) % 360) + 360) % 360)
    .sort((a, b) => a - b);
  assert.deepEqual(angles, [60, 120, 180, 240, 300]);
});

test("polarArrayCopies — angle partiel", () => {
  const ents = [{ type: "circle", cx: 10, cy: 0, r: 1 }];
  const copies = G.polarArrayCopies(ents, 3, 180, { x: 0, y: 0 });
  assert.equal(copies.length, 2);
  near(copies[0].cx, 0, 1e-9);
  near(copies[0].cy, 10, 1e-9);
  near(copies[1].cx, -10, 1e-9);
});

test("polarArrayCopies — plusieurs entités par copie", () => {
  const ents = [
    { type: "line", x1: 0, y1: 0, x2: 1, y2: 0 },
    { type: "circle", cx: 1, cy: 1, r: 1 },
  ];
  assert.equal(G.polarArrayCopies(ents, 4, 360, { x: 0, y: 0 }).length, 6);
});
