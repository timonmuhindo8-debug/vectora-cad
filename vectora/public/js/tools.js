/**
 * VECTORA — outils d'interaction (dessin, sélection, modification)
 */

import {
  TAU, dist, angleOf, angleOnArc, circumcircle, entityBBox, bboxIntersects,
  translateEntity, rotateEntity, scaleEntity, mirrorEntity, offsetEntity, signedOffsetDistance,
  gripsOf, applyGrip,
} from "./geometry.js";
import { trimEntity, extendEntity, filletLines, closedOutline } from "./cad.js";

const CORNERS = (bb) => [
  { x: bb.minX, y: bb.minY }, { x: bb.maxX, y: bb.minY },
  { x: bb.maxX, y: bb.maxY }, { x: bb.minX, y: bb.maxY },
];

function arcFrom3(a, b, c) {
  const cc = circumcircle(a, b, c);
  if (!cc) return null;
  const ctr = cc.c;
  let a0 = angleOf(ctr, a);
  let a1 = angleOf(ctr, c);
  const ab = angleOf(ctr, b);
  if (!angleOnArc(ab, a0, a1)) { const t = a0; a0 = a1; a1 = t; }
  return { type: "arc", cx: ctr.x, cy: ctr.y, r: cc.r, a0, a1 };
}

export class Tools {
  constructor(app) {
    this.app = app;
    this.name = "select";
    this.pts = [];
    this.hover = null;
    this.op = null;
    this.drag = null;
    this.box = null;
    this.grip = null;
    this.filletFirst = null;
    this.lastPt = null;
  }

  /* ---------------- état ---------------- */

  setTool(name) {
    this.cancel();
    this.name = name;
    this.app.syncToolbar();
    this.app.requestRender();
  }

  cancel() {
    if (this.drag && this.drag.before) {
      this.app.doc.restore(this.drag.before);
    }
    if (this.grip && this.grip.before) {
      this.app.doc.restore(this.grip.before);
    }
    this.pts = [];
    this.op = null;
    this.drag = null;
    this.box = null;
    this.grip = null;
    this.filletFirst = null;
    this.app.preview = [];
    this.app.snapMarker = null;
    this.app.syncToolbar();
    this.app.requestRender();
  }

  refPoint() {
    if (this.op && this.op.base) return this.op.base;
    if (this.pts.length) return this.pts[this.pts.length - 1];
    return this.lastPt;
  }

  snap(world) {
    const s = this.app.snapPoint(world, this.refPoint());
    return s.point;
  }

  hint() {
    if (this.op) {
      if (this.op.kind === "offset") return "Cliquez du côté où décaler l'objet";
      if (this.op.kind === "mirror") {
        return this.op.base ? "Second point de l'axe de symétrie" : "Premier point de l'axe de symétrie";
      }
      if (!this.op.base) return "Point de base";
      if (this.op.kind === "rotate") return "Angle de rotation — cliquez ou tapez un angle";
      if (this.op.kind === "scale") return "Facteur d'échelle — cliquez ou tapez une valeur";
      return "Point de destination";
    }
    switch (this.name) {
      case "select": return "Cliquez ou tracez un cadre de sélection";
      case "line": return this.pts.length ? "Point suivant (Échap pour terminer)" : "Point de départ";
      case "polyline": return this.pts.length ? "Point suivant (Entrée pour terminer)" : "Point de départ";
      case "rect": return this.pts.length ? "Coin opposé" : "Premier coin";
      case "circle": return this.pts.length ? "Rayon" : "Centre du cercle";
      case "arc": return this.pts.length === 0 ? "Point de départ" : this.pts.length === 1 ? "Point sur l'arc" : "Point final";
      case "text": return "Point d'insertion du texte";
      case "dim":
      case "dim-aligned": return this.pts.length === 0 ? "Première extrémité" : this.pts.length === 1 ? "Seconde extrémité" : "Position de la cote";
      case "dim-angular": return this.pts.length === 0 ? "Sommet de l'angle" : this.pts.length === 1 ? "Point de la première direction" : "Point de la seconde direction";
      case "dim-radius": return "Cliquez sur un cercle ou un arc";
      case "dim-diameter": return "Cliquez sur un cercle ou un arc";
      case "trim": return "Cliquez sur le tronçon à supprimer";
      case "extend": return "Cliquez près de l'extrémité à prolonger";
      case "fillet": return this.filletFirst ? "Sélectionnez la seconde ligne" : "Sélectionnez la première ligne";
      case "hatch": return "Cliquez sur un contour fermé";
      case "block-insert": return "Point d'insertion du bloc";
      case "measure": return this.pts.length ? "Second point" : "Premier point à mesurer";
      default: return "";
    }
  }

