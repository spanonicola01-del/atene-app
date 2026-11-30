// Ogni test fallisce se la pagina scrive errori in console o riceve risposte 5xx; `axe` controlla l'accessibilità.
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";

export const test = base.extend<{ problems: string[]; axe: (label: string) => Promise<void> }>({
  problems: async ({ page }, use) => {
    const problems: string[] = [];
    const allowed = /status of (409|423)/; // conflitti provocati apposta nei test
    page.on("console", (m) => { if (m.type() === "error" && !allowed.test(m.text())) problems.push(`console: ${m.text()}`); });
    page.on("response", (r) => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`); });
    page.on("pageerror", (e) => problems.push(`errore di pagina: ${e.message}`));
    await use(problems);
    expect(problems, "errori in console o risposte 5xx").toEqual([]);
  },
  axe: async ({ page }, use) => {
    await use(async (label: string) => {
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${label}: ${v.id} (${v.impact}) - ${v.help} - ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`),
        `violazioni di accessibilità gravi su ${label}`).toEqual([]);
    });
  },
});
export { expect };

/** Fonti della chat limitate ai documenti della pratica, così il test non dipende dall'indice o dalla rete. */
export async function onlyDocs(page: Page) {
  await page.addInitScript(() => { try { localStorage.setItem("macalegge:sources", JSON.stringify(["docs"])); } catch {} });
}

/** Pratica su cui girano i test: "demo" nel file di prova, la pratica creata da scripts/with-db.sh con il database. */
export const P = process.env.E2E_PROJECT ?? "demo";
