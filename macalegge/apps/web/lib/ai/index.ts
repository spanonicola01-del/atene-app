// Sceglie il servizio AI: Claude se c'è ANTHROPIC_API_KEY; GitHub Models (gratuito, solo prove) con MACALEGGE_AI=github;
// altrimenti modalità di prova senza AI. Le route usano solo questo modulo.
import { AiRefusal, aiAnswer, aiJudgeRule, aiRewrite, type AiAnswerPart, type AiSource } from "./claude";
import { AiQuotaExceeded, githubAnswer, githubJudgeRule, githubRewrite } from "./github";

export { AiRefusal, AiQuotaExceeded };
export type Provider = "claude" | "github";

export function aiProvider(env: Record<string, string | undefined> = process.env): Provider | null {
  if (env.ANTHROPIC_API_KEY) return "claude";
  if (env.MACALEGGE_AI === "github") return "github";
  return null;
}
export const aiEnabled = () => aiProvider() !== null;
export const PROVIDER_LABEL: Record<Provider, string> = { claude: "Claude", github: "GitHub Models" };
export const providerLabel = () => { const p = aiProvider(); return p ? PROVIDER_LABEL[p] : "AI"; };

/** Risposta con citazioni. `note` spiega i limiti (citazioni scartate perché non trovate nelle fonti). */
export async function answer(question: string, sources: AiSource[]): Promise<{ parts: AiAnswerPart[]; note: string | null }> {
  if (aiProvider() === "github") {
    const { parts, dropped } = await githubAnswer(question, sources);
    return { parts, note: dropped
      ? `${dropped} ${dropped === 1 ? "citazione scartata" : "citazioni scartate"}: il testo citato non si trova nella fonte indicata`
      : null };
  }
  return { parts: await aiAnswer(question, sources), note: null };
}

export const judgeRule: typeof aiJudgeRule = (input) => (aiProvider() === "github" ? githubJudgeRule(input) : aiJudgeRule(input));
export const rewrite: typeof aiRewrite = (input) => (aiProvider() === "github" ? githubRewrite(input) : aiRewrite(input));

/** Messaggio per l'utente quando il servizio AI fallisce. */
export function aiErrorMessage(e: unknown): string {
  const who = providerLabel();
  if (e instanceof AiQuotaExceeded) return "Quota gratuita di GitHub Models esaurita per oggi";
  if (e instanceof AiRefusal) return `${who} ha rifiutato la richiesta`;
  return `${who} non disponibile`;
}
