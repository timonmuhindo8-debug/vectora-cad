/**
 * VECTORA — noyau géométrique
 * Toutes les coordonnées sont exprimées dans le repère du dessin (Y vers le haut).
 */

export const TAU = Math.PI * 2;
export const EPS = 1e-9;

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function normAngle(a) {
  const t = a % TAU;
  return t < 0 ? t + TAU : t;
}

export const polar = (c, r, a) => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
export const angleOf = (c, p) => Math.atan2(p.y - c.y, p.x - c.x);

export function rotatePoint(p, c, ang) {
  const s = Math.sin(ang), co = Math.cos(ang);
  const dx = p.x - c.x, dy = p.y - c.y;
  return { x: c.x + dx * co - dy * s, y: c.y + dx * s + dy * co };
}

export function scalePoint(p, c, k) {
  return { x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k };
}

export function distToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = clamp(t, 0, 1);
  const q = { x: a.x + t * dx, y: a.y + t * dy };
  return { d: dist(p, q), t, point: q };
}

export function arcSweep(a0, a1) {
  return normAngle(a1 - a0);
}

export function angleOnArc(a, a0, a1) {
  // cercle complet : normAngle(TAU) vaut 0, il faut traiter ce cas à part
  if (Math.abs(a1 - a0) >= TAU - 1e-9) return true;
  const sw = arcSweep(a0, a1);
  const rel = normAngle(a - a0);
  return rel <= sw + 1e-9;
}

export function circumcircle(p1, p2, p3) {
  const ax = p1.x, ay = p1.y, bx = p2.x, by = p2.y, cx = p3.x, cy = p3.y;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = ax * ax + ay * ay;
  const b2 = bx * bx + by * by;
  const c2 = cx * cx + cy * cy;
  const ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
  const uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
  const c = { x: ux, y: uy };
  return { c, r: dist(c, p1) };
}

