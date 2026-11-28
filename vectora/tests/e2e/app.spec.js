import { test, expect } from "@playwright/test";
import fs from "node:fs";

/**
 * VECTORA — tests de bout en bout
 * L'application expose `window.vectora` : les tests vérifient l'état réel du document,
 * pas seulement l'apparence.
 */

const state = (page) =>
  page.evaluate(() => ({
    entities: window.vectora.doc.entities.length,
    layers: window.vectora.doc.layers.length,
    selection: window.vectora.selection.size,
    tool: window.vectora.tools.name,
    blocks: Object.keys(window.vectora.doc.blocks).length,
  }));

async function drawLine(page, x1, y1, x2, y2) {
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.move(box.x + x1, box.y + y1);
  await page.mouse.down();
  await page.mouse.up();
  await page.mouse.move(box.x + x2, box.y + y2);
  await page.mouse.down();
  await page.mouse.up();
  await page.keyboard.press("Escape");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => !!window.vectora);
});

/* ---------------- 1. Chargement ---------------- */

test("chargement — interface complète", async ({ page }) => {
  await expect(page).toHaveTitle(/VECTORA/);
  await expect(page.locator("#canvas")).toBeVisible();
  await expect(page.locator("#toolbar")).toBeVisible();
  await expect(page.locator("#panel-layers")).toBeVisible();
  await expect(page.locator("#panel-props")).toBeVisible();
  await expect(page.locator("#cmd-input")).toBeVisible();

  const tools = await page.locator(".tool-btn").count();
  expect(tools).toBeGreaterThan(20);

  const menus = await page.locator(".menu-btn").count();
  expect(menus).toBe(5);
});

test("chargement — aucun message d'erreur console", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.reload();
  await page.waitForFunction(() => !!window.vectora);
  expect(errors).toEqual([]);
});

/* ---------------- 2. Outils de dessin ---------------- */

test("dessin — ligne", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);
  expect((await state(page)).entities).toBe(1);
});

test("dessin — rectangle", async ({ page }) => {
  await page.locator('[data-tool="rect"]').click();
  await drawLine(page, 300, 300, 500, 420);
  const s = await state(page);
  expect(s.entities).toBe(1);
  const e = await page.evaluate(() => window.vectora.doc.entities[0]);
  expect(e.type).toBe("rect");
  expect(Math.round(e.w)).toBeGreaterThan(100);
});

test("dessin — cercle", async ({ page }) => {
  await page.locator('[data-tool="circle"]').click();
  await drawLine(page, 400, 300, 480, 300);
  const e = await page.evaluate(() => window.vectora.doc.entities[0]);
  expect(e.type).toBe("circle");
  expect(e.r).toBeGreaterThan(50);
});

test("dessin — polyligne terminée par Entrée", async ({ page }) => {
  await page.locator('[data-tool="polyline"]').click();
  const box = await page.locator("#canvas").boundingBox();
  for (const [x, y] of [[300, 300], [400, 250], [500, 320]]) {
    await page.mouse.click(box.x + x, box.y + y);
  }
  await page.keyboard.press("Enter");
  const e = await page.evaluate(() => window.vectora.doc.entities[0]);
  expect(e.type).toBe("polyline");
  expect(e.points.length).toBe(3);
});

test("dessin — cote linéaire", async ({ page }) => {
  await page.locator('[data-tool="dim"]').click();
  const box = await page.locator("#canvas").boundingBox();
  for (const [x, y] of [[300, 400], [500, 400], [400, 460]]) {
    await page.mouse.click(box.x + x, box.y + y);
  }
  const e = await page.evaluate(() => window.vectora.doc.entities[0]);
  expect(e.type).toBe("dim");
  expect(e.dimType).toBe("linear");
});

/* ---------------- 3. Sélection et modification ---------------- */

test("sélection — clic sur un objet", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);

  await page.locator('[data-tool="select"]').click();
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 400, box.y + 300);
  expect((await state(page)).selection).toBe(1);
});

test("modification — déplacement par glisser", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);

  await page.locator('[data-tool="select"]').click();
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 400, box.y + 300);
  const before = await page.evaluate(() => window.vectora.doc.entities[0].y1);

  await page.mouse.move(box.x + 400, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 400, box.y + 380, { steps: 8 });
  await page.mouse.up();

  const after = await page.evaluate(() => window.vectora.doc.entities[0].y1);
  expect(after).not.toBe(before);
});

test("modification — annuler / rétablir", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);
  expect((await state(page)).entities).toBe(1);

  await page.keyboard.press("Control+z");
  expect((await state(page)).entities).toBe(0);

  await page.keyboard.press("Control+y");
  expect((await state(page)).entities).toBe(1);
});

test("modification — suppression", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);
  await page.locator('[data-tool="select"]').click();
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 400, box.y + 300);
  await page.keyboard.press("Delete");
  expect((await state(page)).entities).toBe(0);
});

/* ---------------- 4. Calques ---------------- */

test("calques — création et activation", async ({ page }) => {
  const before = (await state(page)).layers;
  await page.locator("#layer-add").click();
  expect((await state(page)).layers).toBe(before + 1);
});

