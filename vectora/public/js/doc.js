/**
 * VECTORA — modèle de document
 * Entités, calques, unités, historique (annuler / rétablir).
 */

import { bboxUnion, entityBBox } from "./geometry.js";

export const UNITS = {
  mm: { label: "Millimètres", short: "mm", grid: 10 },
  cm: { label: "Centimètres", short: "cm", grid: 1 },
  m: { label: "Mètres", short: "m", grid: 1 },
};

const PALETTE = ["#e7eefb", "#ffb020", "#38bdf8", "#34d399", "#f472b6", "#a78bfa", "#fb923c", "#94a3b8"];

let uid = 0;
export function newId(prefix = "e") {
  uid += 1;
  return `${prefix}${Date.now().toString(36)}${uid.toString(36)}`;
}

export class Doc {
  constructor() {
    this.reset();
  }

  reset() {
    this.name = "Sans titre";
    this.units = "mm";
    this.gridSize = 10;
    this.layers = [
      { id: "L0", name: "0 — Général", color: "#e7eefb", lineWidth: 1, visible: true, locked: false },
      { id: "L1", name: "Construction", color: "#38bdf8", lineWidth: 1, visible: true, locked: false },
      { id: "L2", name: "Cotation", color: "#ffb020", lineWidth: 1, visible: true, locked: false },
    ];
    this.activeLayer = "L0";
    this.entities = [];
    this.blocks = {};
    this.dimStyle = { textHeight: 3.2, arrowSize: 3.2, precision: 2, suffix: "" };
    this.theme = "dark";
    this.undoStack = [];
    this.redoStack = [];
    this.dirty = false;
  }

  /* ---------------- calques ---------------- */

  getLayer(id) {
    return this.layers.find((l) => l.id === id) || this.layers[0];
  }

  addLayer(name) {
    const id = newId("L");
    const color = PALETTE[this.layers.length % PALETTE.length];
    this.layers.push({ id, name: name || `Calque ${this.layers.length}`, color, lineWidth: 1, visible: true, locked: false });
    return id;
  }

  removeLayer(id) {
    if (this.layers.length <= 1) return false;
    this.layers = this.layers.filter((l) => l.id !== id);
    this.entities = this.entities.filter((e) => e.layer !== id);
    if (this.activeLayer === id) this.activeLayer = this.layers[0].id;
    return true;
  }

  /* ---------------- entités ---------------- */

  get(id) {
    return this.entities.find((e) => e.id === id);
  }

  add(entity) {
    const e = { ...entity, id: entity.id || newId() };
    this.entities.push(e);
    this.dirty = true;
    return e;
  }

  addMany(list) {
    return list.map((e) => this.add(e));
  }

  remove(ids) {
    const set = new Set(ids);
    const before = this.entities.length;
    this.entities = this.entities.filter((e) => !set.has(e.id));
    this.dirty = true;
    return before - this.entities.length;
  }

  update(id, patch) {
    const e = this.get(id);
    if (!e) return null;
    Object.assign(e, patch);
    this.dirty = true;
    return e;
  }

  replace(id, entity) {
    const i = this.entities.findIndex((e) => e.id === id);
    if (i >= 0) this.entities[i] = { ...entity, id };
    this.dirty = true;
  }

  isLocked(e) {
    const l = this.getLayer(e.layer);
    return !l || l.locked || !l.visible;
  }

  /* ---------------- historique ---------------- */

  snapshot() {
    return JSON.stringify({
      name: this.name,
      units: this.units,
      gridSize: this.gridSize,
      layers: this.layers,
      activeLayer: this.activeLayer,
      entities: this.entities,
      blocks: this.blocks,
      dimStyle: this.dimStyle,
      theme: this.theme,
    });
  }

  restore(json) {
    const d = typeof json === "string" ? JSON.parse(json) : json;
    this.name = d.name;
    this.units = d.units;
    this.gridSize = d.gridSize;
    this.layers = d.layers;
    this.activeLayer = d.activeLayer;
    this.entities = d.entities;
    this.blocks = d.blocks || {};
    this.dimStyle = d.dimStyle || { textHeight: 3.2, arrowSize: 3.2, precision: 2, suffix: "" };
    this.theme = d.theme || "dark";
  }

  pushUndo(snap) {
    this.undoStack.push(snap || this.snapshot());
    if (this.undoStack.length > 120) this.undoStack.shift();
    this.redoStack.length = 0;
    this.dirty = true;
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this.snapshot());
    this.restore(this.undoStack.pop());
    this.dirty = true;
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this.snapshot());
    this.restore(this.redoStack.pop());
    this.dirty = true;
    return true;
  }

  /* ---------------- divers ---------------- */

  bbox() {
    let bb = null;
    for (const e of this.entities) {
      const l = this.getLayer(e.layer);
      if (!l || !l.visible) continue;
      bb = bboxUnion(bb, entityBBox(e));
    }
    return bb;
  }

  toJSON() {
    return {
      app: "VECTORA",
      version: 1,
      name: this.name,
      units: this.units,
      gridSize: this.gridSize,
      layers: this.layers,
      activeLayer: this.activeLayer,
      entities: this.entities,
      blocks: this.blocks,
      dimStyle: this.dimStyle,
      theme: this.theme,
      savedAt: new Date().toISOString(),
    };
  }

  loadJSON(data) {
    if (!data || !Array.isArray(data.entities)) throw new Error("Fichier VECTORA invalide");
    this.name = data.name || "Sans titre";
    this.units = data.units || "mm";
    this.gridSize = data.gridSize || UNITS[this.units].grid;
    this.layers = Array.isArray(data.layers) && data.layers.length
      ? data.layers
      : [{ id: "L0", name: "0 — Général", color: "#e7eefb", lineWidth: 1, visible: true, locked: false }];
    this.activeLayer = data.activeLayer || this.layers[0].id;
    this.entities = data.entities;
    this.blocks = data.blocks || {};
    this.dimStyle = data.dimStyle || { textHeight: 3.2, arrowSize: 3.2, precision: 2, suffix: "" };
    this.theme = data.theme || "dark";
    this.undoStack = [];
    this.redoStack = [];
    this.dirty = false;
  }
}
