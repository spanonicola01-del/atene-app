// F01 domanda con fonti sui documenti della pratica (dati di prova: contratto di esempio già elaborato).
import { expect, onlyDocs, test, P } from "./fixtures";

test.beforeEach(async ({ page }) => { await onlyDocs(page); });

async function ask(page: import("@playwright/test").Page, q: string) {
  await page.getByLabel("Scrivi la tua domanda").fill(q);
  await page.getByRole("button", { name: "Invia" }).click();
  // la prima risposta porta la chat al suo indirizzo e la ricrea: si aspetta prima di cliccare le citazioni
  await page.waitForURL(/\/chat\/[0-9a-f-]{36}$/);
}

test("F01-H1 risposta citata e passaggio evidenziato nel documento", async ({ page, problems, axe }) => {
  await page.goto(`/p/${P}/chat`);
  await axe("chat vuota");
  await ask(page, "Con quale preavviso può recedere il conduttore?");
  const pill = page.getByRole("link", { name: /^Fonte 1:/ });
  await expect(pill).toBeVisible();
  await axe("chat con risposta");
  await pill.click();
  await expect(page.locator("mark#passage")).toContainText("preavviso di almeno sei mesi");
  await expect(page.locator("mark#passage")).toBeInViewport();
  await axe("documento con passaggio");
  expect(problems).toEqual([]);
});

test("F01-E1 doppio clic su Invia: una sola domanda", async ({ page }) => {
  await page.goto(`/p/${P}/chat`);
  await page.getByLabel("Scrivi la tua domanda").fill("deposito cauzionale");
  const send = page.getByRole("button", { name: "Invia" });
  await send.dblclick();
  await expect(page.getByRole("link", { name: /^Fonte 1:/ })).toBeVisible();
  await expect(page.getByText("deposito cauzionale", { exact: true })).toHaveCount(1);
});

test("F01-E2 accenti, emoji e testo lungo", async ({ page }) => {
  await page.goto(`/p/${P}/chat`);
  await ask(page, `Qual è la durata della locazione? 🙂 ${"Contesto della pratica. ".repeat(150)}`);
  await expect(page.locator("article").last()).toBeVisible();
});

test("F01-E3 la bozza della domanda resta dopo il ricaricamento", async ({ page }) => {
  await page.goto(`/p/${P}/chat`);
  await page.getByLabel("Scrivi la tua domanda").fill("domanda non ancora inviata");
  await page.reload();
  await expect(page.getByLabel("Scrivi la tua domanda")).toHaveValue("domanda non ancora inviata");
});

test("F01-N1 nessun risultato: avviso di risposta non fondata, nessuna citazione", async ({ page }) => {
  await page.goto(`/p/${P}/chat`);
  await ask(page, "brevetto europeo unitario");
  await expect(page.getByText(/non si basa su nessuna fonte/)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Fonte \d/ })).toHaveCount(0);
});

test("F01-K1 solo tastiera: domanda, citazione, documento", async ({ page }) => {
  await page.goto(`/p/${P}/chat`);
  const focusedIs = (fn: (el: Element | null) => boolean) => page.evaluate(`(${fn.toString()})(document.activeElement)`);
  for (let i = 0; i < 40 && !(await focusedIs((el) => el?.id === "composer")); i++) await page.keyboard.press("Tab");
  expect(await focusedIs((el) => el?.id === "composer"), "il composer si raggiunge con Tab").toBe(true);
  await page.keyboard.type("recesso del conduttore");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/chat\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("link", { name: /^Fonte 1:/ })).toBeVisible();
  await page.getByRole("link", { name: /^Fonte 1:/ }).focus();
  await expect(page.getByRole("link", { name: /^Fonte 1:/ })).toBeFocused();
  // il focus deve essere visibile (anello di focus)
  const outline = await page.getByRole("link", { name: /^Fonte 1:/ }).evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page.locator("mark#passage")).toBeVisible();
});
