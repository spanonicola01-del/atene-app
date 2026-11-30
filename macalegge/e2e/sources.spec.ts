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
