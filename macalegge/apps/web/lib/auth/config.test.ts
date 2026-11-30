import { describe, expect, it } from "vitest";
import { authEnabled, isPublicPath, normalizeEmail, publicOrigin, safeNext } from "./config";

describe("accesso: configurazione", () => {
  it("si attiva solo con indirizzo e chiave pubblicabile di Supabase", () => {
    expect(authEnabled({})).toBe(false);
    expect(authEnabled({ SUPABASE_URL: "https://x.supabase.co" })).toBe(false);
    expect(authEnabled({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x" })).toBe(true);
  });
  it("pagine pubbliche: solo login e ritorno dal link", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/auth/confirm")).toBe(true);
    expect(isPublicPath("/p/demo/chat")).toBe(false);
    expect(isPublicPath("/api/chats")).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
  });
});

describe("accesso: ritorno dopo il link", () => {
  it("tiene i percorsi interni, con i parametri", () => {
    expect(safeNext("/p/demo/review?run=1")).toBe("/p/demo/review?run=1");
  });
  it("non manda mai su un altro sito", () => {
    for (const bad of ["https://esempio.it", "//esempio.it", "/\\esempio.it", "esempio.it", "javascript:alert(1)", "/a\r\nSet-Cookie: x"])
      expect(safeNext(bad)).toBe("/");
  });
  it("non rimanda al login né ai link già usati; vuoto = pagina iniziale", () => {
    expect(safeNext("/login?next=/x")).toBe("/");
    expect(safeNext("/auth/confirm?token_hash=x")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});

describe("accesso: email", () => {
  it("minuscole e senza spazi, come le confronta il database", () => {
    expect(normalizeEmail("  Avv.Rossi@Studio.IT ")).toBe("avv.rossi@studio.it");
  });
  it("rifiuta ciò che non è un indirizzo", () => {
    for (const bad of ["", "rossi", "rossi@", "@studio.it", "a b@studio.it", 42, null, "x".repeat(250) + "@a.it"])
      expect(normalizeEmail(bad)).toBeNull();
  });
});

describe("accesso: indirizzo pubblico per link e reindirizzamenti", () => {
  const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });
  it("dietro Render usa l'indirizzo pubblico, non localhost:10000", () => {
    expect(publicOrigin(h({ host: "localhost:10000", "x-forwarded-host": "atene-app.onrender.com", "x-forwarded-proto": "https" })))
      .toBe("https://atene-app.onrender.com");
  });
  it("in locale resta http://localhost", () => {
    expect(publicOrigin(h({ host: "localhost:3300" }))).toBe("http://localhost:3300");
  });
  it("SITE_URL vince sempre", () => {
    process.env.SITE_URL = "https://macalegge.esempio.it/";
    try { expect(publicOrigin(h({ host: "localhost:10000" }))).toBe("https://macalegge.esempio.it"); }
    finally { delete process.env.SITE_URL; }
  });
});