  /* ---------------- pointeur ---------------- */

  onDown(world, ev) {
    const p = this.snap(world);

    if (this.op) {
      if (this.op.kind === "offset") {
        this.commitOffset(p);
        this.app.requestRender();
        return;
      }
      if (!this.op.base) {
        this.op.base = p;
        const ref = Math.max(
          1e-6,
          ...this.op.originals.flatMap((o) => CORNERS(entityBBox(o)).map((c) => dist(p, c)))
        );
        this.op.ref = ref;
      } else {
        this.commitOp(p);
      }
      this.app.requestRender();
      return;
    }

    switch (this.name) {
      case "select":
        this.selectDown(world, ev);
        return;
      case "line":
        this.pts.push(p);
        if (this.pts.length === 2) {
          this.commit({ type: "line", x1: this.pts[0].x, y1: this.pts[0].y, x2: this.pts[1].x, y2: this.pts[1].y });
          this.lastPt = this.pts[1];
          this.pts = [this.pts[1]];
        }
        break;
      case "polyline":
        this.pts.push(p);
        break;
      case "rect":
        this.pts.push(p);
        if (this.pts.length === 2) {
          const [a, b] = this.pts;
          this.commit({ type: "rect", x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });
          this.pts = [];
          this.lastPt = b;
        }
        break;
      case "circle":
        this.pts.push(p);
        if (this.pts.length === 2) {
          const r = dist(this.pts[0], this.pts[1]);
          if (r > 1e-6) this.commit({ type: "circle", cx: this.pts[0].x, cy: this.pts[0].y, r });
          this.pts = [];
          this.lastPt = p;
        }
        break;
      case "arc":
        this.pts.push(p);
        if (this.pts.length === 3) {
          const a = arcFrom3(this.pts[0], this.pts[1], this.pts[2]);
          if (a) this.commit(a);
          this.pts = [];
          this.lastPt = p;
        }
        break;
      case "text":
        this.app.promptText("", (txt) => {
          if (txt) this.commit({ type: "text", x: p.x, y: p.y, text: txt, height: this.app.textHeight, rotation: 0 });
        });
        this.lastPt = p;
        break;
      case "dim":
      case "dim-aligned":
        this.pts.push(p);
        if (this.pts.length === 3) {
          const [a, b, o] = this.pts;
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          const off = (o.x - a.x) * -Math.sin(ang) + (o.y - a.y) * Math.cos(ang);
          this.commit({
            type: "dim",
            dimType: this.name === "dim-aligned" ? "aligned" : "linear",
            x1: a.x, y1: a.y, x2: b.x, y2: b.y, offset: off,
          });
          this.pts = [];
          this.lastPt = o;
        }
        break;
      case "dim-angular":
        this.pts.push(p);
        if (this.pts.length === 3) {
          const [v, a, b] = this.pts;
          const r = Math.max(dist(v, a), dist(v, b)) * 0.6 || 10;
          this.commit({
            type: "dim", dimType: "angular",
            cx: v.x, cy: v.y, x1: a.x, y1: a.y, x2: b.x, y2: b.y, radius: r,
          });
          this.pts = [];
          this.lastPt = b;
        }
        break;
      case "dim-radius":
      case "dim-diameter": {
        const tol = 9 / this.app.renderer.view.scale;
        const target = this.app.pickEntity(world, tol);
        if (!target || (target.type !== "circle" && target.type !== "arc")) {
          this.app.toast("Cliquez sur un cercle ou un arc");
          break;
        }
        const c = { x: target.cx, y: target.cy };
        this.commit({
          type: "dim",
          dimType: this.name === "dim-radius" ? "radius" : "diameter",
          cx: c.x, cy: c.y, r: target.r, angle: angleOf(c, p),
        });
        break;
      }
      case "trim": {
        const tol = 9 / this.app.renderer.view.scale;
        const target = this.app.pickEntity(world, tol);
        if (!target) { this.app.toast("Cliquez sur le tronçon à supprimer"); break; }
        const cutters = this.app.doc.entities.filter((e) => e.id !== target.id && !this.app.doc.isLocked(e));
        const rest = trimEntity(target, cutters, p);
        if (rest.length === 1 && rest[0] === target) { this.app.toast("Aucune intersection : rien à découper"); break; }
        this.app.doc.pushUndo();
        this.app.doc.remove([target.id]);
        for (const e of rest) { delete e.id; this.app.doc.add(e); }
        this.app.selection.clear();
        this.app.afterChange();
        break;
      }
      case "extend": {
        const tol = 9 / this.app.renderer.view.scale;
        const target = this.app.pickEntity(world, tol);
        if (!target || target.type !== "line") { this.app.toast("Cliquez sur une ligne à prolonger"); break; }
        const bounds = this.app.doc.entities.filter((e) => e.id !== target.id && !this.app.doc.isLocked(e));
        const res = extendEntity(target, bounds, p);
        if (!res) { this.app.toast("Aucune limite trouvée dans cette direction"); break; }
        this.app.doc.pushUndo();
        this.app.doc.replace(target.id, res);
        this.app.afterChange();
        break;
      }
      case "fillet": {
        const tol = 9 / this.app.renderer.view.scale;
        const hit = this.app.pickEntity(world, tol);
        if (!hit || hit.type !== "line") { this.app.toast("Sélectionnez une ligne"); break; }
        if (!this.filletFirst) {
          this.filletFirst = hit.id;
          this.app.toast("Première ligne choisie — sélectionnez la seconde");
          break;
        }
        if (hit.id === this.filletFirst) { this.app.toast("Sélectionnez une autre ligne"); break; }
        const l1 = this.app.doc.get(this.filletFirst);
        const res = filletLines(l1, hit, this.app.filletRadius);
        this.filletFirst = null;
        if (!res) { this.app.toast("Raccordement impossible (lignes parallèles ou rayon trop grand)"); break; }
        this.app.doc.pushUndo();
        this.app.doc.replace(l1.id, res.l1);
        this.app.doc.replace(hit.id, res.l2);
        this.app.doc.add({ ...res.arc, layer: this.app.doc.activeLayer, color: null, lineWidth: null });
        this.app.afterChange();
        break;
      }
      case "hatch": {
        const tol = 9 / this.app.renderer.view.scale;
        const target = this.app.pickEntity(world, tol);
        const outline = target ? closedOutline(target) : null;
        if (!outline) { this.app.toast("Cliquez sur un contour fermé (rectangle, polyligne fermée, cercle)"); break; }
        this.commit({ type: "hatch", points: outline, angle: this.app.hatchAngle, spacing: this.app.hatchSpacing });
        break;
      }
      case "block-insert": {
        if (!this.app.pendingBlock) { this.app.toast("Choisissez d'abord un bloc dans le menu"); break; }
        this.commit({ type: "block", name: this.app.pendingBlock, x: p.x, y: p.y, rotation: 0, scale: 1 });
        break;
      }
      case "measure":
        this.pts.push(p);
        if (this.pts.length === 2) {
          const d = dist(this.pts[0], this.pts[1]);
          const a = (Math.atan2(this.pts[1].y - this.pts[0].y, this.pts[1].x - this.pts[0].x) * 180) / Math.PI;
          this.app.toast(`Distance : ${d.toFixed(2)} ${this.app.doc.units} — angle : ${a.toFixed(1)}°`);
          this.pts = [];
        }
        break;
    }
    this.app.requestRender();
  }

