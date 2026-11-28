/**
 * VECTORA — opérations CAO avancées
 * Découpage, prolongement, raccordement, hachures, blocs.
 */

import {
  TAU, dist, angleOf, normAngle, arcSweep, polar, intersectionsOf, angleOnArc,
} from "./geometry.js";

const clone = (o) => JSON.parse(JSON.stringify(o));

/* ------------------------------------------------------------------ */
/* Découpage (TRIM)                                                    */
/* ------------------------------------------------------------------ */

/**
 * Découpe une entité sur ses intersections avec les objets de coupe.
 * `click` désigne le tronçon à supprimer.
 * Retourne la liste des entités restantes (0, 1 ou 2).
 */
export function trimEntity(e, cutters, click) {
  if (e.type === "line") {
    const a = { x: e.x1, y: e.y1 };
    const b = { x: e.x2, y: e.y2 };
    const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    if (L2 < 1e-12) return [e];

    const ts = [0, 1];
    for (const c of cutters) {
      for (const p of intersectionsOf(e, c)) {
        const t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2;
        if (t > 1e-6 && t < 1 - 1e-6) ts.push(t);
      }
    }
    if (ts.length <= 2) return [e]; // aucune coupe : rien à faire

    ts.sort((x, y) => x - y);
    const tc = ((click.x - a.x) * (b.x - a.x) + (click.y - a.y) * (b.y - a.y)) / L2;

    let lo = 0, hi = 1;
    for (let i = 0; i < ts.length - 1; i++) {
      if (tc >= ts[i] && tc <= ts[i + 1]) { lo = ts[i]; hi = ts[i + 1]; break; }
    }

    const out = [];
    if (lo > 1e-6) out.push({ ...clone(e), x2: a.x + (b.x - a.x) * lo, y2: a.y + (b.y - a.y) * lo });
    if (hi < 1 - 1e-6) out.push({ ...clone(e), x1: a.x + (b.x - a.x) * hi, y1: a.y + (b.y - a.y) * hi });
    return out;
  }

  if (e.type === "circle" || e.type === "arc") {
    const c = { x: e.cx, y: e.cy };
    const a0 = e.type === "circle" ? 0 : e.a0;
    const a1 = e.type === "circle" ? TAU : e.a1;
    const span = a1 - a0;
    if (span <= 1e-9) return [e];

    const angs = [a0, a1];
    for (const cut of cutters) {
      for (const p of intersectionsOf(e, cut)) {
        const rel = normAngle(angleOf(c, p) - a0);
        if (rel > 1e-6 && rel < span - 1e-6) angs.push(a0 + rel);
      }
    }
    if (angs.length <= 2) return [e];

    angs.sort((x, y) => x - y);
    const ac = a0 + normAngle(angleOf(c, click) - a0);

    let lo = a0, hi = a1;
    for (let i = 0; i < angs.length - 1; i++) {
      if (ac >= angs[i] && ac <= angs[i + 1]) { lo = angs[i]; hi = angs[i + 1]; break; }
    }

    const out = [];
    if (lo > a0 + 1e-6) out.push({ ...clone(e), type: "arc", a0, a1: lo });
    if (hi < a1 - 1e-6) out.push({ ...clone(e), type: "arc", a0: hi, a1 });
    return out;
  }

  return [e];
}

/* ------------------------------------------------------------------ */
/* Prolongement (EXTEND)                                               */
/* ------------------------------------------------------------------ */

/** Prolonge une ligne jusqu'à la première limite rencontrée. */
export function extendEntity(e, boundaries, click) {
  if (e.type !== "line") return null;
  const a = { x: e.x1, y: e.y1 };
  const b = { x: e.x2, y: e.y2 };
  const L = dist(a, b);
  if (L < 1e-9) return null;

  const nearB = dist(click, b) <= dist(click, a);
  const origin = nearB ? a : b;
  const ux = (b.x - a.x) / L;
  const uy = (b.y - a.y) / L;
  const dir = nearB ? { x: ux, y: uy } : { x: -ux, y: -uy };

  const ray = {
    type: "line",
    x1: origin.x,
    y1: origin.y,
    x2: origin.x + dir.x * 1e6,
    y2: origin.y + dir.y * 1e6,
  };

  let best = null;
  let bestT = Infinity;
  for (const bd of boundaries) {
    for (const p of intersectionsOf(ray, bd)) {
      const t = (p.x - origin.x) * dir.x + (p.y - origin.y) * dir.y;
      if (t > 1e-6 && t < bestT) { bestT = t; best = p; }
    }
  }
  if (!best) return null;

  const out = clone(e);
  if (nearB) { out.x2 = best.x; out.y2 = best.y; }
  else { out.x1 = best.x; out.y1 = best.y; }
  return out;
}

