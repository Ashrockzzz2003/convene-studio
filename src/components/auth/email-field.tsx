import { Mail } from "lucide-react";
import { useState } from "react";
import type { FieldError as HookFieldError, UseFormRegisterReturn } from "react-hook-form";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { suggestEmail } from "@/lib/email-suggest";

interface EmailFieldProps {
  id: string;
  value: string;
  registration: UseFormRegisterReturn;
  error?: HookFieldError;
  label?: string;
  autoFocus?: boolean;
  readOnly?: boolean;
  onAcceptSuggestion: (email: string) => void;
}

export function EmailField({
  id,
  value,
  registration,
  error,
  label = "Email",
  autoFocus,
  readOnly,
  onAcceptSuggestion,
}: EmailFieldProps) {
  const [left, setLeft] = useState(false);
  const suggestion = left && !error ? suggestEmail(value) : null;

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup className="h-11 rounded-xl bg-surface">
        <InputGroupAddon>
          <Mail />
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="you@example.com"
          autoFocus={autoFocus}
          readOnly={readOnly}
          aria-invalid={!!error}
          aria-describedby={suggestion ? `${id}-suggestion` : undefined}
          className="text-base md:text-sm"
          {...registration}
          onBlur={(event) => {
            setLeft(true);
            registration.onBlur(event);
          }}
        />
      </InputGroup>
      <FieldError errors={[error]} />
      {suggestion ? (
        <p id={`${id}-suggestion`} className="text-sm text-muted-foreground" aria-live="polite">
          Did you mean{" "}
          <button
            type="button"
            className="rounded-sm font-medium text-primary underline-offset-4 hover:underline"
            onClick={() => onAcceptSuggestion(suggestion)}
          >
            {suggestion}
          </button>
          ?
        </p>
      ) : null}
    </Field>
  );
}
