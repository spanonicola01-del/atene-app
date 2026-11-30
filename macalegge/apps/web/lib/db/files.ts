// Dove stanno i file caricati: su disco (prove e database locale) oppure nella cartella privata "documents"
// di Supabase Storage. Al bucket accede solo il server con la chiave segreta, dopo che le regole del database
// hanno confermato che la persona può vedere quel documento.
import fs from "node:fs";
import path from "node:path";

export interface FileStore {
  readonly kind: "disk" | "supabase";
  put(key: string, bytes: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

export const dataRoot = () => process.env.MACALEGGE_DATA_DIR ?? path.join(process.cwd(), ".data");
export const uploadsDir = () => path.join(dataRoot(), "uploads");

/** Chiave relativa (progetto/documento) dentro la cartella dei caricamenti; i file JSON vecchi hanno il percorso intero.
 *  Il percorso si compone con join di un array: con path.join/resolve la build di Next includerebbe tutto il progetto. */
function diskPath(key: string) {
  if (path.isAbsolute(key)) return key;
  if (key.split(/[\\/]/).some((part) => part === ".." || part === "")) throw new Error("percorso del file non valido");
  return [uploadsDir(), ...key.split("/")].join(path.sep);
}

export const diskFiles: FileStore = {
  kind: "disk",
  async put(key, bytes) {
    const p = diskPath(key);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, bytes);
  },
  async get(key) { return fs.readFileSync(diskPath(key)); },
  async remove(key) { fs.rmSync(diskPath(key), { force: true }); },
};

const BUCKET = "documents";

function supabaseFiles(): FileStore {
  const client = async () => (await import("../auth/server")).supabaseService().storage.from(BUCKET);
  return {
    kind: "supabase",
    async put(key, bytes, mime) {
      const { error } = await (await client()).upload(key, bytes, { contentType: mime, upsert: false });
      if (error) throw new Error(`archivio file: caricamento non riuscito (${error.message})`);
    },
    async get(key) {
      const { data, error } = await (await client()).download(key);
      if (error || !data) throw new Error(`archivio file: lettura non riuscita (${error?.message ?? "vuoto"})`);
      return Buffer.from(await data.arrayBuffer());
    },
    async remove(key) { await (await client()).remove([key]); },
  };
}

/** Supabase Storage se l'app usa il database di Supabase e ha la chiave segreta; altrimenti il disco. */
export function fileStore(databaseIsLocal: boolean): FileStore {
  if (!databaseIsLocal && process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY) return supabaseFiles();
  return diskFiles;
}
