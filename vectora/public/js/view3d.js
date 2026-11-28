/**
 * VECTORA — vue 3D (fil de fer, extrusion des formes fermées)
 * Base d'évolution vers la modélisation volumique.
 */

import { entityPolylines } from "./geometry.js";

export class View3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.yaw = -Math.PI / 4;
    this.pitch = (35.264 * Math.PI) / 180;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.segs = [];
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  setView(name) {
    switch (name) {
      case "top": this.yaw = 0; this.pitch = Math.PI / 2; break;
      case "front": this.yaw = 0; this.pitch = 0; break;
      case "side": this.yaw = Math.PI / 2; this.pitch = 0; break;
      default: this.yaw = -Math.PI / 4; this.pitch = (35.264 * Math.PI) / 180;
    }
    this.fit();
    this.draw();
  }

  build(doc, height = 0) {
    const segs = [];
    for (const e of doc.entities) {
      const layer = doc.getLayer(e.layer);
      if (!layer || !layer.visible) continue;
      const color = e.color || layer.color || "#e7eefb";
      const polys = entityPolylines(e);
      const closed = e.type === "circle" || e.type === "rect" || (e.type === "polyline" && e.closed);

      for (const poly of polys) {
        if (!poly || poly.length < 2) continue;
        for (let i = 0; i < poly.length - 1; i++) {
          segs.push({ a: [poly[i].x, poly[i].y, 0], b: [poly[i + 1].x, poly[i + 1].y, 0], color });
        }
        if (closed && height > 0) {
          for (let i = 0; i < poly.length - 1; i++) {
            segs.push({ a: [poly[i].x, poly[i].y, height], b: [poly[i + 1].x, poly[i + 1].y, height], color });
          }
          const step = e.type === "circle" ? Math.max(1, Math.ceil((poly.length - 1) / 12)) : 1;
          for (let i = 0; i < poly.length - 1; i += step) {
            segs.push({ a: [poly[i].x, poly[i].y, 0], b: [poly[i].x, poly[i].y, height], color });
          }
        }
      }
    }
    this.segs = segs;
    this.fit();
  }

  project(p, zoom = this.zoom, panX = this.panX, panY = this.panY) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const X = p[0] * cy - p[1] * sy;
    const Y = p[0] * sy + p[1] * cy;
    const Z = p[2];
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const sx = X;
    const syy = -(Z * cp + Y * sp);
    return { x: this.w / 2 + sx * zoom + panX, y: this.h / 2 + syy * zoom + panY };
  }

  fit() {
    if (!this.segs.length) {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of this.segs) {
      for (const p of [s.a, s.b]) {
        const q = this.project(p, 1, 0, 0);
        if (q.x < minX) minX = q.x;
        if (q.x > maxX) maxX = q.x;
        if (q.y < minY) minY = q.y;
        if (q.y > maxY) maxY = q.y;
      }
    }
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    this.zoom = Math.max(0.001, Math.min((this.w - 120) / bw, (this.h - 120) / bh));
    const cx = (minX + maxX) / 2 - this.w / 2;
    const cy = (minY + maxY) / 2 - this.h / 2;
    this.panX = -cx * this.zoom;
    this.panY = -cy * this.zoom;
  }

  draw() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);

    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, "#0a1220");
    g.addColorStop(1, "#060a12");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);

    // repère
    const O = this.project([0, 0, 0]);
    const axes = [
      { p: [1, 0, 0], c: "#f87171", l: "X" },
      { p: [0, 1, 0], c: "#34d399", l: "Y" },
      { p: [0, 0, 1], c: "#38bdf8", l: "Z" },
    ];
    const L = 60 / this.zoom;
    ctx.lineWidth = 1.4;
    for (const a of axes) {
      const q = this.project([a.p[0] * L, a.p[1] * L, a.p[2] * L]);
      ctx.strokeStyle = a.c;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(O.x, O.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = a.c;
      ctx.font = "10px ui-monospace, monospace";
      ctx.fillText(a.l, q.x + 4, q.y - 2);
    }

    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    for (const s of this.segs) {
      const a = this.project(s.a);
      const b = this.project(s.b);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (!this.segs.length) {
      ctx.fillStyle = "#64789a";
      ctx.font = "13px -apple-system, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Aucun objet à afficher — dessinez d'abord en 2D.", this.w / 2, this.h / 2);
      ctx.textAlign = "left";
    }
  }
}