  onMove(world) {
    const p = this.snap(world);
    this.hover = p;

    if (this.grip) {
      const e = this.app.doc.get(this.grip.id);
      if (e) {
        this.app.doc.replace(this.grip.id, applyGrip(e, this.grip.grip, p));
        this.grip.moved = true;
      }
      this.app.preview = [];
      this.app.requestRender();
      return;
    }

    if (this.drag) {
      const dx = p.x - this.drag.start.x;
      const dy = p.y - this.drag.start.y;
      if (Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9) this.drag.moved = true;
      for (const o of this.drag.originals) this.app.doc.replace(o.id, translateEntity(o, dx, dy));
    } else if (this.box) {
      this.box.b = p;
    }

    this.app.preview = this.buildPreview();
    this.app.requestRender();
  }

  onUp() {
    if (this.grip) {
      if (this.grip.moved) {
        this.app.doc.undoStack.push(this.grip.before);
        this.app.doc.redoStack.length = 0;
        this.app.doc.dirty = true;
        this.app.updateProps();
      }
      this.grip = null;
      this.app.requestRender();
      return;
    }
    if (this.drag) {
      if (this.drag.moved) {
        this.app.doc.undoStack.push(this.drag.before);
        this.app.doc.redoStack.length = 0;
        this.app.doc.dirty = true;
        this.app.updateProps();
      }
      this.drag = null;
    } else if (this.box) {
      const a = this.box.a, b = this.box.b;
      const bb = {
        minX: Math.min(a.x, b.x), minY: Math.min(a.y, b.y),
        maxX: Math.max(a.x, b.x), maxY: Math.max(a.y, b.y),
      };
      const big = (bb.maxX - bb.minX) * this.app.renderer.view.scale > 4 ||
                  (bb.maxY - bb.minY) * this.app.renderer.view.scale > 4;
      if (big) {
        if (!this.box.additive) this.app.selection.clear();
        for (const e of this.app.doc.entities) {
          if (this.app.doc.isLocked(e)) continue;
          if (bboxIntersects(bb, entityBBox(e))) this.app.selection.add(e.id);
        }
      }
      this.box = null;
      this.app.updateProps();
    }
    this.app.requestRender();
  }

