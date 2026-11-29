import type { ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger";
const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-text-muted",
  accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "neutral", dashed, icon, children, className }: {
  tone?: Tone; dashed?: boolean; icon?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-pill px-2 text-xs", tones[tone],
      dashed && "border border-dashed border-border-input", className)}>
      {icon}
      {children}
    </span>
  );
}
