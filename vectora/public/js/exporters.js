/**
 * VECTORA — import / export
 * SVG, DXF (R12), PNG, PDF (via impression vectorielle), JSON.
 */

import { TAU, dimGeometry, entityPolylines, arcSweep, polar, formatNumber } from "./geometry.js";
import { hatchSegments, expandInsert } from "./cad.js";

/** Remplace les blocs insérés par leurs entités concrètes. */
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

/* ------------------------------------------------------------------ */
/* Utilitaires                                                         */
/* ------------------------------------------------------------------ */

export function download(filename, content, mime = "application/octet-stream") {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const safeName = (n) => (n || "dessin").replace(/[^\w\-À-ÿ ]+/g, "").trim().replace(/\s+/g, "-") || "dessin";

/* ------------------------------------------------------------------ */
/* SVG                                                                 */
/* ------------------------------------------------------------------ */

export function toSVG(doc, opts = {}) {
  const bb = doc.bbox() || { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const pad = opts.pad ?? 24;
  const w = Math.max(1, bb.maxX - bb.minX + pad * 2);
  const h = Math.max(1, bb.maxY - bb.minY + pad * 2);
  const X = (x) => x - bb.minX + pad;
  const Y = (y) => bb.maxY - y + pad;
  const bg = opts.background || "#0b1220";

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}">`
  );
  if (bg !== "none") parts.push(`<rect width="100%" height="100%" fill="${bg}"/>`);
  parts.push(`<g stroke-linecap="round" stroke-linejoin="round">`);

  const flat = flatten(doc);

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const e of flat) {
      if (e.layer !== layer.id) continue;
      const color = e.color || layer.color || "#e7eefb";
      const sw = Math.max(0.4, (e.lineWidth || layer.lineWidth || 1) * 0.9);
      const common = `stroke="${color}" stroke-width="${sw}" fill="none"`;

      switch (e.type) {
        case "line":
          parts.push(`<line x1="${X(e.x1).toFixed(3)}" y1="${Y(e.y1).toFixed(3)}" x2="${X(e.x2).toFixed(3)}" y2="${Y(e.y2).toFixed(3)}" ${common}/>`);
          break;
        case "polyline": {
          const pts = e.points.map((p) => `${X(p.x).toFixed(3)},${Y(p.y).toFixed(3)}`).join(" ");
          parts.push(e.closed
            ? `<polygon points="${pts}" ${common}/>`
            : `<polyline points="${pts}" ${common}/>`);
          break;
        }
        case "rect":
          parts.push(`<rect x="${X(e.x).toFixed(3)}" y="${Y(e.y + e.h).toFixed(3)}" width="${Math.abs(e.w).toFixed(3)}" height="${Math.abs(e.h).toFixed(3)}" ${common}/>`);
          break;
        case "circle":
          parts.push(`<circle cx="${X(e.cx).toFixed(3)}" cy="${Y(e.cy).toFixed(3)}" r="${e.r.toFixed(3)}" ${common}/>`);
          break;
        case "arc": {
          const a = polar({ x: e.cx, y: e.cy }, e.r, e.a0);
          const b = polar({ x: e.cx, y: e.cy }, e.r, e.a1);
          const large = arcSweep(e.a0, e.a1) > Math.PI ? 1 : 0;
          parts.push(
            `<path d="M ${X(a.x).toFixed(3)} ${Y(a.y).toFixed(3)} A ${e.r.toFixed(3)} ${e.r.toFixed(3)} 0 ${large} 1 ${X(b.x).toFixed(3)} ${Y(b.y).toFixed(3)}" ${common}/>`
          );
          break;
        }
        case "text": {
          const rot = (-(e.rotation || 0) * 180) / Math.PI;
          parts.push(
            `<text x="${X(e.x).toFixed(3)}" y="${Y(e.y).toFixed(3)}" font-family="Helvetica, Arial, sans-serif" font-size="${(e.height || 12).toFixed(2)}" fill="${color}" transform="rotate(${rot.toFixed(2)} ${X(e.x).toFixed(3)} ${Y(e.y).toFixed(3)})">${esc(e.text || "")}</text>`
          );
          break;
        }
        case "hatch": {
          const segs = hatchSegments(e.points, e.angle || 0, e.spacing || 5);
          if (segs.length) {
            const d = segs.map(([a, b]) =>
              `M ${X(a.x).toFixed(3)} ${Y(a.y).toFixed(3)} L ${X(b.x).toFixed(3)} ${Y(b.y).toFixed(3)}`
            ).join(" ");
            parts.push(`<path d="${d}" ${common}/>`);
          }
          break;
        }
        case "dim": {
          const g = dimGeometry(e, doc.dimStyle || {});
          for (const [a, b] of g.lines) {
            parts.push(`<line x1="${X(a.x).toFixed(3)}" y1="${Y(a.y).toFixed(3)}" x2="${X(b.x).toFixed(3)}" y2="${Y(b.y).toFixed(3)}" ${common}/>`);
          }
          for (const arc of g.arcs || []) {
            const a = polar(arc.c, arc.r, arc.a0);
            const b = polar(arc.c, arc.r, arc.a1);
            const large = arcSweep(arc.a0, arc.a1) > Math.PI ? 1 : 0;
            parts.push(`<path d="M ${X(a.x).toFixed(3)} ${Y(a.y).toFixed(3)} A ${arc.r.toFixed(3)} ${arc.r.toFixed(3)} 0 ${large} 1 ${X(b.x).toFixed(3)} ${Y(b.y).toFixed(3)}" ${common}/>`);
          }
          const arrow = (from, to) => {
            const ang = Math.atan2(to.y - from.y, to.x - from.x);
            const L = 3.2, W = 1.1;
            const p1 = { x: from.x + Math.cos(ang) * L - Math.sin(ang) * W, y: from.y + Math.sin(ang) * L + Math.cos(ang) * W };
            const p2 = { x: from.x + Math.cos(ang) * L + Math.sin(ang) * W, y: from.y + Math.sin(ang) * L - Math.cos(ang) * W };
            parts.push(`<polygon points="${X(from.x).toFixed(3)},${Y(from.y).toFixed(3)} ${X(p1.x).toFixed(3)},${Y(p1.y).toFixed(3)} ${X(p2.x).toFixed(3)},${Y(p2.y).toFixed(3)}" fill="${color}" stroke="none"/>`);
          };
          for (const ar of g.arrows || []) arrow(ar.from, ar.to);
          const rot = (-g.angle * 180) / Math.PI;
          const fs = (doc.dimStyle && doc.dimStyle.textHeight) || 3.2;
          parts.push(
            `<text x="${X(g.textPos.x).toFixed(3)}" y="${Y(g.textPos.y).toFixed(3)}" font-family="Helvetica, Arial, sans-serif" font-size="${fs}" fill="${color}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${rot.toFixed(2)} ${X(g.textPos.x).toFixed(3)} ${Y(g.textPos.y).toFixed(3)})">${esc(g.text)}</text>`
          );
          break;
        }
      }
    }
  }

  parts.push(`</g></svg>`);
  return parts.join("\n");
}