/* ------------------------------------------------------------------ */
/* Raccordement (FILLET)                                               */
/* ------------------------------------------------------------------ */

function infiniteIntersection(a1, a2, b1, b2) {
  const d1x = a2.x - a1.x, d1y = a2.y - a1.y;
  const d2x = b2.x - b1.x, d2y = b2.y - b1.y;
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-12) return null;
  const ex = b1.x - a1.x, ey = b1.y - a1.y;
  const t = (ex * d2y - ey * d2x) / den;
  return { x: a1.x + t * d1x, y: a1.y + t * d1y };
}

const unit = (from, to) => {
  const dx = to.x - from.x, dy = to.y - from.y;
  const L = Math.hypot(dx, dy) || 1;
  return { x: dx / L, y: dy / L };
};

/**
 * Raccordement circulaire entre deux lignes.
 * Retourne { arc, l1, l2 } avec les lignes ajustées, ou null.
 */
export function filletLines(l1, l2, r) {
  if (l1.type !== "line" || l2.type !== "line") return null;
  if (!(r > 0)) return null;

  const a1 = { x: l1.x1, y: l1.y1 }, b1 = { x: l1.x2, y: l1.y2 };
  const a2 = { x: l2.x1, y: l2.y1 }, b2 = { x: l2.x2, y: l2.y2 };

  const P = infiniteIntersection(a1, b1, a2, b2);
  if (!P) return null;

  const far1 = dist(P, a1) > dist(P, b1) ? a1 : b1;
  const far2 = dist(P, a2) > dist(P, b2) ? a2 : b2;

  const u1 = unit(P, far1);
  const u2 = unit(P, far2);

  const cosang = Math.max(-1, Math.min(1, u1.x * u2.x + u1.y * u2.y));
  const ang = Math.acos(cosang);
  if (ang < 1e-3 || ang > Math.PI - 1e-3) return null;

  const t = r / Math.tan(ang / 2);
  const T1 = { x: P.x + u1.x * t, y: P.y + u1.y * t };
  const T2 = { x: P.x + u2.x * t, y: P.y + u2.y * t };

  const bx = u1.x + u2.x, by = u1.y + u2.y;
  const bl = Math.hypot(bx, by);
  if (bl < 1e-9) return null;
  const d = r / Math.sin(ang / 2);
  const C = { x: P.x + (bx / bl) * d, y: P.y + (by / bl) * d };

  let ang0 = angleOf(C, T1);
  let ang1 = angleOf(C, T2);
  if (arcSweep(ang0, ang1) > Math.PI) { const tmp = ang0; ang0 = ang1; ang1 = tmp; }

  const n1 = clone(l1);
  if (dist(P, a1) < dist(P, b1)) { n1.x1 = T1.x; n1.y1 = T1.y; }
  else { n1.x2 = T1.x; n1.y2 = T1.y; }

  const n2 = clone(l2);
  if (dist(P, a2) < dist(P, b2)) { n2.x1 = T2.x; n2.y1 = T2.y; }
  else { n2.x2 = T2.x; n2.y2 = T2.y; }

  return {
    arc: { type: "arc", cx: C.x, cy: C.y, r, a0: ang0, a1: ang1, layer: l1.layer, color: null, lineWidth: null },
    l1: n1,
    l2: n2,
  };
}

/* ------------------------------------------------------------------ */
/* Hachures                                                            */
/* ------------------------------------------------------------------ */

/**
 * Segments de hachure parallèles, découpés par le contour.
 * `angle` en radians, `spacing` en unités du dessin.
 */
export function hatchSegments(points, angle, spacing) {
  if (!points || points.length < 3) return [];
  const step = Math.max(1e-6, spacing);
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const rot = (p) => ({ x: p.x * ca + p.y * sa, y: -p.x * sa + p.y * ca });
  const inv = (p) => ({ x: p.x * ca - p.y * sa, y: p.x * sa + p.y * ca });

  const pts = points.map(rot);
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const out = [];
  let start = Math.ceil(minY / step) * step;
  // évite qu'une ligne de hachure se confonde avec le contour (dégénérée)
  if (Math.abs(start - minY) < 1e-9) start += step;
  let guard = 0;
  for (let y = start; y <= maxY && guard < 5000; y += step, guard++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
        const t = (y - a.y) / (b.y - a.y);
        xs.push(a.x + t * (b.x - a.x));
      }
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      out.push([inv({ x: xs[i], y }), inv({ x: xs[i + 1], y })]);
    }
  }
  return out;
}

