/**
 * VECTORA — générateur PDF vectoriel natif (PDF 1.4)
 * Aucune dépendance, aucun recours à l'impression du navigateur.
 *
 * Conserve : dimensions exactes, proportions, couleurs, épaisseurs,
 * textes, cotations, et les calques via les Optional Content Groups (OCG).
 */

import { TAU, dimGeometry, arcSweep, polar } from "./geometry.js";
import { hatchSegments, expandInsert } from "./cad.js";

/* ------------------------------------------------------------------ */
/* Unités de page (points PostScript, 1 pt = 1/72 pouce)               */
/* ------------------------------------------------------------------ */

const PAGE_SIZES = {
  A4: [595.276, 841.89],
  A3: [841.89, 1190.551],
  A2: [1190.551, 1683.78],
  A1: [1683.78, 2383.94],
  letter: [612, 792],
};

const MM_TO_PT = 72 / 25.4;

const n = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? "0" : String(r);
};

/** Échappe une chaîne pour un littéral PDF (WinAnsi). */
export function pdfText(s) {
  let out = "";
  for (const ch of String(s ?? "")) {
    const code = ch.codePointAt(0);
    if (ch === "(" || ch === ")" || ch === "\\") out += "\\" + ch;
    else if (code < 32) out += " ";
    else if (code < 127) out += ch;
    else if (code <= 255) out += "\\" + code.toString(8).padStart(3, "0");
    else out += "?";
  }
  return out;
}

/** Convertit #rrggbb en composantes 0..1. */
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return { r: 0, g: 0, b: 0 };
  const v = parseInt(m[1], 16);
  return { r: ((v >> 16) & 255) / 255, g: ((v >> 8) & 255) / 255, b: (v & 255) / 255 };
}

