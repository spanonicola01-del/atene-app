// Playbook e Review. Nomi di campo come in schema.sql; qui l'albero è annidato perché il livello dati è di prova.
// La validazione è la stessa per la route API e per il modulo dell'editor.
import { z } from "zod";
import type { PositionKind, RiskLevel, RuleOutcome } from "@macalegge/shared";
import type { Citation } from "./store";

const id = z.string().min(1).max(64);
const text = (max: number) => z.string().trim().min(1, "Campo obbligatorio").max(max);

export const RuleSchema = z.object({ id, text: text(2000) });
export const PositionSchema = z.object({
  id,
  kind: z.enum(["starting", "fallback", "not_acceptable"]),
  ideal_language: z.string().trim().max(4000).nullable(),
  rules: z.array(RuleSchema).min(1, "Ogni posizione ha almeno una regola"),
});
export const TopicSchema = z
  .object({ id, name: text(200), positions: z.array(PositionSchema) })
  .superRefine((t, ctx) => {
    const count = (k: PositionKind) => t.positions.filter((p) => p.kind === k).length;
    if (count("starting") !== 1) ctx.addIssue({ code: "custom", message: "Serve esattamente una posizione di partenza" });
    if (count("not_acceptable") !== 1) ctx.addIssue({ code: "custom", message: "Serve esattamente una posizione non accettabile" });
    if (t.positions.some((p) => p.kind === "not_acceptable" && p.ideal_language))
      ctx.addIssue({ code: "custom", message: "La posizione non accettabile non ha testo ideale" });
  });
export const PlaybookInput = z.object({
  name: text(200),
  description: z.string().trim().max(2000).nullable(),
  practice_area: z.string().trim().max(120).nullable(),
  topics: z.array(TopicSchema).max(40),
});

export type PlaybookInputT = z.infer<typeof PlaybookInput>;
export type Topic = z.infer<typeof TopicSchema>;
export type Position = z.infer<typeof PositionSchema>;
export type Rule = z.infer<typeof RuleSchema>;
export interface Playbook extends PlaybookInputT { id: string; created_at: string; updated_at: string }

export interface RuleResult {
  rule_id: string;
  position_id: string;
  outcome: RuleOutcome;
  reasoning: string;
  citations: Citation[];
}
export interface TopicResult {
  topic_id: string;
  risk: RiskLevel;
  reasoning: string;
  nothing_found: boolean;
  rules: RuleResult[];
}
export interface ReviewRun {
  id: string;
  project_id: string;
  playbook_id: string;
  playbook_snapshot: Playbook; // gli esiti non cambiano se il playbook viene modificato dopo
  document_ids: string[];
  status: "pending" | "running" | "done" | "failed";
  judge: "extractive" | "claude" | "gemini" | "github";
  error: string | null;
  results: TopicResult[];
  created_at: string;
  finished_at: string | null;
}

export const KIND_LABEL: Record<PositionKind, string> = {
  starting: "Posizione di partenza",
  fallback: "Posizione di ripiego",
  not_acceptable: "Posizione non accettabile",
};
