// Fonti pubbliche. L'indice della giurisprudenza deve esistere (scripts/sync-caselaw.ts); la normativa richiede la rete.
import fs from "node:fs";
import path from "node:path";
import { expect, test, P } from "./fixtures";

const hasIndex = fs.existsSync(path.join(__dirname, ".data", "caselaw.db"));

test("giurisprudenza: la Corte costituzionale è citata con link alla scheda ufficiale", async ({ page, axe }) => {
  test.skip(!hasIndex, "indice della giurisprudenza assente: lanciare scripts/sync-caselaw.ts");
  await page.addInitScript(() => localStorage.setItem("macalegge:sources", JSON.stringify(["corte_costituzionale"])));
  await page.goto(`/p/${P}/chat`);
  await page.getByLabel("Scrivi la tua domanda").fill("licenziamento disciplinare e reintegrazione");
  await page.getByRole("button", { name: "Invia" }).click();
  const pill = page.getByRole("link", { name: /^Fonte 1: Corte cost\./ });
  await expect(pill).toHaveAttribute("href", /^https:\/\/www\.cortecostituzionale\.it\/scheda-pronuncia\/\d{4}\/\d+$/);
  await expect(pill).toHaveAttribute("target", "_blank");
  await axe("chat con giurisprudenza");
});

test("normativa: articolo vigente con link URN Normattiva", async ({ page }) => {
  test.skip(process.env.E2E_OFFLINE === "1", "senza rete");
  await page.addInitScript(() => localStorage.setItem("macalegge:sources", JSON.stringify(["normativa"])));
  await page.goto(`/p/${P}/chat`);
  await page.getByLabel("Scrivi la tua domanda").fill("art. 1571 c.c.");
  await page.getByRole("button", { name: "Invia" }).click();
  const pill = page.getByRole("link", { name: /^Fonte 1: art\. 1571 c\.c\./ });
  await expect(pill).toHaveAttribute("href", /urn:nir:stato:regio\.decreto:1942-03-16;262:2~art1571$/);
});

const hasArticles = (() => {
  try {
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
    const db = new DatabaseSync(path.join(__dirname, ".data", "caselaw.db"), { readOnly: true });
    return Number((db.prepare("select count(*) as n from law_articles").get() as { n: number }).n) > 0;
  } catch { return false; }
})();

test("codici: domanda per argomento, senza riferimento, cita l'articolo vigente del codice civile", async ({ page }) => {
  test.skip(!hasArticles, "articoli dei codici assenti: lanciare scripts/sync-caselaw.ts --sources codici");
  await page.addInitScript(() => localStorage.setItem("macalegge:sources", JSON.stringify(["normativa"])));
  await page.goto(`/p/${P}/chat`);
  await page.getByLabel("Scrivi la tua domanda").fill("quali sono gli obblighi del locatore?");
  await page.getByRole("button", { name: "Invia" }).click();
  const pill = page.getByRole("link", { name: /^Fonte \d: art\. 1575 c\.c\./ });
  await expect(pill).toHaveAttribute("href", /urn:nir:stato:regio\.decreto:1942-03-16;262:2~art1575$/);
});

test("codici: la domanda sulla truffa cita l'art. 640 c.p. con link a Normattiva", async ({ page }) => {
  test.skip(!hasArticles, "articoli dei codici assenti: lanciare scripts/sync-caselaw.ts --sources codici");
  await page.addInitScript(() => localStorage.setItem("macalegge:sources", JSON.stringify(["normativa"])));
  await page.goto(`/p/${P}/chat`);
  await page.getByLabel("Scrivi la tua domanda").fill("quando si configura il reato di truffa?");
  await page.getByRole("button", { name: "Invia" }).click();
  await expect(page.getByRole("link", { name: /^Fonte \d: art\. 640 c\.p\. \(Truffa\)/ })).toHaveAttribute("href", /regio\.decreto:1930-10-19;1398:1~art640$/);
});
