// F07 file della pratica.
import { expect, test, P } from "./fixtures";

const file = (name: string, mimeType: string, text: string) => ({ name, mimeType, buffer: Buffer.from(text) });

test("F07-H1 carica un file di testo: diventa pronto", async ({ page, axe }) => {
  await page.goto(`/p/${P}/files`);
  await axe("file di progetto");
  await page.locator("#upload").setInputFiles(file("memoria e2e.txt", "text/plain", "Memoria difensiva.\n\nIl termine per il deposito è di venti giorni."));
  await expect(page.getByRole("status")).toContainText("caricato");
  await expect(page.getByRole("listitem").filter({ hasText: "memoria e2e.txt" }).getByText("Pronto")).toBeVisible();
});

test("F07-N1 formato non supportato: messaggio chiaro, niente caricato", async ({ page }) => {
  await page.goto(`/p/${P}/files`);
  await page.locator("#upload").setInputFiles(file("foto.png", "image/png", "x"));
  await expect(page.getByRole("status")).toContainText("Formato non supportato");
  await expect(page.getByText("foto.png", { exact: true })).toHaveCount(0);
});

test("F07-N2 file vuoto: rifiutato", async ({ page }) => {
  await page.goto(`/p/${P}/files`);
  await page.locator("#upload").setInputFiles(file("vuoto.txt", "text/plain", ""));
  await expect(page.getByRole("status")).toContainText("vuoto");
});
