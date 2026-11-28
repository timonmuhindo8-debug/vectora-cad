import test from "node:test";
import assert from "node:assert/strict";
import { Doc } from "../public/js/doc.js";
import { buildPDF, pdfText, hexToRgb, arcBeziers } from "../public/js/pdf.js";

function sampleDoc() {
  const d = new Doc();
  d.name = "Plan test";
  d.add({ type: "line", x1: 0, y1: 0, x2: 100, y2: 0, layer: "L0" });
  d.add({ type: "rect", x: 0, y: 0, w: 100, h: 60, layer: "L0" });
  d.add({ type: "circle", cx: 50, cy: 30, r: 20, layer: "L1" });
  d.add({ type: "arc", cx: 0, cy: 0, r: 40, a0: 0, a1: Math.PI / 2, layer: "L1" });
  d.add({ type: "text", x: 5, y: 5, text: "Façade sud", height: 8, rotation: 0, layer: "L0" });
  d.add({ type: "dim", dimType: "linear", x1: 0, y1: 0, x2: 100, y2: 0, offset: 15, layer: "L2" });
  d.add({ type: "hatch", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }], angle: 0, spacing: 10, layer: "L1" });
  return d;
}

const asText = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
};

test("PDF — en-tête et fin de fichier", () => {
  const { bytes } = buildPDF(sampleDoc());
  const s = asText(bytes);
  assert.ok(s.startsWith("%PDF-1.4"));
  assert.ok(s.trimEnd().endsWith("%%EOF"));
});

test("PDF — structure xref et trailer", () => {
  const { bytes } = buildPDF(sampleDoc());
  const s = asText(bytes);
  assert.ok(s.includes("\nxref\n"));
  assert.ok(s.includes("/Type /Catalog"));
  assert.ok(s.includes("/Type /Pages"));
  assert.ok(s.includes("/Type /Page "));
  assert.ok(s.includes("trailer"));
  assert.ok(s.includes("/Root 1 0 R"));
  assert.ok(s.includes("startxref"));
});

test("PDF — les décalages xref pointent sur les objets", () => {
  const { bytes } = buildPDF(sampleDoc());
  const s = asText(bytes);
  const startxref = parseInt(s.slice(s.lastIndexOf("startxref") + 10).trim(), 10);
  assert.equal(s.slice(startxref, startxref + 4), "xref");

  const entries = s.slice(startxref).split("\n").filter((l) => /^\d{10} \d{5} n $/.test(l));
  assert.ok(entries.length >= 5);
  entries.forEach((line, i) => {
    const off = parseInt(line.slice(0, 10), 10);
    assert.ok(s.slice(off).startsWith(`${i + 1} 0 obj`), `objet ${i + 1} mal référencé`);
  });
});

test("PDF — format de page A4 paysage", () => {
  const { width, height } = buildPDF(sampleDoc(), { pageSize: "A4", landscape: true });
  assert.ok(Math.abs(width - 841.89) < 0.01);
  assert.ok(Math.abs(height - 595.276) < 0.01);
});

test("PDF — format A3 portrait", () => {
  const { width, height } = buildPDF(sampleDoc(), { pageSize: "A3" });
  assert.ok(Math.abs(width - 841.89) < 0.01);
  assert.ok(Math.abs(height - 1190.551) < 0.01);
});

test("PDF — le dessin tient dans la page avec les marges", () => {
  const doc = sampleDoc();
  const { scale, width, height } = buildPDF(doc, { pageSize: "A4", landscape: true, margin: 10 });
  const bb = doc.bbox();
  const m = 10 * (72 / 25.4);
  assert.ok((bb.maxX - bb.minX) * scale <= width - 2 * m + 0.01);
  assert.ok((bb.maxY - bb.minY) * scale <= height - 2 * m + 0.01);
});

test("PDF — opérateurs vectoriels présents", () => {
  const { content } = buildPDF(sampleDoc());
  assert.ok(/\bm\b/.test(content));
  assert.ok(/\bl\b/.test(content));
  assert.ok(/\bS\b/.test(content));
  assert.ok(/\bc\b/.test(content), "courbes de Bézier absentes");
  assert.ok(/\bre\b/.test(content), "rectangle absent");
  assert.ok(content.includes("BT") && content.includes("ET"), "texte absent");
});

test("PDF — calques exportés en Optional Content Groups", () => {
  const { bytes } = buildPDF(sampleDoc());
  const s = asText(bytes);
  assert.ok(s.includes("/OCProperties"));
  assert.ok(s.includes("/Type /OCG"));
  assert.ok(s.includes("/OC /MC0 BDC"));
  assert.ok(s.includes("EMC"));
});

test("PDF — calque masqué absent du fichier", () => {
  const doc = sampleDoc();
  doc.layers[1].visible = false;
  const { bytes } = buildPDF(doc);
  const s = asText(bytes);
  assert.ok(!s.includes("Construction"));
});

test("PDF — couleurs et épaisseurs émises", () => {
  const { content } = buildPDF(sampleDoc());
  assert.ok(/\d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)? RG/.test(content));
  assert.ok(/\d+(\.\d+)? w/.test(content));
});

test("PDF — texte accentué encodé en octal WinAnsi", () => {
  assert.equal(pdfText("Façade"), "Fa\\347ade");
  assert.equal(pdfText("Ø50"), "\\33050");
  assert.equal(pdfText("a(b)c"), "a\\(b\\)c");
  assert.equal(pdfText("a\\b"), "a\\\\b");
});

test("PDF — hexToRgb", () => {
  assert.deepEqual(hexToRgb("#ff0000"), { r: 1, g: 0, b: 0 });
  assert.deepEqual(hexToRgb("#000000"), { r: 0, g: 0, b: 0 });
  const w = hexToRgb("#ffffff");
  assert.equal(w.r, 1);
  assert.equal(w.b, 1);
});

test("PDF — arcBeziers : cercle complet en 4 courbes", () => {
  const segs = arcBeziers(0, 0, 10, 0, Math.PI * 2);
  assert.equal(segs.length, 4);
  const first = segs[0][0];
  assert.ok(Math.abs(first.x - 10) < 1e-9);
  assert.ok(Math.abs(first.y) < 1e-9);
});

test("PDF — arcBeziers : quart de cercle en 1 courbe", () => {
  assert.equal(arcBeziers(0, 0, 10, 0, Math.PI / 2).length, 1);
});

test("PDF — arcBeziers : rayon nul", () => {
  assert.equal(arcBeziers(0, 0, 0, 0, 1).length, 0);
});

test("PDF — document vide reste valide", () => {
  const d = new Doc();
  const { bytes } = buildPDF(d);
  const s = asText(bytes);
  assert.ok(s.startsWith("%PDF-1.4"));
  assert.ok(s.trimEnd().endsWith("%%EOF"));
  assert.ok(!/NaN/.test(s));
});

test("PDF — aucun NaN dans le flux", () => {
  assert.ok(!/NaN/.test(buildPDF(sampleDoc()).content));
});

test("PDF — bloc inséré développé dans le PDF", () => {
  const d = new Doc();
  d.blocks.B = { name: "B", entities: [{ type: "line", x1: 0, y1: 0, x2: 10, y2: 0, layer: "L0" }] };
  d.add({ type: "block", name: "B", x: 0, y: 0, rotation: 0, scale: 1, layer: "L0" });
  const { content } = buildPDF(d);
  assert.ok(/\bm\b/.test(content));
  assert.ok(content.includes(" l "));
});
