// Schermate restanti, errori e validazione delle API.
import { expect, test, P } from "./fixtures";

for (const [path, label] of [["/home", "home"], ["/templates", "modelli"], ["/login", "accesso"], ["/design", "componenti"], ["/search", "cerca"], ["/settings", "impostazioni"], ["/novita", "novità"]] as const) {
  test(`accessibilità: ${label}`, async ({ page, axe }) => {
    await page.goto(path);
    await axe(label);
  });
}

test("pratica o documento inesistenti: 404", async ({ page }) => {
  expect((await page.goto("/p/non-esiste/chat"))?.status()).toBe(404);
  expect((await page.goto(`/p/${P}/documents/00000000-0000-0000-0000-000000000000`))?.status()).toBe(404);
  expect((await page.goto(`/p/${P}/documents/..%2F..%2Fetc%2Fpasswd`))?.status()).toBe(404);
});

test("API: input non valido rifiutato con 400", async ({ request }) => {
  expect((await request.post("/api/chats", { data: {} })).status()).toBe(400);
  const chat = await (await request.post("/api/chats", { data: { projectId: P } })).json();
  expect((await request.post(`/api/chats/${chat.id}/messages`, { data: { content: "x", idempotencyKey: "non-uuid" } })).status()).toBe(400);
  expect((await request.post(`/api/chats/${chat.id}/messages`, { data: { content: "", idempotencyKey: crypto.randomUUID() } })).status()).toBe(400);
  expect((await request.post(`/api/chats/${chat.id}/messages`, { data: { content: "x", idempotencyKey: crypto.randomUUID(), sources: ["tutto"] } })).status()).toBe(400);
  expect((await request.post("/api/reviews", { data: { projectId: P, playbookId: "x", documentIds: [] } })).status()).toBe(400);
  expect((await request.put("/api/drafts/x", { data: { html: "<p>x</p>" } })).status()).toBe(400);
});

test("stessa chiave di idempotenza: una sola domanda salvata", async ({ request }) => {
  const chat = await (await request.post("/api/chats", { data: { projectId: P } })).json();
  const body = { content: "canone annuo", idempotencyKey: crypto.randomUUID(), sources: ["docs"] };
  const a = await (await request.post(`/api/chats/${chat.id}/messages`, { data: body })).json();
  const b = await (await request.post(`/api/chats/${chat.id}/messages`, { data: body })).json();
  expect(b.user.id).toBe(a.user.id);
  expect((await (await request.get(`/api/chats/${chat.id}/messages`)).json())).toHaveLength(2);
});

test("novità: sezioni delle fonti pubbliche e indicazione della fonte, anche se la Gazzetta non risponde", async ({ page }) => {
  await page.goto("/novita");
  await expect(page.getByRole("heading", { level: 1, name: "Novità" })).toBeVisible();
  for (const h of ["Leggi e decreti", "Corte costituzionale", "Unione europea", "Giustizia amministrativa"])
    await expect(page.getByRole("heading", { level: 2, name: h })).toBeVisible();
  await expect(page.getByText(/non sono autentici e sono gratuiti/)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navigazione principale" }).getByRole("link", { name: "Novità" })).toHaveAttribute("aria-current", "page");
});
