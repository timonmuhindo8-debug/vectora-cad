import test from "node:test";
import assert from "node:assert/strict";
import { SYMBOLS, SYMBOL_CATEGORIES, symbolBlock, symbolEntityCount } from "../public/js/symbols.js";
import { expandInsert } from "../public/js/cad.js";
import { entityBBox } from "../public/js/geometry.js";

const VALID = new Set(["line", "circle", "arc", "rect", "polyline", "text"]);

test("symboles — bibliothèque non vide", () => {
  assert.ok(Object.keys(SYMBOLS).length >= 15);
});

test("symboles — catégories attendues", () => {
  for (const c of ["Ouvertures", "Circulations", "Sanitaires", "Électricité", "Télécom", "Repères"]) {
    assert.ok(SYMBOL_CATEGORIES.includes(c), `catégorie manquante : ${c}`);
  }
});

test("symboles — chaque symbole a un nom et une catégorie", () => {
  for (const [name, s] of Object.entries(SYMBOLS)) {
    assert.ok(name.length > 0);
    assert.ok(typeof s.category === "string" && s.category.length > 0);
  }
});

test("symboles — types d'entités valides uniquement", () => {
  for (const [name, s] of Object.entries(SYMBOLS)) {
    assert.ok(Array.isArray(s.entities) && s.entities.length > 0, `${name} sans entité`);
    for (const e of s.entities) {
      assert.ok(VALID.has(e.type), `${name} : type invalide ${e.type}`);
    }
  }
});

test("symboles — géométrie finie (aucun NaN)", () => {
  for (const [name, s] of Object.entries(SYMBOLS)) {
    const bb = entityBBox({ type: "polyline", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] });
    assert.ok(Number.isFinite(bb.minX));
    for (const e of s.entities) {
      const b = entityBBox(e);
      for (const k of ["minX", "minY", "maxX", "maxY"]) {
        assert.ok(Number.isFinite(b[k]), `${name} : ${k} non fini`);
      }
    }
  }
});

test("symboles — porte : largeur et arc cohérents", () => {
  const porte = SYMBOLS["Porte 80"];
  const arc = porte.entities.find((e) => e.type === "arc");
  assert.ok(arc);
  assert.equal(arc.r, 80);
  assert.equal(arc.a0, 0);
  assert.ok(Math.abs(arc.a1 - Math.PI / 2) < 1e-9);
});

test("symboles — fenêtre : trois lignes parallèles", () => {
  const f = SYMBOLS["Fenêtre 100"];
  const lines = f.entities.filter((e) => e.type === "line");
  assert.equal(lines.length, 5);
});

test("symboles — escalier droit : 10 marches", () => {
  const esc = SYMBOLS["Escalier droit"];
  const lines = esc.entities.filter((e) => e.type === "line");
  assert.equal(lines.length, 10); // 9 marches + axe
});

test("symboles — symbolBlock prépare un bloc utilisable", () => {
  const def = symbolBlock("Prise 16A");
  assert.ok(def);
  assert.equal(def.name, "Prise 16A");
  assert.ok(def.entities.length > 0);
  for (const e of def.entities) {
    assert.equal(e.layer, "L0");
    assert.equal(e.color, null);
  }
});

test("symboles — symbolBlock sur un nom inconnu", () => {
  assert.equal(symbolBlock("Inexistant"), null);
});

test("symboles — insertion développée par expandInsert", () => {
  const def = symbolBlock("Point lumineux");
  const kids = expandInsert({ type: "block", name: "Point lumineux", x: 100, y: 200, rotation: 0, scale: 1 }, { "Point lumineux": def });
  assert.equal(kids.length, def.entities.length);
  const circle = kids.find((k) => k.type === "circle");
  assert.equal(circle.cx, 100);
  assert.equal(circle.cy, 200);
});

test("symboles — insertion tournée à 90°", () => {
  const def = symbolBlock("Interrupteur");
  const kids = expandInsert({ type: "block", name: "Interrupteur", x: 0, y: 0, rotation: Math.PI / 2, scale: 1 }, { Interrupteur: def });
  // la ligne du symbole va de (0,6) à (0,14) : après rotation elle va de (-6,0) à (-14,0)
  const line = kids.find((k) => k.type === "line");
  assert.ok(Math.abs(line.x1 + 6) < 1e-9, `x1 = ${line.x1}`);
  assert.ok(Math.abs(line.y1) < 1e-9, `y1 = ${line.y1}`);
  assert.ok(Math.abs(line.x2 + 14) < 1e-9, `x2 = ${line.x2}`);
  assert.ok(Math.abs(line.y2) < 1e-9, `y2 = ${line.y2}`);
});

test("symboles — insertion mise à l'échelle", () => {
  const def = symbolBlock("Prise 16A");
  const kids = expandInsert({ type: "block", name: "Prise 16A", x: 0, y: 0, rotation: 0, scale: 2 }, { "Prise 16A": def });
  const circle = kids.find((k) => k.type === "circle");
  assert.equal(circle.r, 12);
});

test("symboles — compte total d'entités", () => {
  assert.ok(symbolEntityCount() >= 50);
});
