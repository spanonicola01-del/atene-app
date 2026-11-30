// Sceglie il servizio AI: Claude se c'è ANTHROPIC_API_KEY; per le prove con documenti inventati
// MACALEGGE_AI=gemini oppure MACALEGGE_AI=github; altrimenti modalità di prova senza AI. Le route usano solo questo modulo.
import { AiRefusal, aiAnswer, aiJudgeRule, aiRewrite, type AiAnswerPart, type AiSource } from "./claude";
import { gemini } from "./gemini";
import { github } from "./github";
import { AiQuotaExceeded } from "./json-provider";

export { AiRefusal, AiQuotaExceeded };
export type Provider = "claude" | "gemini" | "github";

export function aiProvider(env: Record<string, string | undefined> = process.env): Provider | null {
  // spazi, "a capo" e maiuscole nei valori si ignorano (le caselle dei pannelli li aggiungono facilmente)
  if (env.ANTHROPIC_API_KEY?.trim()) return "claude";
  const choice = env.MACALEGGE_AI?.trim().toLowerCase();
  if (choice === "gemini" || choice === "github") return choice;
  return null;
}
let announced = false;
/** Scrive una volta nel log quale servizio AI è attivo (utile per capire le impostazioni online). */
function announce(p: Provider | null) {
  if (announced || process.env.NODE_ENV === "test") return;
  announced = true;
  console.log("servizio AI:", p ?? "nessuno (modalità di prova)", process.env.MACALEGGE_AI && !p ? `· MACALEGGE_AI="${process.env.MACALEGGE_AI}" non riconosciuto` : "");
}
export const aiEnabled = () => { const p = aiProvider(); announce(p); return p !== null; };
export const PROVIDER_LABEL: Record<Provider, string> = { claude: "Claude", gemini: "Gemini", github: "GitHub Models" };
export const providerLabel = () => { const p = aiProvider(); return p ? PROVIDER_LABEL[p] : "AI"; };
const other = () => { const p = aiProvider(); return p === "gemini" ? gemini : p === "github" ? github : null; };

/** Risposta con citazioni. `note` spiega i limiti (citazioni scartate perché non trovate nelle fonti). */
export async function answer(question: string, sources: AiSource[]): Promise<{ parts: AiAnswerPart[]; note: string | null }> {
  const p = other();
  if (!p) return { parts: await aiAnswer(question, sources), note: null };
  const { parts, dropped } = await p.answer(question, sources);
  return { parts, note: dropped
    ? `${dropped} ${dropped === 1 ? "citazione scartata" : "citazioni scartate"}: il testo citato non si trova nella fonte indicata`
    : null };
}

export const judgeRule: typeof aiJudgeRule = (input) => other()?.judgeRule(input) ?? aiJudgeRule(input);
export const rewrite: typeof aiRewrite = (input) => other()?.rewrite(input) ?? aiRewrite(input);

/** Messaggio per l'utente quando il servizio AI fallisce. */
export function aiErrorMessage(e: unknown): string {
  const who = providerLabel();
  if (e instanceof AiQuotaExceeded) return `Quota di ${who} esaurita per ora`;
  if (e instanceof AiRefusal) return `${who} ha rifiutato la richiesta`;
  return `${who} non disponibile`;
}
