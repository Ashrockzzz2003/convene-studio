import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowLeft, Check, Info, MailCheck, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { AuthHeading, AuthShell } from "@/components/auth/auth-shell";
import { EmailField } from "@/components/auth/email-field";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Spinner } from "@/components/ui/spinner";
import {
  MOCK_RESET_CODE,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PASSWORD_RESET_IS_MOCK,
  requestPasswordReset,
  resetPassword,
} from "@/lib/auth/service";
import type { ResetChallenge } from "@/lib/auth/types";
import { useDocumentTitle } from "@/lib/use-document-title";

const STEPS = ["email", "verify", "done"] as const;
type StepName = (typeof STEPS)[number];

const STEP_META: Record<StepName, { label: string; title: string }> = {
  email: { label: "Email", title: "Reset your password" },
  verify: { label: "Verify", title: "Check your email" },
  done: { label: "Done", title: "Password updated" },
};

export const Route = createFileRoute("/_guest/forgot-password")({
  validateSearch: z.object({ step: z.enum(["verify", "done"]).optional().catch(undefined) }),
  component: ForgotPasswordPage,
});

const RESEND_COOLDOWN_S = 30;

/**
 * Each step is a history entry so the browser Back button walks back through the flow.
 * The challenge only lives in memory: reloading mid-flow restarts at the email step.
 */
function ForgotPasswordPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [challenge, setChallenge] = useState<ResetChallenge | null>(null);
  const [completed, setCompleted] = useState(false);

  const requested: StepName = search.step ?? "email";
  const step: StepName =
    requested === "verify" && !challenge
      ? "email"
      : requested === "done" && !completed
        ? challenge
          ? "verify"
          : "email"
        : requested;

  useEffect(() => {
    if (step !== requested) {
      navigate({
        search: (s) => ({ ...s, step: step === "email" ? undefined : step }),
        replace: true,
      });
    }
  }, [step, requested, navigate]);

  useDocumentTitle(STEP_META[step].title);

  const email = challenge?.email ?? search.email ?? "";

  return (
    <AuthShell>
      <div className="flex flex-col gap-8">
        <StepIndicator current={step} />
        <div key={step} className="animate-rise-in">
          {step === "email" ? (
            <EmailStep
              email={email}
              redirect={search.redirect}
              onSent={(next) => {
                setChallenge(next);
                setCompleted(false);
                navigate({ search: (s) => ({ ...s, email: next.email, step: "verify" }) });
              }}
            />
          ) : step === "verify" && challenge ? (
            <VerifyStep
              challenge={challenge}
              onChangeEmail={() =>
                navigate({ search: (s) => ({ ...s, step: undefined }), replace: true })
              }
              onResent={setChallenge}
              onDone={() => {
                setCompleted(true);
                navigate({ search: (s) => ({ ...s, step: "done" }), replace: true });
              }}
            />
          ) : (
            <DoneStep email={email} redirect={search.redirect} />
          )}
        </div>
      </div>
    </AuthShell>
  );
}

