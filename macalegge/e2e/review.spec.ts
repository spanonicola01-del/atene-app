// F02 playbook e F03 review.
import { expect, test, P } from "./fixtures";

test("F03-H1 review del contratto di esempio", async ({ page, axe }) => {
  await page.goto(`/p/${P}/review`);
  await axe("pagina review");
  await page.getByRole("button", { name: "Avvia", exact: true }).first().click();
  const dlg = page.getByRole("dialog", { name: "Scegli i documenti da controllare" });
  await expect(dlg.getByRole("button", { name: "Avvia la review" })).toBeDisabled();
  await axe("finestra documenti");
  await dlg.getByRole("checkbox", { name: /Contratto di locazione/ }).check();
  await dlg.getByRole("button", { name: "Avvia la review" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(4);
  await expect(page.locator("section", { hasText: "Assicurazione dell'immobile" }).getByText("Non trovato")).toBeVisible();
  await axe("esito review");
});

test("F03-K1 finestra documenti da tastiera: Esc chiude e il focus torna al pulsante", async ({ page }) => {
  await page.goto(`/p/${P}/review`);
  const open = page.getByRole("button", { name: "Avvia", exact: true }).first();
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("F02-N1 playbook vuoto: errori con la loro posizione", async ({ page, axe }) => {
  await page.goto("/templates/playbooks/new");
  await axe("editor playbook");
  await page.getByRole("button", { name: "Salva" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Da correggere" });
  await expect(alert).toContainText("Nome del playbook: Campo obbligatorio");
  await expect(alert).toContainText("Tema 1");
  await axe("editor playbook con errori");
});

test("F02-H1/E1 salva un playbook; una seconda scheda non sovrascrive", async ({ page, context }) => {
  await page.goto("/templates/playbooks/new");
  await page.getByLabel("Nome del playbook").fill("NDA e2e");
  await page.getByLabel("Tema 01").fill("Durata della riservatezza");
  const rules = page.getByPlaceholder("Una condizione verificabile");
  await rules.nth(0).fill("La riservatezza dura almeno tre anni.");
  await rules.nth(1).fill("La riservatezza dura meno di un anno.");
  await page.getByRole("button", { name: "Salva" }).click();
  await page.waitForURL(/\/templates\/playbooks\/[0-9a-f-]{36}/);
  const other = await context.newPage();
  await other.goto(page.url());
  await page.getByLabel("Nome del playbook").fill("NDA e2e (A)");
  await page.getByRole("button", { name: "Salva" }).click();
  await expect(page.getByText("Playbook salvato.")).toBeVisible();
  await other.getByLabel("Nome del playbook").fill("NDA e2e (B)");
  await other.getByRole("button", { name: "Salva" }).click();
  await expect(other.getByText(/modificato altrove/)).toBeVisible();
});