export function sampleArc(cx, cy, r, a0, a1, segs = 64) {
  const sweep = a1 - a0;
  const n = Math.max(6, Math.ceil(Math.abs(sweep) / (TAU / segs)));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (sweep * i) / n;
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Géométrie des entités                                               */
/* ------------------------------------------------------------------ */

/**
 * Géométrie d'une cotation.
 * Types : linear | aligned | angular | radius | diameter
 * Retourne { lines, arcs, arrows, text, textPos, angle, len, q1, q2 }.
 */
export function dimGeometry(e, style = {}) {
  const th = style.textHeight ?? 3.2;
  const prec = style.precision ?? 2;
  const suffix = style.suffix ?? "";
  const fmt = (v) => `${formatNumber(v, prec)}${suffix ? " " + suffix : ""}`;
  const kind = e.dimType || "aligned";

  /* ---- angulaire ---- */
  if (kind === "angular") {
    const c = { x: e.cx, y: e.cy };
    const p1 = { x: e.x1, y: e.y1 };
    const p2 = { x: e.x2, y: e.y2 };
    let a0 = angleOf(c, p1);
    let a1 = angleOf(c, p2);
    let sweep = normAngle(a1 - a0);
    if (sweep > Math.PI) { const t = a0; a0 = a1; a1 = t; sweep = TAU - sweep; }
    const r = e.radius || 20;
    const s1 = polar(c, r, a0);
    const s2 = polar(c, r, a1);
    const ext1 = polar(c, r + th * 1.5, a0);
    const ext2 = polar(c, r + th * 1.5, a1);
    let ta = a0 + sweep / 2 + Math.PI / 2;
    if (ta > Math.PI / 2) ta -= Math.PI;
    if (ta < -Math.PI / 2) ta += Math.PI;
    return {
      lines: [[p1, ext1], [p2, ext2]],
      arcs: [{ c, r, a0, a1 }],
      arrows: [
        { from: s1, to: polar(c, r, a0 + 0.3) },
        { from: s2, to: polar(c, r, a1 - 0.3) },
      ],
      text: e.text || `${formatNumber((sweep * 180) / Math.PI, 1)}°`,
      textPos: polar(c, r + th * 2.4, a0 + sweep / 2),
      angle: ta,
      len: r * sweep,
      q1: s1,
      q2: s2,
    };
  }

  /* ---- rayon / diamètre ---- */
  if (kind === "radius" || kind === "diameter") {
    const c = { x: e.cx, y: e.cy };
    const r = e.r || 0;
    const a = e.angle ?? 0;
    const p = polar(c, r, a);
    const out = polar(c, r + th * 3, a);

    if (kind === "radius") {
      return {
        lines: [[c, p], [p, out]],
        arcs: [],
        arrows: [{ from: p, to: out }],
        text: e.text || `R${formatNumber(r, prec)}`,
        textPos: polar(c, r + th * 3.8, a),
        angle: 0,
        len: r,
        q1: c,
        q2: p,
      };
    }

    const p2 = polar(c, r, a + Math.PI);
    return {
      lines: [[p2, p]],
      arcs: [],
      arrows: [{ from: p, to: c }, { from: p2, to: c }],
      text: e.text || `Ø${formatNumber(r * 2, prec)}`,
      textPos: polar(c, r * 0.5, a + Math.PI / 2),
      angle: 0,
      len: r * 2,
      q1: p,
      q2: p2,
    };
  }

  const p1 = { x: e.x1, y: e.y1 };
  const p2 = { x: e.x2, y: e.y2 };
  const len = dist(p1, p2);
  if (len < EPS) return { lines: [], arcs: [], arrows: [], text: "0", textPos: p1, angle: 0, q1: p1, q2: p2, len: 0 };

  /* ---- linéaire (horizontale ou verticale) ---- */
  if (kind === "linear") {
    const horizontal = Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y);
    const off = e.offset || 0;
    let q1, q2, ta, val;
    if (horizontal) {
      const y = p1.y + off;
      q1 = { x: p1.x, y };
      q2 = { x: p2.x, y };
      ta = 0;
      val = Math.abs(p2.x - p1.x);
    } else {
      const x = p1.x + off;
      q1 = { x, y: p1.y };
      q2 = { x, y: p2.y };
      ta = Math.PI / 2;
      val = Math.abs(p2.y - p1.y);
    }
    return {
      lines: [[p1, q1], [p2, q2], [q1, q2]],
      arcs: [],
      arrows: [{ from: q1, to: q2 }, { from: q2, to: q1 }],
      text: e.text || fmt(val),
      textPos: mid(q1, q2),
      angle: ta,
      len: val,
      q1,
      q2,
    };
  }

  /* ---- alignée ---- */
  const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const nx = -Math.sin(ang), ny = Math.cos(ang);
  const off = e.offset || 0;
  const q1 = { x: p1.x + nx * off, y: p1.y + ny * off };
  const q2 = { x: p2.x + nx * off, y: p2.y + ny * off };
  let ta = ang;
  if (ta > Math.PI / 2 + EPS) ta -= Math.PI;
  else if (ta < -Math.PI / 2 - EPS) ta += Math.PI;
  return {
    lines: [[p1, q1], [p2, q2], [q1, q2]],
    arcs: [],
    arrows: [{ from: q1, to: q2 }, { from: q2, to: q1 }],
    text: e.text || fmt(len),
    textPos: mid(q1, q2),
    angle: ta,
    len,
    q1,
    q2,
  };
}

export function formatNumber(v, dec = 2) {
  if (!isFinite(v)) return "0";
  const r = Math.round(v * Math.pow(10, dec)) / Math.pow(10, dec);
  return String(r);
}

/** Polylignes (monde) approximant une entité — sert au rendu, au SVG, au DXF et à la 3D. */
export function entityPolylines(e) {
  switch (e.type) {
    case "line":
      return [[{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }]];
    case "polyline": {
      const pts = e.points.map((p) => ({ x: p.x, y: p.y }));
      if (e.closed && pts.length > 2) pts.push({ x: pts[0].x, y: pts[0].y });
      return [pts];
    }
    case "rect":
      return [[
        { x: e.x, y: e.y },
        { x: e.x + e.w, y: e.y },
        { x: e.x + e.w, y: e.y + e.h },
        { x: e.x, y: e.y + e.h },
        { x: e.x, y: e.y },
      ]];
    case "circle":
      return [sampleArc(e.cx, e.cy, e.r, 0, TAU, 72)];
    case "arc":
      return [sampleArc(e.cx, e.cy, e.r, e.a0, e.a1, 64)];
    case "dim":
      return dimGeometry(e).lines;
    case "hatch": {
      const pts = (e.points || []).map((p) => ({ x: p.x, y: p.y }));
      if (pts.length > 2) pts.push({ x: pts[0].x, y: pts[0].y });
      return [pts];
    }
    case "text":
      return [];
    default:
      return [];
  }
}

