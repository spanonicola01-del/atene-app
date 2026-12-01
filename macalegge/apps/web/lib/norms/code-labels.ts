// Nomi e sigle dei codici nell'archivio. Puro: lo usano anche le pagine nel browser.
export const CODE_KEYS = ["cost", "preleggi", "cc", "cpc", "cp", "cpp", "cpa", "contratti", "consumo", "privacy", "gdpr"] as const;
export type CodeKey = (typeof CODE_KEYS)[number];

export const CODE_LABELS: Record<CodeKey, { name: string; short: string }> = {
  cost: { name: "Costituzione", short: "Cost." },
  preleggi: { name: "Disposizioni sulla legge in generale", short: "disp. prel. c.c." },
  cc: { name: "Codice civile", short: "c.c." },
  cpc: { name: "Codice di procedura civile", short: "c.p.c." },
  cp: { name: "Codice penale", short: "c.p." },
  cpp: { name: "Codice di procedura penale", short: "c.p.p." },
  cpa: { name: "Codice del processo amministrativo", short: "c.p.a." },
  contratti: { name: "Codice dei contratti pubblici", short: "d.lgs. 36/2023" },
  consumo: { name: "Codice del consumo", short: "cod. consumo" },
  privacy: { name: "Codice della privacy", short: "cod. privacy" },
  gdpr: { name: "GDPR (regolamento UE 2016/679)", short: "GDPR" },
};

export const emptyCounts = () => Object.fromEntries(CODE_KEYS.map((k) => [k, 0])) as Record<CodeKey, number>;