test("calques — visibilité", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);

  const row = page.locator(".layer-row").first();
  await row.locator('[data-act="vis"]').click();
  const visible = await page.evaluate(() => window.vectora.doc.layers[0].visible);
  expect(visible).toBe(false);
});

test("calques — verrouillage empêche la sélection", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);

  await page.locator(".layer-row").first().locator('[data-act="lock"]').click();
  await page.locator('[data-tool="select"]').click();
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 400, box.y + 300);
  expect((await state(page)).selection).toBe(0);
});

/* ---------------- 5. Sauvegarde et restauration ---------------- */

test("sauvegarde — projet enregistré puis rechargé", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);

  await page.evaluate(() => {
    window.vectora.doc.name = "Projet E2E";
    window.vectora.projectId = "p-e2e";
    localStorage.setItem(
      "vectora.projects.v1",
      JSON.stringify({ "p-e2e": { id: "p-e2e", name: "Projet E2E", updated: Date.now(), data: window.vectora.doc.toJSON() } })
    );
  });

  await page.reload();
  await page.waitForFunction(() => !!window.vectora);
  await page.evaluate(() => window.vectora.openProjectModal());
  await page.locator('[data-open="p-e2e"]').click();

  expect((await state(page)).entities).toBe(1);
});

test("sauvegarde — récupération après fermeture inattendue", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);
  await page.evaluate(() => window.vectora.autosave());

  await page.reload();
  await page.waitForFunction(() => !!window.vectora);
  await expect(page.locator("#modal-root")).toBeVisible();
  await page.getByRole("button", { name: "Restaurer" }).click();
  expect((await state(page)).entities).toBe(1);
});

/* ---------------- 6. DXF ---------------- */

test("DXF — export puis réimport", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);
  await page.locator('[data-tool="circle"]').click();
  await drawLine(page, 400, 400, 460, 400);

  const roundTrip = await page.evaluate(async () => {
    const EX = await import("/js/exporters.js");
    const dxf = EX.toDXF(window.vectora.doc);
    const parsed = EX.parseDXF(dxf);
    return { hasHeader: dxf.includes("AC1009"), count: parsed.entities.length, types: parsed.entities.map((e) => e.type) };
  });

  expect(roundTrip.hasHeader).toBe(true);
  expect(roundTrip.count).toBe(2);
  expect(roundTrip.types).toContain("line");
  expect(roundTrip.types).toContain("circle");
});

test("PDF — export vectoriel natif", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);

  const info = await page.evaluate(async () => {
    const { buildPDF } = await import("/js/pdf.js");
    const { bytes, content } = buildPDF(window.vectora.doc, { pageSize: "A4", landscape: true });
    let head = "";
    for (let i = 0; i < 8; i++) head += String.fromCharCode(bytes[i]);
    return { head, size: bytes.length, hasOps: /\bm\b/.test(content) && /\bS\b/.test(content) };
  });

  expect(info.head).toBe("%PDF-1.4");
  expect(info.size).toBeGreaterThan(500);
  expect(info.hasOps).toBe(true);
});

/* ---------------- 7. Tactile (projet mobile) ---------------- */

test("tactile — dessin au doigt", async ({ page, isMobile }) => {
  test.skip(!isMobile, "test réservé aux profils tactiles");

  await page.locator('[data-tool="line"]').click();
  const box = await page.locator("#canvas").boundingBox();
  await page.touchscreen.tap(box.x + 120, box.y + 200);
  await page.touchscreen.tap(box.x + 260, box.y + 200);
  await page.keyboard.press("Escape");

  expect((await state(page)).entities).toBe(1);
});

test("tactile — panneaux en tiroirs", async ({ page, isMobile }) => {
  test.skip(!isMobile, "test réservé aux profils tactiles");

  await page.locator("#btn-toggle-left").click();
  await expect(page.locator("#panel-layers")).toHaveClass(/open/);
  await page.locator("#btn-toggle-right").click();
  await expect(page.locator("#panel-props")).toHaveClass(/open/);
});

/* ---------------- 8. Symboles ---------------- */

test("symboles — insertion depuis la bibliothèque", async ({ page }) => {
  await page.evaluate(() => window.vectora.symbolLibrary());
  await page.locator('[data-symbol="Porte 80"]').click();

  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 400, box.y + 300);

  const s = await state(page);
  expect(s.blocks).toBeGreaterThanOrEqual(1);
  expect(s.entities).toBe(1);
  const e = await page.evaluate(() => window.vectora.doc.entities[0]);
  expect(e.type).toBe("block");
  expect(e.name).toBe("Porte 80");
});

/* ---------------- 9. Cotations ---------------- */

async function placeDim(page, tool, points) {
  await page.locator(`[data-tool="${tool}"]`).click();
  const box = await page.locator("#canvas").boundingBox();
  for (const [x, y] of points) await page.mouse.click(box.x + x, box.y + y);
}