/** Contour fermé d'une entité, ou null si elle n'est pas fermée. */
export function closedOutline(e) {
  switch (e.type) {
    case "rect":
      return [
        { x: e.x, y: e.y }, { x: e.x + e.w, y: e.y },
        { x: e.x + e.w, y: e.y + e.h }, { x: e.x, y: e.y + e.h },
      ];
    case "polyline":
      return e.closed && e.points.length >= 3 ? e.points.map((p) => ({ x: p.x, y: p.y })) : null;
    case "circle": {
      const out = [];
      for (let i = 0; i < 72; i++) out.push(polar({ x: e.cx, y: e.cy }, e.r, (i * TAU) / 72));
      return out;
    }
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Blocs                                                               */
/* ------------------------------------------------------------------ */

/** Applique une transformation affine simple à une entité. */
function mapEntity(e, T, rot, s) {
  const o = clone(e);
  switch (o.type) {
    case "line": {
      const a = T({ x: o.x1, y: o.y1 });
      const b = T({ x: o.x2, y: o.y2 });
      o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y;
      break;
    }
    case "polyline":
      o.points = o.points.map(T);
      break;
    case "rect": {
      const pts = [
        { x: o.x, y: o.y }, { x: o.x + o.w, y: o.y },
        { x: o.x + o.w, y: o.y + o.h }, { x: o.x, y: o.y + o.h },
      ].map(T);
      return { ...o, type: "polyline", points: pts, closed: true };
    }
    case "circle": {
      const c = T({ x: o.cx, y: o.cy });
      o.cx = c.x; o.cy = c.y; o.r *= Math.abs(s);
      break;
    }
    case "arc": {
      const c = T({ x: o.cx, y: o.cy });
      o.cx = c.x; o.cy = c.y; o.r *= Math.abs(s);
      o.a0 += rot; o.a1 += rot;
      break;
    }
    case "text": {
      const p = T({ x: o.x, y: o.y });
      o.x = p.x; o.y = p.y;
      o.height *= Math.abs(s);
      o.rotation = (o.rotation || 0) + rot;
      break;
    }
    case "dim": {
      if (o.dimType === "angular") {
        const c = T({ x: o.cx, y: o.cy });
        const p1 = T({ x: o.x1, y: o.y1 });
        const p2 = T({ x: o.x2, y: o.y2 });
        o.cx = c.x; o.cy = c.y; o.x1 = p1.x; o.y1 = p1.y; o.x2 = p2.x; o.y2 = p2.y;
        o.radius *= s;
      } else if (o.dimType === "radius" || o.dimType === "diameter") {
        const c = T({ x: o.cx, y: o.cy });
        o.cx = c.x; o.cy = c.y; o.r *= Math.abs(s); o.angle += rot;
      } else {
        const a = T({ x: o.x1, y: o.y1 });
        const b = T({ x: o.x2, y: o.y2 });
        o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y;
        o.offset *= s;
      }
      break;
    }
    case "hatch":
      o.points = o.points.map(T);
      o.spacing *= Math.abs(s);
      break;
    case "block": {
      const p = T({ x: o.x, y: o.y });
      o.x = p.x; o.y = p.y;
      o.rotation = (o.rotation || 0) + rot;
      o.scale = (o.scale || 1) * s;
      break;
    }
  }
  return o;
}

/** Développe un bloc inséré en entités concrètes. */
export function expandInsert(insert, blocks) {
  const def = blocks && blocks[insert.name];
  if (!def || !Array.isArray(def.entities)) return [];
  const s = insert.scale || 1;
  const rot = insert.rotation || 0;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const T = (p) => {
    const x = p.x * s, y = p.y * s;
    return { x: insert.x + x * cos - y * sin, y: insert.y + x * sin + y * cos };
  };
  return def.entities.map((e) => mapEntity(e, T, rot, s));
}

/** Prépare la définition d'un bloc à partir d'une sélection (base à l'origine). */
export function blockDefinition(ents, base) {
  const T = (p) => ({ x: p.x - base.x, y: p.y - base.y });
  return ents.map((e) => mapEntity(e, T, 0, 1));
}
