import test from "node:test";
import assert from "node:assert/strict";
import { Doc } from "../public/js/doc.js";

test("ajout et suppression d'entités", () => {
  const d = new Doc();
  d.add({ type: "line", x1: 0, y1: 0, x2: 1, y2: 1, layer: "L0" });
  assert.equal(d.entities.length, 1);
  assert.equal(d.remove([d.entities[0].id]), 1);
  assert.equal(d.entities.length, 0);
});

test("annuler / rétablir", () => {
  const d = new Doc();
  d.pushUndo();
  d.add({ type: "line", x1: 0, y1: 0, x2: 1, y2: 1, layer: "L0" });
  assert.equal(d.entities.length, 1);
  assert.equal(d.undo(), true);
  assert.equal(d.entities.length, 0);
  assert.equal(d.redo(), true);
  assert.equal(d.entities.length, 1);
});

test("annuler sans historique renvoie false", () => {
  assert.equal(new Doc().undo(), false);
});

test("l'historique est plafonné à 120 états", () => {
  const d = new Doc();
  for (let i = 0; i < 200; i++) d.pushUndo();
  assert.equal(d.undoStack.length, 120);
});

test("calques — suppression en cascade", () => {
  const d = new Doc();
  const id = d.addLayer("Toiture");
  d.add({ type: "line", x1: 0, y1: 0, x2: 1, y2: 1, layer: id });
  d.removeLayer(id);
  assert.equal(d.entities.length, 0);
  assert.equal(d.layers.find((l) => l.id === id), undefined);
});

test("impossible de supprimer le dernier calque", () => {
  const d = new Doc();
  d.layers = [d.layers[0]];
  assert.equal(d.removeLayer(d.layers[0].id), false);
});

test("verrouillage et visibilité", () => {
  const d = new Doc();
  d.layers[0].locked = true;
  assert.equal(d.isLocked({ type: "line", layer: "L0" }), true);
  d.layers[0].locked = false;
  d.layers[0].visible = false;
  assert.equal(d.isLocked({ type: "line", layer: "L0" }), true);
});

test("la bbox ignore les calques masqués", () => {
  const d = new Doc();
  d.add({ type: "line", x1: 0, y1: 0, x2: 10, y2: 10, layer: "L0" });
  d.layers[0].visible = false;
  assert.equal(d.bbox(), null);
});

test("sérialisation et rechargement", () => {
  const d = new Doc();
  d.name = "Plan A";
  d.add({ type: "circle", cx: 1, cy: 2, r: 3, layer: "L0" });
  const d2 = new Doc();
  d2.loadJSON(JSON.parse(JSON.stringify(d.toJSON())));
  assert.equal(d2.name, "Plan A");
  assert.equal(d2.entities.length, 1);
  assert.equal(d2.entities[0].r, 3);
});

test("loadJSON refuse un fichier invalide", () => {
  assert.throws(() => new Doc().loadJSON({ foo: 1 }));
});

test("snapshot / restore conserve les calques", () => {
  const d = new Doc();
  const s = d.snapshot();
  d.addLayer("X");
  d.restore(s);
  assert.equal(d.layers.length, 3);
});

test("les identifiants d'entités sont uniques", () => {
  const d = new Doc();
  const ids = new Set();
  for (let i = 0; i < 500; i++) ids.add(d.add({ type: "line", x1: 0, y1: 0, x2: 1, y2: 1, layer: "L0" }).id);
  assert.equal(ids.size, 500);
});
