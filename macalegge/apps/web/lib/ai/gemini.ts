// Google Gemini (API per sviluppatori). Si attiva con MACALEGGE_AI=gemini.
// Piano gratuito: solo documenti inventati (Google può usare i testi per migliorare i suoi prodotti).
// Nell'ambiente cloud la chiave è aggiunta dal proxy; altrove si mette in GEMINI_API_KEY.
import { AiRefusal } from "./claude";
import { AiQuotaExceeded, jsonProvider, type ChatJson } from "./json-provider";

export const GEMINI_MODEL = process.env.MACALEGGE_GEMINI_MODEL?.trim() || "gemini-3.5-flash";

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

/** Pura: testo della risposta di Gemini; un blocco per sicurezza diventa un rifiuto. */
export function geminiText(body: GeminiResponse | null): string {
  if (body?.promptFeedback?.blockReason) throw new AiRefusal(`richiesta bloccata (${body.promptFeedback.blockReason})`);
  const c = body?.candidates?.[0];
  if (c?.finishReason && ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "RECITATION"].includes(c.finishReason))
    throw new AiRefusal(`risposta bloccata (${c.finishReason})`);
  const text = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  if (!text.trim()) throw new Error("Gemini: risposta senza contenuto");
  return text;
}

const chat: ChatJson = async (system, user, maxTokens, schema) => {
  const headers: Record<string, string> = { "content-type": "application/json" };
  // senza chiave nell'ambiente non si manda l'intestazione: la aggiunge il proxy
  const key = process.env.GEMINI_API_KEY?.trim();
  if (key) headers["x-goog-api-key"] = key;
  const send = () => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
    method: "POST", headers,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema.schema, maxOutputTokens: maxTokens * 4 }, // il "ragionamento" conta nei token
    }),
    signal: AbortSignal.timeout(300_000), // il piano gratuito a volte impiega minuti
  });
  let r = await send();
  // 503 = modello sovraccarico, di solito per poco: un secondo tentativo dopo qualche secondo
  if (r.status === 503) { await new Promise((ok) => setTimeout(ok, 5_000)); r = await send(); }
  if (r.status === 503) throw new Error("Gemini sovraccarico, riprova tra poco");
  if (r.status === 429) throw new AiQuotaExceeded("quota di Gemini esaurita");
  if (!r.ok) throw new Error(`Gemini: HTTP ${r.status}`);
  return geminiText(await r.json().catch(() => null));
};

export const gemini = jsonProvider(chat);
