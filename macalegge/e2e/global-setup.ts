// Dati di prova puliti a ogni esecuzione: contratto e playbook di esempio; indice della giurisprudenza collegato se c'è.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export default function globalSetup() {
  const data = path.join(__dirname, ".data");
  fs.rmSync(data, { recursive: true, force: true });
  fs.mkdirSync(data, { recursive: true });
  const index = path.join(__dirname, "..", "apps", "web", ".data", "caselaw.db");
  if (fs.existsSync(index)) fs.symlinkSync(index, path.join(data, "caselaw.db"));
  // su Postgres l'archivio sta nel database: si copiano le pronunce della Corte costituzionale (bastano alle prove)
  if (fs.existsSync(index) && process.env.DATABASE_URL) {
    execFileSync("npx", ["tsx", "scripts/caselaw-to-db.ts", "--courts", "corte_costituzionale", "--file", index],
      { cwd: path.join(__dirname, "..", "apps", "web"), env: process.env, stdio: "inherit" });
  }
  execFileSync("npx", ["tsx", "scripts/seed.ts"], {
    cwd: path.join(__dirname, "..", "apps", "web"),
    env: { ...process.env, MACALEGGE_DATA_DIR: data }, stdio: "inherit",
  });
}
