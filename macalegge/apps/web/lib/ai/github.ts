// GitHub Models (piano gratuito, solo prove con documenti inventati). Si attiva con MACALEGGE_AI=github.
// Il token è aggiunto dal proxy dell'ambiente cloud; altrove si mette in GITHUB_MODELS_TOKEN.
import { AiQuotaExceeded, jsonProvider, type ChatJson } from "./json-provider";

const ENDPOINT = "https://models.github.ai/inference/chat/completions";
export const GITHUB_MODEL = process.env.MACALEGGE_GITHUB_MODEL ?? "openai/gpt-4.1";

const chat: ChatJson = async (system, user, maxTokens, schema) => {
  const r = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GITHUB_MODELS_TOKEN ?? "proxy-injected"}` },
    body: JSON.stringify({
      model: GITHUB_MODEL, max_tokens: maxTokens, response_format: { type: "json_schema", json_schema: { name: schema.name, schema: schema.schema, strict: true } },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (r.status === 429) throw new AiQuotaExceeded("quota gratuita di GitHub Models esaurita");
  if (!r.ok) throw new Error(`GitHub Models: HTTP ${r.status}`);
  const body = (await r.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
  const text = body?.choices?.[0]?.message?.content;
  if (!text) throw new Error("GitHub Models: risposta senza contenuto");
  return text;
};

export const github = jsonProvider(chat);
