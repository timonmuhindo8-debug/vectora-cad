#!/usr/bin/env node
/**
 * VECTORA — contrôle de cohérence des modules ES
 *
 * Vérifie, sans navigateur ni bundler :
 *   1. que chaque import relatif pointe vers un fichier existant ;
 *   2. que chaque symbole importé est réellement exporté par sa cible ;
 *   3. qu'aucun module n'est orphelin (importé nulle part et non point d'entrée).
 *
 * Sortie : code 1 si au moins une anomalie est détectée.
 */

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCAN_DIRS = ["public/js", "src"];
const ENTRY_POINTS = new Set(["public/js/app.js", "src/index.js"]);

function walk(dir, out = []) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return out;
  for (const name of readdirSync(abs)) {
    const rel = join(dir, name);
    const st = statSync(join(ROOT, rel));
    if (st.isDirectory()) walk(rel, out);
    else if (name.endsWith(".js") || name.endsWith(".mjs")) out.push(rel);
  }
  return out;
}

/** Extrait les noms exportés d'un module. */
function exportsOf(source) {
  const names = new Set();

  const declRe = /^export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;
  for (const m of source.matchAll(declRe)) names.add(m[1]);

  const listRe = /^export\s*\{([^}]+)\}/gm;
  for (const m of source.matchAll(listRe)) {
    for (const part of m[1].split(",")) {
      const cleaned = part.trim().split(/\s+as\s+/).pop();
      if (cleaned) names.add(cleaned.trim());
    }
  }

  if (/^export\s+default\b/m.test(source)) names.add("default");
  return names;
}

/** Extrait les imports relatifs d'un module. */
function importsOf(source) {
  const out = [];
  const re = /^import\s+(?:([\s\S]*?)\s+from\s+)?["']([^"']+)["']/gm;

  for (const m of source.matchAll(re)) {
    const clause = (m[1] || "").trim();
    const spec = m[2];
    if (!spec.startsWith(".")) continue;

    const named = [];
    const ns = /^\*\s+as\s+([A-Za-z_$][\w$]*)$/.exec(clause);
    const braces = /\{([^}]*)\}/.exec(clause);

    if (braces) {
      for (const part of braces[1].split(",")) {
        const name = part.trim().split(/\s+as\s+/)[0].trim();
        if (name) named.push(name);
      }
    }

    out.push({ spec, named, namespace: ns ? ns[1] : null, clause });
  }
  return out;
}

const files = SCAN_DIRS.flatMap((d) => walk(d));
const sources = new Map(files.map((f) => [f, readFileSync(join(ROOT, f), "utf8")]));
const exported = new Map([...sources].map(([f, s]) => [f, exportsOf(s)]));
const importedBy = new Map(files.map((f) => [f, new Set()]));

const errors = [];
const warnings = [];
let importCount = 0;
let symbolCount = 0;

for (const [file, source] of sources) {
  for (const imp of importsOf(source)) {
    importCount++;
    const target = relative(ROOT, resolve(ROOT, dirname(file), imp.spec)).replace(/\\/g, "/");

    if (!existsSync(join(ROOT, target))) {
      errors.push(`${file} → ${imp.spec} : fichier introuvable (${target})`);
      continue;
    }
    importedBy.get(target)?.add(file);

    const available = exported.get(target);
    if (!available) continue;

    for (const name of imp.named) {
      symbolCount++;
      if (!available.has(name)) {
        errors.push(`${file} → ${imp.spec} : « ${name} » n'est pas exporté par ${target}`);
      }
    }
  }
}

for (const file of files) {
  if (ENTRY_POINTS.has(file)) continue;
  if (importedBy.get(file)?.size === 0) {
    warnings.push(`${file} : module importé nulle part`);
  }
}

const line = (s) => `  ${s}`;
console.log("VECTORA — contrôle des modules ES");
console.log(`  fichiers analysés : ${files.length}`);
console.log(`  imports relatifs  : ${importCount}`);
console.log(`  symboles vérifiés : ${symbolCount}`);

if (warnings.length) {
  console.log(`\nAvertissements (${warnings.length}) :`);
  warnings.forEach((w) => console.log(line(w)));
}

if (errors.length) {
  console.error(`\nErreurs (${errors.length}) :`);
  errors.forEach((e) => console.error(line(e)));
  process.exit(1);
}

console.log("\nOK — tous les imports sont résolus et exportés.");
