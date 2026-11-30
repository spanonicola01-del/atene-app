// Telefono (Pixel 7): menu, chat, fonti, accessibilità.
import { expect, onlyDocs, test, P } from "./fixtures";

test("telefono: menu a cassetto, domanda, fonti a tutto schermo, niente scroll orizzontale", async ({ page, axe }) => {
  await onlyDocs(page);
  await page.goto(`/p/${P}/chat`);
  await axe("chat su telefono");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Apri il menu" }).click();
  await expect(page.getByRole("link", { name: "File di progetto" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Scrivi la tua domanda").fill("deposito cauzionale");
  await page.getByRole("button", { name: "Invia" }).click();
  await expect(page.getByRole("link", { name: /^Fonte 1:/ })).toBeVisible();
  await page.getByRole("button", { name: /fonti$/ }).click();
  await expect(page.getByRole("complementary", { name: "Elenco delle fonti" })).toBeInViewport();
});

test("telefono: pannello delle fonti dentro lo schermo", async ({ page }) => {
  await page.goto(`/p/${P}/chat`);
  await page.getByRole("button", { name: /^Fonti/ }).click();
  const box = await page.getByText("Dove cercare").locator("..").boundingBox();
  const width = page.viewportSize()!.width;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
});