export function entityBBox(e) {
  if (e.type === "hatch") return bboxOfPoints(e.points || []);
  if (e.type === "block") return { minX: e.x, minY: e.y, maxX: e.x, maxY: e.y };
  if (e.type === "text") {
    const w = (e.text || "").length * (e.height || 10) * 0.58;
    return { minX: e.x, minY: e.y, maxX: e.x + w, maxY: e.y + (e.height || 10) };
  }
  if (e.type === "dim") {
    const g = dimGeometry(e);
    const pts = g.lines.flat();
    for (const a of g.arcs || []) pts.push(...sampleArc(a.c.x, a.c.y, a.r, a.a0, a.a1, 24));
    return bboxOfPoints(pts);
  }
  const polys = entityPolylines(e);
  const pts = polys.flat();
  if (!pts.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return bboxOfPoints(pts);
}

export function bboxOfPoints(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  if (!isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

export function bboxUnion(a, b) {
  if (!a) return b;
  if (!b) return a;
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

export function bboxIntersects(a, b) {
  return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}

export function bboxContains(outer, inner) {
  return inner.minX >= outer.minX && inner.maxX <= outer.maxX &&
         inner.minY >= outer.minY && inner.maxY <= outer.maxY;
}

/** Points d'accrochage remarquables d'une entité. */
export function snapPoints(e) {
  const out = [];
  switch (e.type) {
    case "line": {
      const a = { x: e.x1, y: e.y1 }, b = { x: e.x2, y: e.y2 };
      out.push({ p: a, t: "end" }, { p: b, t: "end" }, { p: mid(a, b), t: "mid" });
      break;
    }
    case "polyline": {
      const pts = e.points;
      for (let i = 0; i < pts.length; i++) {
        out.push({ p: { x: pts[i].x, y: pts[i].y }, t: "end" });
        if (i > 0) out.push({ p: mid(pts[i - 1], pts[i]), t: "mid" });
      }
      if (e.closed && pts.length > 2) out.push({ p: mid(pts[pts.length - 1], pts[0]), t: "mid" });
      break;
    }
    case "rect": {
      const c = [
        { x: e.x, y: e.y },
        { x: e.x + e.w, y: e.y },
        { x: e.x + e.w, y: e.y + e.h },
        { x: e.x, y: e.y + e.h },
      ];
      for (let i = 0; i < 4; i++) {
        out.push({ p: c[i], t: "end" });
        out.push({ p: mid(c[i], c[(i + 1) % 4]), t: "mid" });
      }
      out.push({ p: { x: e.x + e.w / 2, y: e.y + e.h / 2 }, t: "center" });
      break;
    }
    case "circle": {
      const c = { x: e.cx, y: e.cy };
      out.push({ p: c, t: "center" });
      for (let i = 0; i < 4; i++) out.push({ p: polar(c, e.r, (i * Math.PI) / 2), t: "quad" });
      break;
    }
    case "arc": {
      const c = { x: e.cx, y: e.cy };
      out.push({ p: c, t: "center" });
      out.push({ p: polar(c, e.r, e.a0), t: "end" });
      out.push({ p: polar(c, e.r, e.a1), t: "end" });
      out.push({ p: polar(c, e.r, e.a0 + arcSweep(e.a0, e.a1) / 2), t: "mid" });
      break;
    }
    case "text":
      out.push({ p: { x: e.x, y: e.y }, t: "end" });
      break;
    case "dim": {
      out.push({ p: { x: e.x1, y: e.y1 }, t: "end" }, { p: { x: e.x2, y: e.y2 }, t: "end" });
      break;
    }
  }
  return out;
}

/** Point de l'entité le plus proche de p. */
export function nearestOnEntity(e, p) {
  switch (e.type) {
    case "line":
      return distToSegment(p, { x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }).point;
    case "polyline": {
      let best = null, bd = Infinity;
      const pts = e.points;
      const n = e.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const r = distToSegment(p, a, b);
        if (r.d < bd) { bd = r.d; best = r.point; }
      }
      return best || { x: pts[0]?.x || 0, y: pts[0]?.y || 0 };
    }
    case "rect": {
      const c = [
        { x: e.x, y: e.y },
        { x: e.x + e.w, y: e.y },
        { x: e.x + e.w, y: e.y + e.h },
        { x: e.x, y: e.y + e.h },
      ];
      let best = null, bd = Infinity;
      for (let i = 0; i < 4; i++) {
        const r = distToSegment(p, c[i], c[(i + 1) % 4]);
        if (r.d < bd) { bd = r.d; best = r.point; }
      }
      return best;
    }
    case "circle": {
      const c = { x: e.cx, y: e.cy };
      const d = dist(c, p);
      if (d < EPS) return { x: e.cx + e.r, y: e.cy };
      return { x: c.x + ((p.x - c.x) / d) * e.r, y: c.y + ((p.y - c.y) / d) * e.r };
    }
    case "arc": {
      const c = { x: e.cx, y: e.cy };
      const a = angleOf(c, p);
      if (angleOnArc(a, e.a0, e.a1)) return polar(c, e.r, a);
      const p0 = polar(c, e.r, e.a0), p1 = polar(c, e.r, e.a1);
      return dist(p, p0) < dist(p, p1) ? p0 : p1;
    }
    case "text":
      return { x: e.x, y: e.y };
    case "dim": {
      let best = null, bd = Infinity;
      for (const [a, b] of dimGeometry(e).lines) {
        const r = distToSegment(p, a, b);
        if (r.d < bd) { bd = r.d; best = r.point; }
      }
      return best;
    }
  }
  return p;
}

export function hitTest(e, p, tol) {
  if (e.type === "text") {
    const bb = entityBBox(e);
    return p.x >= bb.minX - tol && p.x <= bb.maxX + tol && p.y >= bb.minY - tol && p.y <= bb.maxY + tol;
  }
  const q = nearestOnEntity(e, p);
  return dist(p, q) <= tol;
}

/* ------------------------------------------------------------------ */
/* Transformations                                                     */
/* ------------------------------------------------------------------ */

export function translateEntity(e, dx, dy) {
  const c = JSON.parse(JSON.stringify(e));
  switch (c.type) {
    case "line": c.x1 += dx; c.y1 += dy; c.x2 += dx; c.y2 += dy; break;
    case "polyline": c.points = c.points.map((p) => ({ x: p.x + dx, y: p.y + dy })); break;
    case "rect": c.x += dx; c.y += dy; break;
    case "circle": c.cx += dx; c.cy += dy; break;
    case "arc": c.cx += dx; c.cy += dy; break;
    case "text": c.x += dx; c.y += dy; break;
    case "dim": c.x1 += dx; c.y1 += dy; c.x2 += dx; c.y2 += dy; break;
  }
  return c;
}

export function rotateEntity(e, c, ang) {
  const o = JSON.parse(JSON.stringify(e));
  const R = (p) => rotatePoint(p, c, ang);
  switch (o.type) {
    case "line": {
      const a = R({ x: o.x1, y: o.y1 }), b = R({ x: o.x2, y: o.y2 });
      o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y; break;
    }
    case "polyline": o.points = o.points.map(R); break;
    case "rect": {
      // un rectangle tourné devient une polyligne fermée
      const pts = [
        { x: o.x, y: o.y },
        { x: o.x + o.w, y: o.y },
        { x: o.x + o.w, y: o.y + o.h },
        { x: o.x, y: o.y + o.h },
      ].map(R);
      return { id: o.id, type: "polyline", layer: o.layer, color: o.color, lineWidth: o.lineWidth, points: pts, closed: true };
    }
    case "circle": {
      const p = R({ x: o.cx, y: o.cy });
      o.cx = p.x; o.cy = p.y; break;
    }
    case "arc": {
      const p = R({ x: o.cx, y: o.cy });
      o.cx = p.x; o.cy = p.y;
      o.a0 = normAngle(o.a0 + ang);
      o.a1 = normAngle(o.a1 + ang);
      break;
    }
    case "text": {
      const p = R({ x: o.x, y: o.y });
      o.x = p.x; o.y = p.y;
      o.rotation = (o.rotation || 0) + ang;
      break;
    }
    case "dim": {
      const a = R({ x: o.x1, y: o.y1 }), b = R({ x: o.x2, y: o.y2 });
      o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y;
      break;
    }
  }
  return o;
}

export function scaleEntity(e, c, k) {
  const o = JSON.parse(JSON.stringify(e));
  const S = (p) => scalePoint(p, c, k);
  switch (o.type) {
    case "line": {
      const a = S({ x: o.x1, y: o.y1 }), b = S({ x: o.x2, y: o.y2 });
      o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y; break;
    }
    case "polyline": o.points = o.points.map(S); break;
    case "rect": {
      const p = S({ x: o.x, y: o.y });
      o.x = p.x; o.y = p.y; o.w *= k; o.h *= k; break;
    }
    case "circle": {
      const p = S({ x: o.cx, y: o.cy });
      o.cx = p.x; o.cy = p.y; o.r *= Math.abs(k); break;
    }
    case "arc": {
      const p = S({ x: o.cx, y: o.cy });
      o.cx = p.x; o.cy = p.y; o.r *= Math.abs(k); break;
    }
    case "text": {
      const p = S({ x: o.x, y: o.y });
      o.x = p.x; o.y = p.y; o.height *= Math.abs(k); break;
    }
    case "dim": {
      const a = S({ x: o.x1, y: o.y1 }), b = S({ x: o.x2, y: o.y2 });
      o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y;
      o.offset *= k; break;
    }
  }
  return o;
}

export function entityLength(e) {
  switch (e.type) {
    case "line": return dist({ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 });
    case "polyline": {
      let s = 0;
      for (let i = 1; i < e.points.length; i++) s += dist(e.points[i - 1], e.points[i]);
      if (e.closed && e.points.length > 2) s += dist(e.points[e.points.length - 1], e.points[0]);
      return s;
    }
    case "rect": return 2 * (Math.abs(e.w) + Math.abs(e.h));
    case "circle": return TAU * e.r;
    case "arc": return e.r * arcSweep(e.a0, e.a1);
    case "dim": return dist({ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 });
    default: return 0;
  }
}

/* ------------------------------------------------------------------ */
/* Intersections                                                       */
/* ------------------------------------------------------------------ */

export function lineLineIntersection(a1, a2, b1, b2) {
  const d1x = a2.x - a1.x, d1y = a2.y - a1.y;
  const d2x = b2.x - b1.x, d2y = b2.y - b1.y;
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-12) return null;
  const ex = b1.x - a1.x, ey = b1.y - a1.y;
  const t = (ex * d2y - ey * d2x) / den;
  const u = (ex * d1y - ey * d1x) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { x: a1.x + t * d1x, y: a1.y + t * d1y };
}

export function lineCircleIntersections(a, b, c, r) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const fx = a.x - c.x, fy = a.y - c.y;
  const A = dx * dx + dy * dy;
  if (A < 1e-12) return [];
  const B = 2 * (fx * dx + fy * dy);
  const C = fx * fx + fy * fy - r * r;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return [];
  const sq = Math.sqrt(disc);
  const out = [];
  for (const t of [(-B - sq) / (2 * A), (-B + sq) / (2 * A)]) {
    if (t >= -1e-9 && t <= 1 + 1e-9) out.push({ x: a.x + t * dx, y: a.y + t * dy });
  }
  // tangente : les deux racines coïncident, on ne renvoie qu'un point
  if (out.length === 2 && dist(out[0], out[1]) < 1e-9) return [out[0]];
  return out;
}

export function circleCircleIntersections(c1, r1, c2, r2) {
  const d = dist(c1, c2);
  if (d < 1e-12 || d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h2 = r1 * r1 - a * a;
  if (h2 < 0) return [];
  const h = Math.sqrt(h2);
  const mx = c1.x + (a * (c2.x - c1.x)) / d;
  const my = c1.y + (a * (c2.y - c1.y)) / d;
  const rx = (-(c2.y - c1.y) * h) / d;
  const ry = ((c2.x - c1.x) * h) / d;
  return [{ x: mx + rx, y: my + ry }, { x: mx - rx, y: my - ry }];
}

/** Segments droits d'une entité (pour les intersections). */
export function segmentsOf(e) {
  switch (e.type) {
    case "line":
      return [[{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }]];
    case "polyline": {
      const pts = e.points || [];
      const n = e.closed ? pts.length : pts.length - 1;
      const out = [];
      for (let i = 0; i < n; i++) out.push([pts[i], pts[(i + 1) % pts.length]]);
      return out;
    }
    case "rect": {
      const c = [
        { x: e.x, y: e.y }, { x: e.x + e.w, y: e.y },
        { x: e.x + e.w, y: e.y + e.h }, { x: e.x, y: e.y + e.h },
      ];
      return [[c[0], c[1]], [c[1], c[2]], [c[2], c[3]], [c[3], c[0]]];
    }
    default:
      return [];
  }
}

/** Cercles porteurs d'une entité (cercle ou arc). */
export function circlesOf(e) {
  if (e.type === "circle") return [{ c: { x: e.cx, y: e.cy }, r: e.r, a0: 0, a1: TAU }];
  if (e.type === "arc") return [{ c: { x: e.cx, y: e.cy }, r: e.r, a0: e.a0, a1: e.a1 }];
  return [];
}

/** Toutes les intersections entre deux entités. */
export function intersectionsOf(e1, e2) {
  const out = [];
  const s1 = segmentsOf(e1), s2 = segmentsOf(e2);
  const c1 = circlesOf(e1), c2 = circlesOf(e2);

  for (const [a, b] of s1) {
    for (const [c, d] of s2) {
      const p = lineLineIntersection(a, b, c, d);
      if (p) out.push(p);
    }
  }
  for (const [a, b] of s1) {
    for (const ci of c2) {
      for (const p of lineCircleIntersections(a, b, ci.c, ci.r)) {
        if (angleOnArc(angleOf(ci.c, p), ci.a0, ci.a1)) out.push(p);
      }
    }
  }
  for (const [a, b] of s2) {
    for (const ci of c1) {
      for (const p of lineCircleIntersections(a, b, ci.c, ci.r)) {
        if (angleOnArc(angleOf(ci.c, p), ci.a0, ci.a1)) out.push(p);
      }
    }
  }
  for (const x of c1) {
    for (const y of c2) {
      for (const p of circleCircleIntersections(x.c, x.r, y.c, y.r)) {
        if (angleOnArc(angleOf(x.c, p), x.a0, x.a1) && angleOnArc(angleOf(y.c, p), y.a0, y.a1)) out.push(p);
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Miroir et décalage                                                  */
/* ------------------------------------------------------------------ */

export function reflectPoint(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-12) return { x: p.x, y: p.y };
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  const px = a.x + t * dx, py = a.y + t * dy;
  return { x: 2 * px - p.x, y: 2 * py - p.y };
}

export function mirrorEntity(e, a, b) {
  const o = JSON.parse(JSON.stringify(e));
  const R = (p) => reflectPoint(p, a, b);
  switch (o.type) {
    case "line": {
      const p = R({ x: o.x1, y: o.y1 }), q = R({ x: o.x2, y: o.y2 });
      o.x1 = p.x; o.y1 = p.y; o.x2 = q.x; o.y2 = q.y; break;
    }
    case "polyline": o.points = o.points.map(R); break;
    case "rect": {
      const pts = [
        { x: o.x, y: o.y }, { x: o.x + o.w, y: o.y },
        { x: o.x + o.w, y: o.y + o.h }, { x: o.x, y: o.y + o.h },
      ].map(R);
      return { id: o.id, type: "polyline", layer: o.layer, color: o.color, lineWidth: o.lineWidth, points: pts, closed: true };
    }
    case "circle": {
      const p = R({ x: o.cx, y: o.cy });
      o.cx = p.x; o.cy = p.y; break;
    }
    case "arc": {
      const c = R({ x: o.cx, y: o.cy });
      const p0 = R(polar({ x: o.cx, y: o.cy }, o.r, o.a0));
      const p1 = R(polar({ x: o.cx, y: o.cy }, o.r, o.a1));
      o.cx = c.x; o.cy = c.y;
      // la réflexion inverse l'orientation : on échange les extrémités
      o.a0 = angleOf(c, p1);
      o.a1 = angleOf(c, p0);
      break;
    }
    case "text": {
      const p = R({ x: o.x, y: o.y });
      const axis = Math.atan2(b.y - a.y, b.x - a.x);
      o.x = p.x; o.y = p.y;
      o.rotation = 2 * axis - (o.rotation || 0);
      break;
    }
    case "dim": {
      const p = R({ x: o.x1, y: o.y1 }), q = R({ x: o.x2, y: o.y2 });
      o.x1 = p.x; o.y1 = p.y; o.x2 = q.x; o.y2 = q.y;
      o.offset = -o.offset;
      break;
    }
  }
  return o;
}

/** Distance signée d'un point à une entité (négatif = côté opposé). */
export function signedOffsetDistance(e, p) {
  const side = (a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const L = Math.hypot(dx, dy) || 1;
    return ((p.x - a.x) * -dy + (p.y - a.y) * dx) / L;
  };
  switch (e.type) {
    case "line":
      return side({ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 });
    case "circle":
    case "arc":
      return dist({ x: e.cx, y: e.cy }, p) - e.r;
    case "rect":
    case "polyline": {
      let best = null, bd = Infinity;
      for (const [a, b] of segmentsOf(e)) {
        const r = distToSegment(p, a, b);
        if (r.d < bd) { bd = r.d; best = [a, b]; }
      }
      return best ? side(best[0], best[1]) : 0;
    }
    default:
      return 0;
  }
}

/** Poignées d'édition directe d'une entité. */
export function gripsOf(e) {
  switch (e.type) {
    case "line":
      return [
        { p: { x: e.x1, y: e.y1 }, kind: "p1" },
        { p: { x: e.x2, y: e.y2 }, kind: "p2" },
        { p: { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 }, kind: "move" },
      ];
    case "polyline":
      return (e.points || []).map((p, i) => ({ p: { x: p.x, y: p.y }, kind: "v", index: i }));
    case "rect":
      return [
        { p: { x: e.x, y: e.y }, kind: "c0" },
        { p: { x: e.x + e.w, y: e.y }, kind: "c1" },
        { p: { x: e.x + e.w, y: e.y + e.h }, kind: "c2" },
        { p: { x: e.x, y: e.y + e.h }, kind: "c3" },
        { p: { x: e.x + e.w / 2, y: e.y + e.h / 2 }, kind: "move" },
      ];
    case "circle": {
      const c = { x: e.cx, y: e.cy };
      return [
        { p: c, kind: "move" },
        { p: polar(c, e.r, 0), kind: "r" },
        { p: polar(c, e.r, Math.PI / 2), kind: "r" },
        { p: polar(c, e.r, Math.PI), kind: "r" },
        { p: polar(c, e.r, -Math.PI / 2), kind: "r" },
      ];
    }
    case "arc": {
      const c = { x: e.cx, y: e.cy };
      return [
        { p: c, kind: "move" },
        { p: polar(c, e.r, e.a0), kind: "a0" },
        { p: polar(c, e.r, e.a1), kind: "a1" },
      ];
    }
    case "text":
      return [{ p: { x: e.x, y: e.y }, kind: "move" }];
    case "hatch":
      return (e.points || []).map((p, i) => ({ p: { x: p.x, y: p.y }, kind: "v", index: i }));
    case "block":
      return [{ p: { x: e.x, y: e.y }, kind: "move" }];
    case "dim": {
      const kind = e.dimType || "aligned";
      if (kind === "angular") {
        const c = { x: e.cx, y: e.cy };
        return [
          { p: c, kind: "move" },
          { p: { x: e.x1, y: e.y1 }, kind: "p1" },
          { p: { x: e.x2, y: e.y2 }, kind: "p2" },
          { p: polar(c, e.radius || 20, angleOf(c, { x: e.x1, y: e.y1 }) + 0.35), kind: "radius" },
        ];
      }
      if (kind === "radius" || kind === "diameter") {
        const c = { x: e.cx, y: e.cy };
        return [
          { p: c, kind: "move" },
          { p: polar(c, e.r || 0, e.angle || 0), kind: "radius" },
        ];
      }
      const g = dimGeometry(e);
      return [
        { p: { x: e.x1, y: e.y1 }, kind: "p1" },
        { p: { x: e.x2, y: e.y2 }, kind: "p2" },
        { p: g.textPos, kind: "offset" },
      ];
    }
    default:
      return [];
  }
}

/** Applique le déplacement d'une poignée et renvoie la nouvelle entité. */
export function applyGrip(e, grip, w) {
  const o = JSON.parse(JSON.stringify(e));
  switch (o.type) {
    case "line":
      if (grip.kind === "p1") { o.x1 = w.x; o.y1 = w.y; }
      else if (grip.kind === "p2") { o.x2 = w.x; o.y2 = w.y; }
      else {
        const dx = w.x - (e.x1 + e.x2) / 2;
        const dy = w.y - (e.y1 + e.y2) / 2;
        o.x1 += dx; o.y1 += dy; o.x2 += dx; o.y2 += dy;
      }
      break;
    case "polyline":
      if (grip.kind === "v" && o.points[grip.index]) o.points[grip.index] = { x: w.x, y: w.y };
      break;
    case "rect": {
      if (grip.kind === "move") {
        o.x += w.x - (e.x + e.w / 2);
        o.y += w.y - (e.y + e.h / 2);
        break;
      }
      const fixed = {
        c0: { x: e.x + e.w, y: e.y + e.h },
        c1: { x: e.x, y: e.y + e.h },
        c2: { x: e.x, y: e.y },
        c3: { x: e.x + e.w, y: e.y },
      }[grip.kind];
      if (!fixed) break;
      o.x = Math.min(w.x, fixed.x);
      o.y = Math.min(w.y, fixed.y);
      o.w = Math.abs(w.x - fixed.x);
      o.h = Math.abs(w.y - fixed.y);
      break;
    }
    case "circle":
      if (grip.kind === "move") { o.cx = w.x; o.cy = w.y; }
      else o.r = Math.max(1e-6, dist({ x: e.cx, y: e.cy }, w));
      break;
    case "arc": {
      const c = { x: e.cx, y: e.cy };
      if (grip.kind === "move") { o.cx = w.x; o.cy = w.y; }
      else if (grip.kind === "a0") o.a0 = angleOf(c, w);
      else if (grip.kind === "a1") o.a1 = angleOf(c, w);
      break;
    }
    case "text":
      o.x = w.x; o.y = w.y;
      break;
    case "hatch":
      if (grip.kind === "v" && o.points[grip.index]) o.points[grip.index] = { x: w.x, y: w.y };
      break;
    case "block":
      o.x = w.x; o.y = w.y;
      break;
    case "dim": {
      const kind = o.dimType || "aligned";
      if (kind === "angular") {
        if (grip.kind === "move") {
          const dx = w.x - e.cx, dy = w.y - e.cy;
          o.cx += dx; o.cy += dy; o.x1 += dx; o.y1 += dy; o.x2 += dx; o.y2 += dy;
        } else if (grip.kind === "p1") { o.x1 = w.x; o.y1 = w.y; }
        else if (grip.kind === "p2") { o.x2 = w.x; o.y2 = w.y; }
        else if (grip.kind === "radius") o.radius = Math.max(1e-6, dist({ x: e.cx, y: e.cy }, w));
        break;
      }
      if (kind === "radius" || kind === "diameter") {
        if (grip.kind === "move") { o.cx = w.x; o.cy = w.y; }
        else {
          o.r = Math.max(1e-6, dist({ x: e.cx, y: e.cy }, w));
          o.angle = angleOf({ x: e.cx, y: e.cy }, w);
        }
        break;
      }
      if (grip.kind === "p1") { o.x1 = w.x; o.y1 = w.y; }
      else if (grip.kind === "p2") { o.x2 = w.x; o.y2 = w.y; }
      else {
        const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1);
        o.offset = (w.x - o.x1) * -Math.sin(ang) + (w.y - o.y1) * Math.cos(ang);
      }
      break;
    }
  }
  return o;
}

export function offsetEntity(e, d) {
  const o = JSON.parse(JSON.stringify(e));
  switch (o.type) {
    case "line": {
      const dx = o.x2 - o.x1, dy = o.y2 - o.y1;
      const L = Math.hypot(dx, dy) || 1;
      const nx = (-dy / L) * d, ny = (dx / L) * d;
      o.x1 += nx; o.y1 += ny; o.x2 += nx; o.y2 += ny;
      break;
    }
    case "circle":
    case "arc":
      o.r = Math.max(1e-6, o.r + d);
      break;
    case "rect": {
      const nd = Math.min(d, Math.abs(o.w) / 2 - 1e-6, Math.abs(o.h) / 2 - 1e-6);
      o.x -= nd; o.y -= nd; o.w += 2 * nd; o.h += 2 * nd;
      break;
    }
    case "polyline": {
      const pts = o.points;
      const n = pts.length;
      const shift = (a, b) => {
        const dx = b.x - a.x, dy = b.y - a.y;
        const L = Math.hypot(dx, dy) || 1;
        return { x: (-dy / L) * d, y: (dx / L) * d };
      };
      const out = [];
      for (let i = 0; i < n; i++) {
        const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
        const hasPrev = o.closed || i > 0;
        const hasNext = o.closed || i < n - 1;
        if (!hasPrev && hasNext) { const s = shift(cur, next); out.push({ x: cur.x + s.x, y: cur.y + s.y }); continue; }
        if (hasPrev && !hasNext) { const s = shift(prev, cur); out.push({ x: cur.x + s.x, y: cur.y + s.y }); continue; }
        if (!hasPrev && !hasNext) { out.push({ x: cur.x, y: cur.y }); continue; }
        const s1 = shift(prev, cur), s2 = shift(cur, next);
        const bx = s1.x + s2.x, by = s1.y + s2.y;
        const bl = Math.hypot(bx, by);
        if (bl < 1e-9) { out.push({ x: cur.x + s1.x, y: cur.y + s1.y }); continue; }
        const cosHalf = Math.max(0.25, (bx / bl) * (s1.x / (Math.abs(d) || 1)) + (by / bl) * (s1.y / (Math.abs(d) || 1)));
        out.push({ x: cur.x + (bx / bl) * (Math.abs(d) / cosHalf), y: cur.y + (by / bl) * (Math.abs(d) / cosHalf) });
      }
      o.points = out;
      break;
    }
  }
  return o;
}

/* ------------------------------------------------------------------ */
/* Réseaux                                                             */
/* ------------------------------------------------------------------ */

/** Copies d'un réseau rectangulaire (l'original n'est pas inclus). */
export function rectArrayCopies(ents, cols, rows, dx, dy) {
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 0) continue;
      for (const e of ents) out.push(translateEntity(e, c * dx, r * dy));
    }
  }
  return out;
}

/** Copies d'un réseau polaire (l'original n'est pas inclus). */
export function polarArrayCopies(ents, count, angleDeg, center) {
  const full = angleDeg >= 359.99;
  const step = full ? angleDeg / count : angleDeg / Math.max(1, count - 1);
  const out = [];
  for (let i = 1; i < count; i++) {
    const ang = (i * step * Math.PI) / 180;
    for (const e of ents) out.push(rotateEntity(e, center, ang));
  }
  return out;
}
