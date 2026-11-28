import test from "node:test";
import assert from "node:assert/strict";
import { Doc } from "../public/js/doc.js";
import { toDXF, parseDXF, toSVG } from "../public/js/exporters.js";

function sampleDoc() {
  const d = new Doc();
  d.name = "Plan test";
  d.add({ type: "line", x1: 0, y1: 0, x2: 100, y2: 0, layer: "L0" });
  d.add({ type: "circle", cx: 50, cy: 50, r: 25, layer: "L0" });
  d.add({ type: "arc", cx: 0, cy: 0, r: 40, a0: 0, a1: Math.PI / 2, layer: "L1" });
  d.add({ type: "rect", x: 10, y: 10, w: 30, h: 20, layer: "L1" });
  d.add({ type: "polyline", points: [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }], closed: true, layer: "L0" });
  d.add({ type: "text", x: 5, y: 5, text: "Façade sud", height: 12, rotation: 0, layer: "L0" });
  return d;
}

test("DXF — structure R12 valide", () => {
  const dxf = toDXF(sampleDoc());
  assert.ok(dxf.includes("AC1009"));
  assert.ok(dxf.includes("ENTITIES"));
  assert.ok(dxf.trim().endsWith("EOF"));
});

test("DXF — table des calques présente", () => {
  const dxf = toDXF(sampleDoc());
  assert.ok(dxf.includes("Construction"));
});

test("DXF — accents translittérés", () => {
  const dxf = toDXF(sampleDoc());
  assert.ok(dxf.includes("Facade sud"));
  assert.ok(!dxf.includes("Façade"));
});

test("DXF — aller-retour des entités", () => {
  const back = parseDXF(toDXF(sampleDoc()));
  assert.equal(back.entities.length, 6);

  const line = back.entities.find((e) => e.type === "line");
  assert.equal(line.x2, 100);

  const circle = back.entities.find((e) => e.type === "circle");
  assert.equal(circle.r, 25);

  const arc = back.entities.find((e) => e.type === "arc");
  assert.ok(Math.abs(arc.a1 - Math.PI / 2) < 1e-9);

  const polys = back.entities.filter((e) => e.type === "polyline");
  assert.equal(polys.length, 2);
  assert.equal(polys[0].closed, true);
  assert.equal(polys[0].points.length, 4);

  const text = back.entities.find((e) => e.type === "text");
  assert.ok(text.text.startsWith("Facade"));
  assert.equal(text.height, 12);
});

test("DXF — import d'un LWPOLYLINE externe", () => {
  const sample = ["0", "SECTION", "2", "ENTITIES", "0", "LWPOLYLINE", "8", "0", "90", "3", "70", "1",
    "10", "0", "20", "0", "10", "10", "20", "0", "10", "10", "20", "10", "0", "ENDSEC", "0", "EOF"].join("\n");
  const { entities } = parseDXF(sample);
  assert.equal(entities.length, 1);
  assert.equal(entities[0].type, "polyline");
  assert.equal(entities[0].points.length, 3);
  assert.equal(entities[0].closed, true);
});

test("SVG — structure et fermeture", () => {
  const svg = toSVG(sampleDoc());
  assert.ok(svg.startsWith("<svg"));
  assert.ok(svg.trim().endsWith("</svg>"));
  assert.equal((svg.match(/<g /g) || []).length, (svg.match(/<\/g>/g) || []).length);
  assert.equal((svg.match(/<text /g) || []).length, (svg.match(/<\/text>/g) || []).length);
});

test("SVG — une primitive par type d'entité", () => {
  const svg = toSVG(sampleDoc());
  assert.equal((svg.match(/<circle /g) || []).length, 1);
  assert.equal((svg.match(/<path /g) || []).length, 1);
  assert.equal((svg.match(/<polygon /g) || []).length, 1);
});

test("SVG — échappement XML", () => {
  const d = new Doc();
  d.add({ type: "text", x: 0, y: 0, text: "A & B <test>", height: 10, layer: "L0" });
  const svg = toSVG(d);
  assert.ok(svg.includes("A &amp; B &lt;test&gt;"));
});

test("SVG — aucune coordonnée NaN", () => {
  assert.ok(!/NaN/.test(toSVG(sampleDoc())));
});

test("SVG — arc supérieur à 180° utilise le grand arc", () => {
  const d = new Doc();
  d.add({ type: "arc", cx: 0, cy: 0, r: 10, a0: 0, a1: (3 * Math.PI) / 2, layer: "L0" });
  assert.match(toSVG(d), /A 10\.000 10\.000 0 1 1/);
});
