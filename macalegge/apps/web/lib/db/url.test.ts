import { describe, expect, it } from "vitest";
import { resolveDatabaseUrl } from "./index";

const TPL = "postgresql://postgres.abc:[YOUR-DATABASE-PASSWORD]@aws-1-eu-west-1.pooler.supabase.com:6543/postgres";

describe("indirizzo del database", () => {
  it("inserisce la password al posto del segnaposto di Supabase", () => {
    expect(resolveDatabaseUrl(TPL, "Abc123"))
      .toBe("postgresql://postgres.abc:Abc123@aws-1-eu-west-1.pooler.supabase.com:6543/postgres");
    expect(resolveDatabaseUrl(TPL.replace("DATABASE-", ""), "Abc123")).toContain(":Abc123@aws-1-");
  });
  it("codifica i simboli della password e toglie gli spazi ai bordi", () => {
    expect(resolveDatabaseUrl(`  ${TPL} `, " p@ss:w/rd# ")).toContain(":p%40ss%3Aw%2Frd%23@aws-1-");
  });
  it("senza DATABASE_PASSWORD o senza segnaposto lascia la riga com'è", () => {
    expect(resolveDatabaseUrl(TPL, undefined)).toBe(TPL);
    const full = "postgresql://postgres.abc:pw@aws-1-eu-west-1.pooler.supabase.com:6543/postgres";
    expect(resolveDatabaseUrl(full, "altra")).toBe(full);
    expect(resolveDatabaseUrl(undefined, "x")).toBe("");
  });
});
