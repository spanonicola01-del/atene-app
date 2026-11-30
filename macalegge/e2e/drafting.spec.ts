// F05 stesura.
import { expect, test, P } from "./fixtures";

test("F05-H1 bozza: scrittura, salvataggio, versioni, ripristino, download", async ({ page, axe }) => {
  await page.goto(`/p/${P}/drafting`);
  await axe("pagina stesura");
  await page.getByRole("button", { name: "Nuova bozza" }).click();
  await page.getByRole("button", { name: /Bozza vuota/ }).click();
  await page.waitForURL(/\/drafting\/[0-9a-f-]{36}$/);
  const doc = page.getByRole("textbox", { name: "Testo della bozza" });
  await expect(doc).toHaveAttribute("contenteditable", "true");
  await doc.click();
  await page.getByRole("button", { name: "Titolo 1" }).click();
  await page.keyboard.type("Atto di citazione e2e");
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status").filter({ hasText: /^Salvato$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Atto di citazione e2e" })).toBeVisible();
  await axe("editor");
  await page.getByRole("button", { name: "Ripristina la versione 1" }).click();
  await expect(page.getByText(/Ripristinata la versione 1/)).toBeVisible();
  await expect(doc).toHaveText("");
  const res = await page.request.get(page.url().replace(new RegExp(`/p/${P}/drafting/`), "/api/drafts/") + "/docx");
  expect(res.status()).toBe(200);
  expect((await res.body()).subarray(0, 2).toString()).toBe("PK");
});

test("F05-E1 seconda scheda in sola lettura", async ({ page, context }) => {
  await page.goto(`/p/${P}/drafting`);
  await page.getByRole("button", { name: "Nuova bozza" }).click();
  await page.getByRole("button", { name: /Bozza vuota/ }).click();
  await page.waitForURL(/\/drafting\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("textbox", { name: "Testo della bozza" })).toHaveAttribute("contenteditable", "true");
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByText(/sta modificando questa bozza/)).toBeVisible();
  await expect(other.getByRole("textbox", { name: "Testo della bozza" })).toHaveAttribute("contenteditable", "false");
});