test("cotations — linéaire, alignée, angulaire", async ({ page }) => {
  await placeDim(page, "dim", [[300, 300], [500, 300], [400, 360]]);
  await placeDim(page, "dim-aligned", [[300, 400], [450, 480], [380, 440]]);
  await placeDim(page, "dim-angular", [[600, 300], [700, 300], [600, 400]]);

  const dims = await page.evaluate(() =>
    window.vectora.doc.entities.filter((e) => e.type === "dim").map((e) => e.dimType)
  );
  expect(dims).toEqual(["linear", "aligned", "angular"]);
});

test("cotations — rayon et diamètre sur un cercle", async ({ page }) => {
  await page.locator('[data-tool="circle"]').click();
  await drawLine(page, 400, 300, 480, 300);

  await page.locator('[data-tool="dim-radius"]').click();
  let box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 480, box.y + 300);

  await page.locator('[data-tool="dim-diameter"]').click();
  box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 400, box.y + 380);

  const dims = await page.evaluate(() =>
    window.vectora.doc.entities.filter((e) => e.type === "dim").map((e) => e.dimType)
  );
  expect(dims).toContain("radius");
  expect(dims).toContain("diameter");
});

/* ---------------- 10. Hachures et blocs ---------------- */

test("hachures — appliquées sur un rectangle fermé", async ({ page }) => {
  await page.locator('[data-tool="rect"]').click();
  await drawLine(page, 300, 300, 500, 420);

  await page.locator('[data-tool="hatch"]').click();
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 400, box.y + 360);

  const hatch = await page.evaluate(() => window.vectora.doc.entities.find((e) => e.type === "hatch"));
  expect(hatch).toBeTruthy();
  expect(hatch.points.length).toBe(4);
});

test("blocs — création puis décomposition", async ({ page }) => {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);

  await page.locator('[data-tool="select"]').click();
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 400, box.y + 300);

  await page.evaluate(() => {
    const app = window.vectora;
    const ids = [...app.selection];
    const ents = ids.map((id) => app.doc.get(id));
    app.doc.pushUndo();
    app.doc.blocks.Test = { name: "Test", entities: ents.map((e) => ({ ...e, x1: 0, y1: 0, x2: 200, y2: 0 })) };
    app.doc.remove(ids);
    app.doc.add({ type: "block", name: "Test", x: 300, y: 300, rotation: 0, scale: 1, layer: "L0" });
    app.selection.clear();
    app.afterChange();
  });

  expect((await state(page)).blocks).toBe(1);

  await page.evaluate(() => {
    const app = window.vectora;
    app.selection = new Set(app.doc.entities.map((e) => e.id));
    app.explodeSelection();
  });

  const types = await page.evaluate(() => window.vectora.doc.entities.map((e) => e.type));
  expect(types).not.toContain("block");
  expect(types).toContain("line");
});

/* ---------------- 11. Exports ---------------- */

async function drawSample(page) {
  await page.locator('[data-tool="line"]').click();
  await drawLine(page, 300, 300, 500, 300);
  await page.locator('[data-tool="circle"]').click();
  await drawLine(page, 400, 400, 460, 400);
}

test("export SVG — fichier valide", async ({ page }) => {
  await drawSample(page);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.evaluate(() => window.vectora.action("export-svg")),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.svg$/);
  const text = fs.readFileSync(await download.path(), "utf8");
  expect(text.startsWith("<svg")).toBe(true);
  expect(text.trimEnd().endsWith("</svg>")).toBe(true);
  expect(text).toContain("<circle");
});

test("export DXF — fichier R12 valide", async ({ page }) => {
  await drawSample(page);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.evaluate(() => window.vectora.action("export-dxf")),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.dxf$/);
  const text = fs.readFileSync(await download.path(), "utf8");
  expect(text).toContain("AC1009");
  expect(text).toContain("ENTITIES");
  expect(text.trimEnd().endsWith("EOF")).toBe(true);
});

test("export PDF — fichier vectoriel natif", async ({ page }) => {
  await drawSample(page);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.evaluate(() => window.vectora.exportPDF()),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const buf = fs.readFileSync(await download.path());
  expect(buf.subarray(0, 8).toString()).toBe("%PDF-1.4");
  expect(buf.toString("latin1")).toContain("%%EOF");
  expect(buf.toString("latin1")).toContain("/OCProperties");
});

test("export PNG — image générée", async ({ page }) => {
  await drawSample(page);
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 15_000 }),
    page.evaluate(() => window.vectora.exportPNG()),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  const buf = fs.readFileSync(await download.path());
  expect(buf.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  expect(buf.length).toBeGreaterThan(1000);
});

/* ---------------- 12. Robustesse ---------------- */

test("robustesse — aucune erreur JS pendant un scénario complet", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await drawSample(page);
  await page.locator('[data-tool="select"]').click();
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.click(box.x + 400, box.y + 300);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+y");
  await page.evaluate(() => window.vectora.setTheme("light"));
  await page.evaluate(() => window.vectora.setTheme("dark"));
  await page.evaluate(() => window.vectora.fitView());

  expect(errors).toEqual([]);
});
