import { forwardRef, useId, type InputHTMLAttributes } from "react";
import { cn } from "./cn";

export const Field = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }>(
  function Field({ label, error, className, id, ...rest }, ref) {
    const auto = useId();
    const inputId = id ?? auto;
    return (
      <div className="grid gap-1">
        <label htmlFor={inputId} className="text-sm font-medium">{label}</label>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? inputId + "-err" : undefined}
          className={cn("h-10 rounded-md border bg-bg px-3 text-base text-text placeholder:text-text-muted",
            error ? "border-danger" : "border-border-input", className)}
          {...rest}
        />
        {error && <p id={inputId + "-err"} className="text-sm text-danger">{error}</p>}
      </div>
    );
  },
);