function StepIndicator({ current }: { current: StepName }) {
  const index = STEPS.indexOf(current);
  return (
    <div className="flex flex-col gap-2">
      <p className="sr-only" aria-live="polite">
        Step {index + 1} of {STEPS.length}: {STEP_META[current].title}
      </p>
      <ol className="flex items-center gap-2" aria-hidden>
        {STEPS.map((name, i) => (
          <li key={name} className="flex flex-1 flex-col gap-1.5">
            <span
              className={`h-1 rounded-full transition-colors duration-panel ease-smooth ${
                i <= index ? "bg-primary" : "bg-border"
              }`}
            />
            <span
              className={`text-xs transition-colors ${
                i === index ? "font-medium text-foreground" : "text-muted-foreground"
              }`}
            >
              {STEP_META[name].label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const emailSchema = z.object({ email: z.email("Enter a valid email address.").trim() });

function EmailStep({
  email,
  redirect,
  onSent,
}: {
  email: string;
  redirect?: string;
  onSent: (challenge: ResetChallenge) => void;
}) {
  const form = useForm({
    resolver: zodResolver(emailSchema),
    defaultValues: { email },
    reValidateMode: "onChange",
  });
  const send = useMutation({ mutationFn: requestPasswordReset, onSuccess: onSent });
  const { errors } = form.formState;
  const value = useWatch({ control: form.control, name: "email" });

  return (
    <form
      noValidate
      className="flex flex-col gap-8"
      aria-busy={send.isPending}
      onSubmit={form.handleSubmit((values) => send.mutate(values.email))}
    >
      <AuthHeading
        title={STEP_META.email.title}
        description="Enter the email on your Convene account and we'll send you a 6-digit code."
      />

      <EmailField
        id="reset-email"
        value={value}
        error={errors.email}
        autoFocus
        readOnly={send.isPending}
        registration={form.register("email", { onChange: () => send.reset() })}
        onAcceptSuggestion={(next) => form.setValue("email", next, { shouldValidate: true })}
      />

      <div className="flex flex-col gap-3">
        <FormAlert
          message={send.error instanceof Error ? send.error.message : null}
          attempt={send.failureCount}
        />
        <Button
          type="submit"
          size="lg"
          className="h-12 rounded-full text-base"
          disabled={send.isPending}
        >
          {send.isPending ? (
            <>
              <Spinner data-icon="inline-start" />
              Sending code…
            </>
          ) : (
            "Send code"
          )}
        </Button>
        <Link
          to="/sign-in"
          search={{ email: value.trim() || undefined, redirect }}
          className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-11 rounded-full")}
        >
          <ArrowLeft data-icon="inline-start" />
          Back to sign in
        </Link>
      </div>
    </form>
  );
}

const verifySchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your email."),
  password: z
    .string()
    .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
    .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`),
});

function maskEmail(email: string) {
  const [local = "", domain = ""] = email.split("@");
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"•".repeat(Math.max(1, local.length - visible.length))}@${domain}`;
}

function useCountdown(seconds: number, key: unknown) {
  const [left, setLeft] = useState(seconds);
  // oxlint-disable-next-line react/exhaustive-deps -- a new `key` restarts the countdown.
  useEffect(() => {
    setLeft(seconds);
    const timer = setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [seconds, key]);
  return left;
}

function VerifyStep({
  challenge,
  onChangeEmail,
  onResent,
  onDone,
}: {
  challenge: ResetChallenge;
  onChangeEmail: () => void;
  onResent: (challenge: ResetChallenge) => void;
  onDone: () => void;
}) {
  const form = useForm({
    resolver: zodResolver(verifySchema),
    defaultValues: { code: "", password: "" },
    reValidateMode: "onChange",
  });
  const { errors } = form.formState;
  const password = useWatch({ control: form.control, name: "password" });
  const cooldown = useCountdown(RESEND_COOLDOWN_S, challenge);
  const [attempt, setAttempt] = useState(0);

  const reset = useMutation({
    mutationFn: (values: z.infer<typeof verifySchema>) =>
      resetPassword(challenge, values.code, values.password),
    onSuccess: onDone,
    onError: () => {
      setAttempt((n) => n + 1);
      form.setValue("code", "");
      requestAnimationFrame(() => form.setFocus("code"));
    },
  });
  const resend = useMutation({
    mutationFn: () => requestPasswordReset(challenge.email),
    onSuccess: (next) => {
      reset.reset();
      form.setValue("code", "");
      onResent(next);
      toast.success("New code sent", { description: `Check ${challenge.email}.` });
    },
  });

  const lengthOk = password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX;
  const pending = reset.isPending;

  return (
    <form
      noValidate
      className="flex flex-col gap-8"
      aria-busy={pending}
      onSubmit={form.handleSubmit((values) => reset.mutate(values))}
    >
      <AuthHeading
        title={STEP_META.verify.title}
        icon={
          <span className="mb-2 flex size-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
            <MailCheck className="size-5" />
          </span>
        }
        description={
          <>
            We sent a 6-digit code to{" "}
            <span className="font-medium text-foreground">{maskEmail(challenge.email)}</span>. It
            expires in 30 minutes. Not yours?{" "}
            <button
              type="button"
              onClick={onChangeEmail}
              className="rounded-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Change email
            </button>
          </>
        }
      />

      {PASSWORD_RESET_IS_MOCK ? (
        <p className="-mt-4 flex items-center gap-2 rounded-xl bg-info px-3 py-2 text-sm text-info-foreground">
          <Info className="size-4 shrink-0" />
          Preview: email delivery isn't live yet. Use code {MOCK_RESET_CODE}.
        </p>
      ) : null}

      {/* Lets password managers file the new password under the right account. */}
      <input
        type="email"
        name="username"
        autoComplete="username"
        value={challenge.email}
        readOnly
        tabIndex={-1}
        aria-hidden
        className="sr-only"
      />

      <FieldGroup className="gap-6">
        <Field data-invalid={!!errors.code}>
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor="reset-code">Verification code</FieldLabel>
            <button
              type="button"
              disabled={cooldown > 0 || resend.isPending}
              onClick={() => resend.mutate()}
              className="rounded-sm text-sm font-medium text-primary tabular-nums underline-offset-4 hover:underline disabled:pointer-events-none disabled:text-muted-foreground"
            >
              {resend.isPending
                ? "Sending…"
                : cooldown > 0
                  ? `Resend in ${cooldown}s`
                  : "Resend code"}
            </button>
          </div>
          <Controller
            control={form.control}
            name="code"
            render={({ field }) => (
              <InputOTP
                id="reset-code"
                ref={field.ref}
                maxLength={6}
                pattern={REGEXP_ONLY_DIGITS}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                readOnly={pending}
                value={field.value}
                onChange={(value) => {
                  reset.reset();
                  field.onChange(value);
                  if (value.length === 6) form.setFocus("password");
                }}
                onBlur={field.onBlur}
                containerClassName="w-full"
                aria-invalid={!!errors.code}
              >
                <InputOTPGroup className="w-full justify-between gap-2">
                  {[0, 1, 2, 3, 4, 5].map((index) => (
                    <InputOTPSlot
                      key={index}
                      index={index}
                      aria-invalid={!!errors.code}
                      className="h-12 flex-1 rounded-xl border bg-surface text-lg font-medium first:rounded-xl last:rounded-xl"
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            )}
          />
          <FieldError errors={[errors.code]} />
        </Field>

        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="new-password">New password</FieldLabel>
          <PasswordInput
            id="new-password"
            autoComplete="new-password"
            enterKeyHint="done"
            placeholder="Choose a new password"
            readOnly={pending}
            aria-invalid={!!errors.password}
            aria-describedby="new-password-rule"
            {...form.register("password")}
          />
          {errors.password ? (
            <FieldError errors={[errors.password]} />
          ) : (
            <p
              id="new-password-rule"
              className={`flex items-center gap-1.5 text-sm transition-colors ${
                lengthOk ? "text-success-foreground" : "text-muted-foreground"
              }`}
            >
              <Check
                className={`size-4 transition-opacity ${lengthOk ? "opacity-100" : "opacity-40"}`}
              />
              {PASSWORD_MIN}–{PASSWORD_MAX} characters
            </p>
          )}
        </Field>
      </FieldGroup>

      <div className="flex flex-col gap-3">
        <FormAlert
          message={
            reset.error
              ? reset.error.message
              : resend.error
                ? "We couldn't resend the code. Please try again."
                : null
          }
          attempt={attempt}
        />
        <Button type="submit" size="lg" className="h-12 rounded-full text-base" disabled={pending}>
          {pending ? (
            <>
              <Spinner data-icon="inline-start" />
              Updating password…
            </>
          ) : (
            "Update password"
          )}
        </Button>
      </div>
    </form>
  );
}

function DoneStep({ email, redirect }: { email: string; redirect?: string }) {
  const continueRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => continueRef.current?.focus(), []);

  return (
    <div className="flex flex-col gap-8">
      <AuthHeading
        title={STEP_META.done.title}
        icon={
          <span className="mb-2 flex size-11 animate-in items-center justify-center rounded-2xl bg-success text-success-foreground duration-panel ease-smooth zoom-in-50">
            <ShieldCheck className="size-5" />
          </span>
        }
        description="You're all set. Sign in with your new password to get back to your desk."
      />
      <Link
        to="/sign-in"
        search={{ email: email || undefined, redirect }}
        ref={continueRef}
        className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-full text-base")}
      >
        Continue to sign in
      </Link>
    </div>
  );
}