  onDblClick() {
    if (this.name === "polyline" && this.pts.length >= 2) this.finishPolyline();
  }

  onKey(ev) {
    if (ev.key === "Enter") {
      if (this.name === "polyline") { this.finishPolyline(); return true; }
      if (this.op) { this.cancel(); return true; }
    }
    return false;
  }

  finishPolyline() {
    if (this.pts.length >= 2) {
      this.commit({ type: "polyline", points: this.pts.map((p) => ({ x: p.x, y: p.y })), closed: false });
      this.lastPt = this.pts[this.pts.length - 1];
    }
    this.pts = [];
    this.app.requestRender();
  }

  /* ---------------- sélection ---------------- */

  /** Recherche une poignée d'édition sous le curseur. */
  findGrip(world, tol) {
    for (const id of this.app.selection) {
      const e = this.app.doc.get(id);
      if (!e || this.app.doc.isLocked(e)) continue;
      for (const g of gripsOf(e)) {
        if (dist(world, g.p) <= tol) return { id, grip: g };
      }
    }
    return null;
  }

  selectDown(world, ev) {
    const tol = 9 / this.app.renderer.view.scale;

    // les poignées des objets sélectionnés ont la priorité
    if (this.app.selection.size && !ev.shiftKey) {
      const g = this.findGrip(world, tol);
      if (g) {
        this.grip = { id: g.id, grip: g.grip, before: this.app.doc.snapshot(), moved: false };
        this.app.requestRender();
        return;
      }
    }

    const hit = this.app.pickEntity(world, tol);

    if (hit) {
      if (ev.shiftKey) {
        if (this.app.selection.has(hit.id)) this.app.selection.delete(hit.id);
        else this.app.selection.add(hit.id);
      } else if (!this.app.selection.has(hit.id)) {
        this.app.selection.clear();
        this.app.selection.add(hit.id);
      }
      const ids = [...this.app.selection];
      this.drag = {
        before: this.app.doc.snapshot(),
        start: world,
        moved: false,
        originals: ids.map((id) => this.app.doc.get(id)).filter(Boolean).map((e) => JSON.parse(JSON.stringify(e))),
      };
    } else {
      if (!ev.shiftKey) this.app.selection.clear();
      this.box = { a: world, b: world, additive: ev.shiftKey };
    }
    this.app.updateProps();
    this.app.requestRender();
  }

  /* ---------------- opérations ---------------- */

  startOp(kind) {
    const ids = [...this.app.selection];
    if (!ids.length) {
      this.app.toast("Sélectionnez d'abord un ou plusieurs objets");
      return false;
    }
    this.cancel();
    this.op = {
      kind,
      base: null,
      ref: 1,
      originals: ids.map((id) => this.app.doc.get(id)).filter(Boolean).map((e) => JSON.parse(JSON.stringify(e))),
    };
    this.app.syncToolbar();
    this.app.requestRender();
    return true;
  }

  transformFor(op, p) {
    switch (op.kind) {
      case "move":
      case "copy": {
        const dx = p.x - op.base.x;
        const dy = p.y - op.base.y;
        return (o) => translateEntity(o, dx, dy);
      }
      case "rotate": {
        const a = Math.atan2(p.y - op.base.y, p.x - op.base.x);
        return (o) => rotateEntity(o, op.base, a);
      }
      case "scale": {
        const k = Math.max(0.001, dist(op.base, p) / op.ref);
        return (o) => scaleEntity(o, op.base, k);
      }
      case "mirror":
        return (o) => mirrorEntity(o, op.base, p);
      default:
        return (o) => o;
    }
  }

  commitOffset(p) {
    const op = this.op;
    if (!op) return;
    this.app.doc.pushUndo();
    let n = 0;
    for (const o of op.originals) {
      const d = signedOffsetDistance(o, p);
      if (!isFinite(d) || Math.abs(d) < 1e-6) continue;
      const e = offsetEntity(o, d);
      delete e.id;
      this.app.doc.add(e);
      n++;
    }
    this.op = null;
    this.app.afterChange();
    if (!n) this.app.toast("Décalage nul — cliquez de l'autre côté de l'objet");
  }