/* ------------------------------------------------------------------ */
/* DXF                                                                 */
/* ------------------------------------------------------------------ */

const ACI = {
  "#e7eefb": 7, "#ffffff": 7, "#ffb020": 2, "#38bdf8": 4, "#34d399": 3,
  "#f472b6": 6, "#a78bfa": 5, "#fb923c": 30, "#94a3b8": 8, "#f87171": 1,
};

function aciOf(hex) {
  return ACI[(hex || "").toLowerCase()] ?? 7;
}

const TYPO = { "\u2014": "-", "\u2013": "-", "\u2019": "'", "\u2018": "'", "\u201C": '"', "\u201D": '"', "\u2026": "...", "\u00B0": "deg", "\u00D7": "x", "\u2192": "->" };

const ascii = (s) =>
  String(s)
    .replace(/[\u2014\u2013\u2019\u2018\u201C\u201D\u2026\u00B0\u00D7\u2192]/g, (c) => TYPO[c] ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?");

export function toDXF(doc) {
  const out = [];
  const w = (code, value) => out.push(String(code), String(value));

  w(0, "SECTION"); w(2, "HEADER");
  w(9, "$ACADVER"); w(1, "AC1009");
  w(9, "$INSUNITS"); w(70, doc.units === "m" ? 6 : doc.units === "cm" ? 5 : 4);
  w(0, "ENDSEC");

  w(0, "SECTION"); w(2, "TABLES");
  w(0, "TABLE"); w(2, "LAYER"); w(70, doc.layers.length);
  for (const l of doc.layers) {
    w(0, "LAYER"); w(2, ascii(l.name)); w(70, 0);
    w(62, aciOf(l.color));
    w(6, "CONTINUOUS");
  }
  w(0, "ENDTAB");
  w(0, "ENDSEC");

  w(0, "SECTION"); w(2, "ENTITIES");

  for (const e of flatten(doc)) {
    const layer = doc.getLayer(e.layer);
    if (!layer.visible) continue;
    const L = ascii(layer.name);
    const color = e.color || layer.color;

    switch (e.type) {
      case "line":
        w(0, "LINE"); w(8, L); w(62, aciOf(color));
        w(10, e.x1); w(20, e.y1); w(30, 0);
        w(11, e.x2); w(21, e.y2); w(31, 0);
        break;
      case "polyline": {
        w(0, "POLYLINE"); w(8, L); w(62, aciOf(color)); w(66, 1);
        w(10, 0); w(20, 0); w(30, 0); w(70, e.closed ? 1 : 0);
        for (const p of e.points) {
          w(0, "VERTEX"); w(8, L); w(10, p.x); w(20, p.y); w(30, 0);
        }
        w(0, "SEQEND"); w(8, L);
        break;
      }
      case "rect": {
        const pts = [
          { x: e.x, y: e.y }, { x: e.x + e.w, y: e.y },
          { x: e.x + e.w, y: e.y + e.h }, { x: e.x, y: e.y + e.h },
        ];
        w(0, "POLYLINE"); w(8, L); w(62, aciOf(color)); w(66, 1);
        w(10, 0); w(20, 0); w(30, 0); w(70, 1);
        for (const p of pts) { w(0, "VERTEX"); w(8, L); w(10, p.x); w(20, p.y); w(30, 0); }
        w(0, "SEQEND"); w(8, L);
        break;
      }
      case "circle":
        w(0, "CIRCLE"); w(8, L); w(62, aciOf(color));
        w(10, e.cx); w(20, e.cy); w(30, 0); w(40, e.r);
        break;
      case "arc":
        w(0, "ARC"); w(8, L); w(62, aciOf(color));
        w(10, e.cx); w(20, e.cy); w(30, 0); w(40, e.r);
        w(50, ((e.a0 * 180) / Math.PI + 360) % 360);
        w(51, ((e.a1 * 180) / Math.PI + 360) % 360);
        break;
      case "text":
        w(0, "TEXT"); w(8, L); w(62, aciOf(color));
        w(10, e.x); w(20, e.y); w(30, 0); w(40, e.height || 12);
        w(1, ascii(e.text || ""));
        w(50, (((e.rotation || 0) * 180) / Math.PI) % 360);
        break;
      case "hatch": {
        for (const [a, b] of hatchSegments(e.points, e.angle || 0, e.spacing || 5)) {
          w(0, "LINE"); w(8, L); w(62, aciOf(color));
          w(10, a.x); w(20, a.y); w(30, 0);
          w(11, b.x); w(21, b.y); w(31, 0);
        }
        break;
      }
      case "dim": {
        const g = dimGeometry(e, doc.dimStyle || {});
        for (const [a, b] of g.lines) {
          w(0, "LINE"); w(8, L); w(62, aciOf(color));
          w(10, a.x); w(20, a.y); w(30, 0);
          w(11, b.x); w(21, b.y); w(31, 0);
        }
        for (const arc of g.arcs || []) {
          w(0, "ARC"); w(8, L); w(62, aciOf(color));
          w(10, arc.c.x); w(20, arc.c.y); w(30, 0); w(40, arc.r);
          w(50, ((arc.a0 * 180) / Math.PI + 360) % 360);
          w(51, ((arc.a1 * 180) / Math.PI + 360) % 360);
        }
        w(0, "TEXT"); w(8, L); w(62, aciOf(color));
        w(10, g.textPos.x); w(20, g.textPos.y); w(30, 0);
        w(40, (doc.dimStyle && doc.dimStyle.textHeight) || 3.2);
        w(1, ascii(g.text));
        w(50, ((g.angle * 180) / Math.PI) % 360);
        break;
      }
    }
  }

  w(0, "ENDSEC");
  w(0, "EOF");
  return out.join("\r\n");
}

/* ------------------------------------------------------------------ */
/* Import DXF                                                          */
/* ------------------------------------------------------------------ */

export function parseDXF(text) {
  const lines = text.split(/\r\n|\r|\n/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim();
    if (!code) continue;
    pairs.push([code, lines[i + 1]]);
  }

  const entities = [];
  const layers = new Map();
  let i = 0;
  let inEntities = false;

  const num = (v) => {
    const n = parseFloat(v);
    return isFinite(n) ? n : 0;
  };

  while (i < pairs.length) {
    const [code, value] = pairs[i];
    if (code === "2" && value.trim() === "ENTITIES") { inEntities = true; i++; continue; }
    if (code === "0" && value.trim() === "ENDSEC") { inEntities = false; i++; continue; }
    if (!inEntities || code !== "0") { i++; continue; }

    const type = value.trim().toUpperCase();
    i++;
    const props = [];
    while (i < pairs.length && pairs[i][0] !== "0") {
      props.push(pairs[i]);
      i++;
    }

    const get = (c, dflt = "") => {
      const found = props.find((p) => p[0] === c);
      return found ? found[1] : dflt;
    };
    const getAll = (c) => props.filter((p) => p[0] === c).map((p) => p[1]);
    const layerName = (get("8", "0") || "0").trim();

    if (!layers.has(layerName)) layers.set(layerName, true);

    const base = { layerName };

    switch (type) {
      case "LINE":
        entities.push({ ...base, type: "line", x1: num(get("10")), y1: num(get("20")), x2: num(get("11")), y2: num(get("21")) });
        break;
      case "CIRCLE":
        entities.push({ ...base, type: "circle", cx: num(get("10")), cy: num(get("20")), r: Math.abs(num(get("40"))) });
        break;
      case "ARC":
        entities.push({
          ...base, type: "arc",
          cx: num(get("10")), cy: num(get("20")), r: Math.abs(num(get("40"))),
          a0: (num(get("50")) * Math.PI) / 180,
          a1: (num(get("51")) * Math.PI) / 180,
        });
        break;
      case "LWPOLYLINE": {
        const xs = getAll("10").map(num);
        const ys = getAll("20").map(num);
        const pts = xs.map((x, k) => ({ x, y: ys[k] ?? 0 }));
        const flags = parseInt(get("70", "0"), 10) || 0;
        if (pts.length >= 2) entities.push({ ...base, type: "polyline", points: pts, closed: (flags & 1) === 1 });
        break;
      }
      case "POLYLINE": {
        const flags = parseInt(get("70", "0"), 10) || 0;
        const pts = [];
        while (i < pairs.length && pairs[i][0] === "0" && pairs[i][1].trim().toUpperCase() === "VERTEX") {
          i++;
          const vprops = [];
          while (i < pairs.length && pairs[i][0] !== "0") { vprops.push(pairs[i]); i++; }
          const vg = (c) => {
            const f = vprops.find((p) => p[0] === c);
            return f ? num(f[1]) : 0;
          };
          pts.push({ x: vg("10"), y: vg("20") });
        }
        if (i < pairs.length && pairs[i][0] === "0" && pairs[i][1].trim().toUpperCase() === "SEQEND") {
          i++;
          while (i < pairs.length && pairs[i][0] !== "0") i++;
        }
        if (pts.length >= 2) entities.push({ ...base, type: "polyline", points: pts, closed: (flags & 1) === 1 });
        break;
      }
      case "TEXT":
      case "MTEXT": {
        const txt = (get("1") || "").replace(/\\P/g, " ");
        if (txt) {
          entities.push({
            ...base, type: "text",
            x: num(get("10")), y: num(get("20")),
            text: txt,
            height: Math.abs(num(get("40"))) || 12,
            rotation: (num(get("50")) * Math.PI) / 180,
          });
        }
        break;
      }
    }
  }

  return { entities, layerNames: [...layers.keys()] };
}

/* ------------------------------------------------------------------ */
/* PNG                                                                 */
/* ------------------------------------------------------------------ */

export async function toPNGBlob(doc, scale = 2) {
  const svg = toSVG(doc, { background: "#0b1220" });
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  try {
    const img = new Image();
    img.decoding = "sync";
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = () => rej(new Error("Rendu PNG impossible"));
      img.src = url;
    });

    const w = Math.max(1, Math.round((img.naturalWidth || 1200) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 800) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    return await new Promise((res) => canvas.toBlob((b) => res(b), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ------------------------------------------------------------------ */
/* PDF (impression vectorielle)                                        */
/* ------------------------------------------------------------------ */

export function printPDF(doc) {
  const svg = toSVG(doc, { background: "#ffffff" });
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<title>${esc(doc.name)} — VECTORA</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  html,body{margin:0;padding:0;background:#fff;}
  .sheet{display:flex;align-items:center;justify-content:center;height:100vh;}
  svg{max-width:100%;max-height:100%;}
  .hint{position:fixed;top:8px;left:50%;transform:translateX(-50%);font:12px system-ui;color:#666;}
  @media print{.hint{display:none;}}
</style></head><body>
<div class="hint">Choisissez « Enregistrer au format PDF » dans la boîte d'impression.</div>
<div class="sheet">${svg.replace(/stroke="#[0-9a-fA-F]{6}"/g, (m) => (m.toLowerCase() === 'stroke="#e7eefb"' ? 'stroke="#111111"' : m))}</div>
<script>window.onload=function(){setTimeout(function(){window.print();},350);};<\/script>
</body></html>`);
  win.document.close();
  return true;
}

export { safeName, formatNumber };
