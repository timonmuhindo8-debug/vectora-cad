/**
 * VECTORA — moteur de rendu Canvas 2D
 * Repère monde : Y vers le haut. Repère écran : Y vers le bas.
 */

import { TAU, dimGeometry, gripsOf } from "./geometry.js";
import { hatchSegments, expandInsert } from "./cad.js";

const C = {
  bg: "#0b1220",
  grid: "#131f33",
  gridMajor: "#1c2a44",
  axis: "#2b3d5c",
  select: "#ffb020",
  preview: "#38bdf8",
  snap: "#34d399",
  snapGrid: "#64789a",
  text: "#e7eefb",
};

export const THEMES = {
  dark: { bg: "#0b1220", grid: "#131f33", gridMajor: "#1c2a44", axis: "#2b3d5c", text: "#e7eefb", select: "#ffb020", preview: "#38bdf8", snap: "#34d399", snapGrid: "#64789a" },
  light: { bg: "#f7f9fc", grid: "#e4eaf3", gridMajor: "#cfd9e8", axis: "#b3c1d6", text: "#16233a", select: "#b45309", preview: "#0369a1", snap: "#047857", snapGrid: "#94a3b8" },
};

export function applyTheme(name) {
  Object.assign(C, THEMES[name] || THEMES.dark);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.view = { scale: 1, ox: 0, oy: 0 };
    this.dpr = 1;
    this.w = 1;
    this.h = 1;
    this.themeName = "dark";
    this._dimStyle = {};
  }

  /** Adapte une couleur claire pour le thème clair. */
  adapt(hex) {
    if (this.themeName !== "light") return hex;
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 0.299 * r + 0.587 * g + 0.114 * b > 190 ? "#16233a" : hex;
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  toScreen(p) {
    return { x: p.x * this.view.scale + this.view.ox, y: -p.y * this.view.scale + this.view.oy };
  }

  toWorld(s) {
    return { x: (s.x - this.view.ox) / this.view.scale, y: (this.view.oy - s.y) / this.view.scale };
  }

  zoomAt(sp, factor) {
    const w = this.toWorld(sp);
    this.view.scale = Math.max(1e-5, Math.min(1e6, this.view.scale * factor));
    this.view.ox = sp.x - w.x * this.view.scale;
    this.view.oy = sp.y + w.y * this.view.scale;
  }

  fit(bb, pad = 70) {
    if (!bb) {
      this.view = { scale: 1, ox: this.w / 2, oy: this.h / 2 };
      return;
    }
    const w = Math.max(bb.maxX - bb.minX, 1e-6);
    const h = Math.max(bb.maxY - bb.minY, 1e-6);
    if (w < 1e-3 && h < 1e-3) {
      this.view.scale = 1;
      this.view.ox = this.w / 2 - bb.minX;
      this.view.oy = this.h / 2 + bb.minY;
      return;
    }
    const s = Math.min((this.w - pad * 2) / w, (this.h - pad * 2) / h);
    this.view.scale = Math.max(1e-4, Math.min(1e5, s));
    this.view.ox = this.w / 2 - ((bb.minX + bb.maxX) / 2) * this.view.scale;
    this.view.oy = this.h / 2 + ((bb.minY + bb.maxY) / 2) * this.view.scale;
  }

  /* ------------------------------------------------------------------ */

  draw(doc, state = {}) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, this.w, this.h);

    if (state.grid !== false) this.drawGrid(doc);
    this.drawAxes();

    const sel = state.selection || new Set();
    this._dimStyle = doc.dimStyle || {};

    for (const layer of doc.layers) {
      if (!layer.visible) continue;
      for (const e of doc.entities) {
        if (e.layer !== layer.id) continue;
        if (e.type === "block") {
          for (const child of expandInsert(e, doc.blocks)) {
            this.drawEntity(child, layer, false);
          }
          if (sel.has(e.id)) this.drawHandles(e);
          continue;
        }
        this.drawEntity(e, layer, sel.has(e.id));
      }
    }

    for (const p of state.preview || []) {
      this.drawEntity(p, { color: C.preview, lineWidth: 1.4 }, false, true);
    }

    if (state.box) this.drawBox(state.box);
    if (state.snap) this.drawSnap(state.snap);
  }

  drawGrid(doc) {
    const ctx = this.ctx;
    const s = this.view.scale;
    let step = doc.gridSize > 0 ? doc.gridSize : 10;
    let guard = 0;
    while (step * s < 9 && guard++ < 40) step *= 2;
    guard = 0;
    while (step * s > 170 && guard++ < 40) step /= 2;

    const tl = this.toWorld({ x: 0, y: 0 });
    const br = this.toWorld({ x: this.w, y: this.h });
    const x0 = Math.floor(tl.x / step) * step;
    const x1 = Math.ceil(br.x / step) * step;
    const y0 = Math.floor(br.y / step) * step;
    const y1 = Math.ceil(tl.y / step) * step;

    const maxLines = 600;
    const nx = Math.round((x1 - x0) / step);
    const ny = Math.round((y1 - y0) / step);
    if (nx > maxLines || ny > maxLines) return;

    ctx.lineWidth = 1;
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step;
      const sx = Math.round(x * s + this.view.ox) + 0.5;
      const major = Math.round(x / step) % 5 === 0;
      ctx.strokeStyle = major ? C.gridMajor : C.grid;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, this.h);
      ctx.stroke();
    }
    for (let i = 0; i <= ny; i++) {
      const y = y0 + i * step;
      const sy = Math.round(-y * s + this.view.oy) + 0.5;
      const major = Math.round(y / step) % 5 === 0;
      ctx.strokeStyle = major ? C.gridMajor : C.grid;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(this.w, sy);
      ctx.stroke();
    }
  }

  drawAxes() {
    const ctx = this.ctx;
    const o = this.toScreen({ x: 0, y: 0 });
    ctx.strokeStyle = C.axis;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(o.y) + 0.5);
    ctx.lineTo(this.w, Math.round(o.y) + 0.5);
    ctx.moveTo(Math.round(o.x) + 0.5, 0);
    ctx.lineTo(Math.round(o.x) + 0.5, this.h);
    ctx.stroke();
  }

  pathEntity(e) {
    const ctx = this.ctx;
    const s = this.view.scale;
    ctx.beginPath();
    switch (e.type) {
      case "line": {
        const a = this.toScreen({ x: e.x1, y: e.y1 });
        const b = this.toScreen({ x: e.x2, y: e.y2 });
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        break;
      }
      case "polyline": {
        if (!e.points || e.points.length < 2) return false;
        const p0 = this.toScreen(e.points[0]);
        ctx.moveTo(p0.x, p0.y);
        for (let i = 1; i < e.points.length; i++) {
          const p = this.toScreen(e.points[i]);
          ctx.lineTo(p.x, p.y);
        }
        if (e.closed) ctx.closePath();
        break;
      }
      case "rect": {
        const a = this.toScreen({ x: e.x, y: e.y + e.h });
        ctx.rect(a.x, a.y, e.w * s, e.h * s);
        break;
      }
      case "circle": {
        const c = this.toScreen({ x: e.cx, y: e.cy });
        ctx.arc(c.x, c.y, Math.max(0.4, e.r * s), 0, TAU);
        break;
      }
      case "arc": {
        const c = this.toScreen({ x: e.cx, y: e.cy });
        ctx.arc(c.x, c.y, Math.max(0.4, e.r * s), -e.a0, -e.a1, true);
        break;
      }
      default:
        return false;
    }
    return true;
  }

  drawEntity(e, layer, selected, isPreview) {
    const ctx = this.ctx;
    const color = isPreview ? C.preview : this.adapt(e.color || layer.color || C.text);
    const lw = Math.max(0.8, (e.lineWidth || layer.lineWidth || 1) * (isPreview ? 1 : 1));

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (isPreview) ctx.setLineDash([7, 5]);

    if (e.type === "hatch") {
      const segs = hatchSegments(e.points, e.angle || 0, e.spacing || 5);
      ctx.setLineDash([]);
      ctx.beginPath();
      for (const [a, b] of segs) {
        const sa = this.toScreen(a);
        const sb = this.toScreen(b);
        ctx.moveTo(sa.x, sa.y);
        ctx.lineTo(sb.x, sb.y);
      }
      ctx.stroke();
      ctx.restore();
      if (selected) this.drawHandles(e);
      return;
    }

    if (e.type === "text") {
      const p = this.toScreen({ x: e.x, y: e.y });
      const h = Math.max(7, (e.height || 12) * this.view.scale);
      ctx.setLineDash([]);
      ctx.translate(p.x, p.y);
      ctx.rotate(-(e.rotation || 0));
      ctx.font = `${h}px -apple-system, "Segoe UI", Roboto, sans-serif`;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(e.text || "", 0, 0);
      ctx.restore();
      if (selected) this.drawSelectionBox(e);
      return;
    }

    if (e.type === "dim") {
      this.drawDim(e, color, isPreview);
      ctx.restore();
      if (selected) this.drawSelectionBox(e);
      return;
    }

    if (this.pathEntity(e)) {
      ctx.stroke();
      if (selected) {
        ctx.setLineDash([]);
        ctx.strokeStyle = C.select;
        ctx.lineWidth = lw + 2;
        ctx.globalAlpha = 0.95;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();

    if (selected) this.drawHandles(e);
  }

  drawDim(e, color, isPreview) {
    const ctx = this.ctx;
    const g = dimGeometry(e, this._dimStyle);
    if (!g.lines.length && !(g.arcs || []).length) return;
    ctx.setLineDash(isPreview ? [7, 5] : []);

    ctx.beginPath();
    for (const [a, b] of g.lines) {
      const sa = this.toScreen(a), sb = this.toScreen(b);
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
    }
    ctx.stroke();

    for (const arc of g.arcs || []) {
      const c = this.toScreen(arc.c);
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(0.4, arc.r * this.view.scale), -arc.a0, -arc.a1, true);
      ctx.stroke();
    }

    for (const ar of g.arrows || []) {
      this.arrow(this.toScreen(ar.from), this.toScreen(ar.to));
    }

    // texte
    const tp = this.toScreen(g.textPos);
    const h = Math.max(9, 11 * Math.min(2.2, Math.max(0.7, this.view.scale)));
    ctx.setLineDash([]);
    ctx.save();
    ctx.translate(tp.x, tp.y);
    ctx.rotate(-g.angle);
    ctx.font = `${h}px -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const label = `${g.text} ${e.unit || ""}`.trim();
    const w = ctx.measureText(label).width;
    ctx.fillStyle = C.bg;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-w / 2 - 3, -h - 2, w + 6, h + 4);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.fillText(label, 0, -3);
    ctx.restore();
  }

  arrow(from, to) {
    const ctx = this.ctx;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    const L = 9, W = 3.2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(from.x + Math.cos(ang) * L - Math.sin(ang) * W, from.y + Math.sin(ang) * L + Math.cos(ang) * W);
    ctx.lineTo(from.x + Math.cos(ang) * L + Math.sin(ang) * W, from.y + Math.sin(ang) * L - Math.cos(ang) * W);
    ctx.closePath();
    ctx.fill();
  }

  drawHandles(e) {
    const ctx = this.ctx;
    ctx.fillStyle = C.select;
    ctx.strokeStyle = "#0b1220";
    ctx.lineWidth = 1;
    for (const { p, kind } of gripsOf(e)) {
      const s = this.toScreen(p);
      ctx.beginPath();
      if (kind === "move") {
        ctx.arc(s.x, s.y, 4, 0, TAU);
      } else {
        ctx.rect(s.x - 3.5, s.y - 3.5, 7, 7);
      }
      ctx.fill();
      ctx.stroke();
    }
  }

  drawSelectionBox(e) {
    this.drawHandles(e);
  }

  drawBox(box) {
    const ctx = this.ctx;
    const a = this.toScreen(box.a), b = this.toScreen(box.b);
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    ctx.save();
    ctx.fillStyle = "rgba(56,189,248,.10)";
    ctx.strokeStyle = C.preview;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    ctx.restore();
  }

  drawSnap(snap) {
    const ctx = this.ctx;
    const p = this.toScreen(snap.point);
    const isGrid = snap.type === "grid";
    ctx.save();
    ctx.strokeStyle = isGrid ? C.snapGrid : C.snap;
    ctx.fillStyle = isGrid ? C.snapGrid : C.snap;
    ctx.lineWidth = 1.6;

    if (snap.type === "center") {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, TAU);
      ctx.stroke();
    } else if (snap.type === "mid") {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 6);
      ctx.lineTo(p.x + 6, p.y);
      ctx.lineTo(p.x, p.y + 6);
      ctx.lineTo(p.x - 6, p.y);
      ctx.closePath();
      ctx.stroke();
    } else if (isGrid) {
      ctx.beginPath();
      ctx.moveTo(p.x - 4, p.y);
      ctx.lineTo(p.x + 4, p.y);
      ctx.moveTo(p.x, p.y - 4);
      ctx.lineTo(p.x, p.y + 4);
      ctx.stroke();
    } else {
      ctx.strokeRect(p.x - 5, p.y - 5, 10, 10);
    }

    if (snap.label) {
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.textBaseline = "bottom";
      ctx.fillStyle = isGrid ? C.snapGrid : C.snap;
      ctx.fillText(snap.label, p.x + 10, p.y - 8);
    }
    ctx.restore();
  }
}