/** Découpe un arc en courbes de Bézier cubiques. */
export function arcBeziers(cx, cy, r, a0, a1) {
  const out = [];
  const sweep = a1 - a0;
  if (Math.abs(sweep) < 1e-9 || r <= 0) return out;
  const segs = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2)));
  const d = sweep / segs;
  const k = (4 / 3) * Math.tan(d / 4);
  for (let i = 0; i < segs; i++) {
    const t0 = a0 + d * i;
    const t1 = t0 + d;
    const p0 = { x: cx + r * Math.cos(t0), y: cy + r * Math.sin(t0) };
    const p3 = { x: cx + r * Math.cos(t1), y: cy + r * Math.sin(t1) };
    const c1 = { x: p0.x - k * r * Math.sin(t0), y: p0.y + k * r * Math.cos(t0) };
    const c2 = { x: p3.x + k * r * Math.sin(t1), y: p3.y - k * r * Math.cos(t1) };
    out.push([p0, c1, c2, p3]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Construction du document                                            */
/* ------------------------------------------------------------------ */

function flatten(doc) {
  const out = [];
  for (const e of doc.entities) {
    if (e.type === "block") {
      for (const c of expandInsert(e, doc.blocks)) out.push({ ...c, layer: e.layer });
    } else {
      out.push(e);
    }
  }
  return out;
}

/**
 * Construit le PDF.
 * @param {object} doc document VECTORA
 * @param {object} opts { pageSize, landscape, margin (mm), fit }
 * @returns {{ bytes: Uint8Array, width: number, height: number, scale: number }}
 */
export function buildPDF(doc, opts = {}) {
  const pageName = PAGE_SIZES[opts.pageSize] ? opts.pageSize : "A4";
  let [pw, ph] = PAGE_SIZES[pageName];
  if (opts.landscape) [pw, ph] = [ph, pw];

  const margin = Math.max(0, (opts.margin ?? 10) * MM_TO_PT);
  const bb = doc.bbox() || { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const bw = Math.max(bb.maxX - bb.minX, 1e-6);
  const bh = Math.max(bb.maxY - bb.minY, 1e-6);

  const availW = Math.max(1, pw - margin * 2);
  const availH = Math.max(1, ph - margin * 2);
  const scale = opts.scale ?? Math.min(availW / bw, availH / bh);

  const offX = margin + (availW - bw * scale) / 2 - bb.minX * scale;
  const offY = margin + (availH - bh * scale) / 2 - bb.minY * scale;

  const X = (x) => x * scale + offX;
  const Y = (y) => y * scale + offY;

  const layers = doc.layers.filter((l) => l.visible);
  const flat = flatten(doc);
  const style = doc.dimStyle || {};

  const byLayer = new Map();
  for (const l of layers) byLayer.set(l.id, []);
  for (const e of flat) {
    const list = byLayer.get(e.layer);
    if (list) list.push(e);
  }

  /* ---- flux de contenu ---- */
  const ops = [];
  ops.push("q");
  ops.push("1 1 1 rg");
  ops.push(`0 0 ${n(pw)} ${n(ph)} re f`);

  const strokeColor = (hex) => {
    const c = hexToRgb(hex);
    return `${n(c.r)} ${n(c.g)} ${n(c.b)} RG`;
  };
  const fillColor = (hex) => {
    const c = hexToRgb(hex);
    return `${n(c.r)} ${n(c.g)} ${n(c.b)} rg`;
  };

  const emitEntity = (e, layer) => {
    const color = e.color || layer.color || "#000000";
    const lw = Math.max(0.2, (e.lineWidth || layer.lineWidth || 1) * 0.6);
    ops.push(strokeColor(color));
    ops.push(`${n(lw)} w`);
    ops.push("1 J 1 j");

    switch (e.type) {
      case "line":
        ops.push(`${n(X(e.x1))} ${n(Y(e.y1))} m ${n(X(e.x2))} ${n(Y(e.y2))} l S`);
        break;

      case "polyline": {
        if (!e.points || e.points.length < 2) break;
        ops.push(`${n(X(e.points[0].x))} ${n(Y(e.points[0].y))} m`);
        for (let i = 1; i < e.points.length; i++) {
          ops.push(`${n(X(e.points[i].x))} ${n(Y(e.points[i].y))} l`);
        }
        ops.push(e.closed ? "h S" : "S");
        break;
      }

      case "rect": {
        const x0 = X(Math.min(e.x, e.x + e.w));
        const y0 = Y(Math.min(e.y, e.y + e.h));
        ops.push(`${n(x0)} ${n(y0)} ${n(Math.abs(e.w) * scale)} ${n(Math.abs(e.h) * scale)} re S`);
        break;
      }

      case "circle": {
        for (const [p0, c1, c2, p3] of arcBeziers(e.cx, e.cy, e.r, 0, TAU)) {
          ops.push(`${n(X(p0.x))} ${n(Y(p0.y))} m`);
          ops.push(`${n(X(c1.x))} ${n(Y(c1.y))} ${n(X(c2.x))} ${n(Y(c2.y))} ${n(X(p3.x))} ${n(Y(p3.y))} c`);
        }
        ops.push("S");
        break;
      }

      case "arc": {
        const segs = arcBeziers(e.cx, e.cy, e.r, e.a0, e.a1);
        if (!segs.length) break;
        ops.push(`${n(X(segs[0][0].x))} ${n(Y(segs[0][0].y))} m`);
        for (const [, c1, c2, p3] of segs) {
          ops.push(`${n(X(c1.x))} ${n(Y(c1.y))} ${n(X(c2.x))} ${n(Y(c2.y))} ${n(X(p3.x))} ${n(Y(p3.y))} c`);
        }
        ops.push("S");
        break;
      }

      case "text": {
        const size = Math.max(1, (e.height || 12) * scale);
        const rot = e.rotation || 0;
        const cos = Math.cos(rot), sin = Math.sin(rot);
        ops.push("BT");
        ops.push(`/F1 ${n(size)} Tf`);
        ops.push(fillColor(color));
        ops.push(`${n(cos)} ${n(sin)} ${n(-sin)} ${n(cos)} ${n(X(e.x))} ${n(Y(e.y))} Tm`);
        ops.push(`(${pdfText(e.text || "")}) Tj`);
        ops.push("ET");
        break;
      }

      case "hatch": {
        const segs = hatchSegments(e.points, e.angle || 0, e.spacing || 5);
        if (!segs.length) break;
        for (const [a, b] of segs) {
          ops.push(`${n(X(a.x))} ${n(Y(a.y))} m ${n(X(b.x))} ${n(Y(b.y))} l`);
        }
        ops.push("S");
        break;
      }

      case "dim": {
        const g = dimGeometry(e, style);
        for (const [a, b] of g.lines) {
          ops.push(`${n(X(a.x))} ${n(Y(a.y))} m ${n(X(b.x))} ${n(Y(b.y))} l`);
        }
        ops.push("S");

        for (const arc of g.arcs || []) {
          const segs = arcBeziers(arc.c.x, arc.c.y, arc.r, arc.a0, arc.a1);
          if (!segs.length) continue;
          ops.push(`${n(X(segs[0][0].x))} ${n(Y(segs[0][0].y))} m`);
          for (const [, c1, c2, p3] of segs) {
            ops.push(`${n(X(c1.x))} ${n(Y(c1.y))} ${n(X(c2.x))} ${n(Y(c2.y))} ${n(X(p3.x))} ${n(Y(p3.y))} c`);
          }
          ops.push("S");
        }

        // flèches pleines
        ops.push(fillColor(color));
        for (const ar of g.arrows || []) {
          const from = { x: X(ar.from.x), y: Y(ar.from.y) };
          const to = { x: X(ar.to.x), y: Y(ar.to.y) };
          const ang = Math.atan2(to.y - from.y, to.x - from.x);
          const L = Math.max(3, (style.arrowSize || 3.2) * scale);
          const W = L * 0.34;
          const p1 = { x: from.x + Math.cos(ang) * L - Math.sin(ang) * W, y: from.y + Math.sin(ang) * L + Math.cos(ang) * W };
          const p2 = { x: from.x + Math.cos(ang) * L + Math.sin(ang) * W, y: from.y + Math.sin(ang) * L - Math.cos(ang) * W };
          ops.push(`${n(from.x)} ${n(from.y)} m ${n(p1.x)} ${n(p1.y)} l ${n(p2.x)} ${n(p2.y)} l h f`);
        }

        // texte de cote
        const size = Math.max(2, (style.textHeight || 3.2) * scale);
        const label = g.text || "";
        const wApprox = label.length * size * 0.52;
        const cos = Math.cos(g.angle), sin = Math.sin(g.angle);
        const tx = X(g.textPos.x) - (cos * wApprox) / 2;
        const ty = Y(g.textPos.y) - (sin * wApprox) / 2;
        ops.push("BT");
        ops.push(`/F1 ${n(size)} Tf`);
        ops.push(fillColor(color));
        ops.push(`${n(cos)} ${n(sin)} ${n(-sin)} ${n(cos)} ${n(tx)} ${n(ty)} Tm`);
        ops.push(`(${pdfText(label)}) Tj`);
        ops.push("ET");
        break;
      }

      default:
        break;
    }
  };

  layers.forEach((layer, i) => {
    ops.push(`/OC /MC${i} BDC`);
    for (const e of byLayer.get(layer.id) || []) emitEntity(e, layer);
    ops.push("EMC");
  });

  ops.push("Q");
  const content = ops.join("\n");

  /* ---- objets PDF ---- */
  const nLayers = layers.length;
  const firstOcg = 6;
  const ocgRefs = layers.map((_, i) => `${firstOcg + i} 0 R`).join(" ");

  const props = layers.map((_, i) => `/MC${i} ${firstOcg + i} 0 R`).join(" ");

  const catalog = nLayers
    ? `<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [${ocgRefs}] /D << /Order [${ocgRefs}] /ON [${ocgRefs}] >> >> >>`
    : `<< /Type /Catalog /Pages 2 0 R >>`;

  const resources = nLayers
    ? `<< /Font << /F1 5 0 R >> /Properties << ${props} >> /ProcSet [/PDF /Text] >>`
    : `<< /Font << /F1 5 0 R >> /ProcSet [/PDF /Text] >>`;

  const objects = [
    catalog,
    `<< /Type /Pages /Kids [3 0 R] /Count 1 >>`,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pw)} ${n(ph)}] /Resources ${resources} /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`,
  ];

  for (const l of layers) {
    objects.push(`<< /Type /OCG /Name (${pdfText(l.name)}) >>`);
  }

  /* ---- assemblage ---- */
  let pdf = "%PDF-1.4\n";
  pdf += "%\u00E2\u00E3\u00CF\u00D3\n";

  const offsets = [];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefPos}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;

  return { bytes, width: pw, height: ph, scale, content };
}

/** Blob prêt à télécharger. */
export function toPDFBlob(doc, opts = {}) {
  const { bytes } = buildPDF(doc, opts);
  return new Blob([bytes], { type: "application/pdf" });
}