  commitOp(p) {
    const op = this.op;
    const t = this.transformFor(op, p);
    this.app.doc.pushUndo();
    if (op.kind === "copy" || op.kind === "mirror") {
      for (const o of op.originals) {
        const n = t(o);
        delete n.id;
        this.app.doc.add(n);
      }
    } else {
      for (const o of op.originals) this.app.doc.replace(o.id, t(o));
    }
    this.op = null;
    this.app.afterChange();
  }

  /** Application directe avec une valeur saisie au clavier. */
  applyOpValue(value) {
    const op = this.op;
    if (!op || !op.base) return false;
    let p;
    if (op.kind === "rotate") {
      const a = (value * Math.PI) / 180;
      p = { x: op.base.x + Math.cos(a) * op.ref, y: op.base.y + Math.sin(a) * op.ref };
    } else if (op.kind === "scale") {
      p = { x: op.base.x + op.ref * value, y: op.base.y };
    } else {
      const h = this.hover || op.base;
      const d = dist(op.base, h) || 1;
      const ux = (h.x - op.base.x) / d, uy = (h.y - op.base.y) / d;
      p = { x: op.base.x + ux * value, y: op.base.y + uy * value };
    }
    this.commitOp(p);
    return true;
  }

  /* ---------------- aperçu ---------------- */

  buildPreview() {
    const p = this.hover;
    const out = [];
    if (!p) return out;

    if (this.op) {
      if (this.op.kind === "offset") {
        const res = [];
        for (const o of this.op.originals) {
          const d = signedOffsetDistance(o, p);
          if (isFinite(d) && Math.abs(d) > 1e-6) res.push(offsetEntity(o, d));
        }
        return res;
      }
      if (!this.op.base) return out;
      const t = this.transformFor(this.op, p);
      return this.op.originals.map((o) => t(o));
    }

    switch (this.name) {
      case "line":
        if (this.pts.length === 1) out.push({ type: "line", x1: this.pts[0].x, y1: this.pts[0].y, x2: p.x, y2: p.y });
        break;
      case "polyline":
        if (this.pts.length) out.push({ type: "polyline", points: [...this.pts, p], closed: false });
        break;
      case "rect":
        if (this.pts.length === 1) {
          const a = this.pts[0];
          out.push({ type: "rect", x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) });
        }
        break;
      case "circle":
        if (this.pts.length === 1) {
          const r = dist(this.pts[0], p);
          if (r > 1e-6) out.push({ type: "circle", cx: this.pts[0].x, cy: this.pts[0].y, r });
        }
        break;
      case "arc":
        if (this.pts.length === 1) out.push({ type: "line", x1: this.pts[0].x, y1: this.pts[0].y, x2: p.x, y2: p.y });
        else if (this.pts.length === 2) {
          const a = arcFrom3(this.pts[0], this.pts[1], p);
          if (a) out.push(a);
        }
        break;
      case "dim":
      case "dim-aligned":
        if (this.pts.length === 1) out.push({ type: "line", x1: this.pts[0].x, y1: this.pts[0].y, x2: p.x, y2: p.y });
        else if (this.pts.length === 2) {
          const [a, b] = this.pts;
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          const off = (p.x - a.x) * -Math.sin(ang) + (p.y - a.y) * Math.cos(ang);
          out.push({
            type: "dim",
            dimType: this.name === "dim-aligned" ? "aligned" : "linear",
            x1: a.x, y1: a.y, x2: b.x, y2: b.y, offset: off,
          });
        }
        break;
      case "dim-angular":
        if (this.pts.length === 1) out.push({ type: "line", x1: this.pts[0].x, y1: this.pts[0].y, x2: p.x, y2: p.y });
        else if (this.pts.length === 2) {
          const [v, a] = this.pts;
          const r = Math.max(dist(v, a), dist(v, p)) * 0.6 || 10;
          out.push({ type: "dim", dimType: "angular", cx: v.x, cy: v.y, x1: a.x, y1: a.y, x2: p.x, y2: p.y, radius: r });
        }
        break;
      case "measure":
        if (this.pts.length === 1) out.push({ type: "line", x1: this.pts[0].x, y1: this.pts[0].y, x2: p.x, y2: p.y });
        break;
    }
    return out;
  }

  /* ---------------- création ---------------- */

  commit(entity) {
    const doc = this.app.doc;
    doc.pushUndo();
    doc.add({
      ...entity,
      layer: doc.activeLayer,
      color: null,
      lineWidth: null,
    });
    this.app.afterChange();
  }
}
