import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { AuthHeading, AuthShell } from "@/components/auth/auth-shell";
import { EmailField } from "@/components/auth/email-field";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { safeRedirect } from "@/lib/auth/redirect";
import { AuthError, PASSWORD_MAX, PASSWORD_MIN, USE_MOCK_API } from "@/lib/auth/service";
import { rememberedEmail, useSignIn } from "@/lib/auth/session";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useSlow } from "@/lib/use-slow";

export const Route = createFileRoute("/_guest/sign-in")({
  component: SignInPage,
});

const schema = z.object({
  email: z.email("Enter a valid email address.").trim(),
  password: z
    .string()
    .min(1, "Enter your password.")
    .min(PASSWORD_MIN, `Passwords are at least ${PASSWORD_MIN} characters.`)
    .max(PASSWORD_MAX, `Passwords are at most ${PASSWORD_MAX} characters.`),
});

type Values = z.infer<typeof schema>;

function SignInPage() {
  useDocumentTitle("Sign in");
  const search = Route.useSearch();
  const navigate = useNavigate();
  const signIn = useSignIn();
  const [capsLock, setCapsLock] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const slow = useSlow(signIn.isPending);

  const initialEmail = search.email ?? rememberedEmail();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: initialEmail, password: "" },
    reValidateMode: "onChange",
  });
  const { errors } = form.formState;
  const email = useWatch({ control: form.control, name: "email" });
  const pending = signIn.isPending;

  const onSubmit = form.handleSubmit((values) =>
    signIn.mutate(values, {
      onSuccess: () => navigate({ href: safeRedirect(search.redirect), replace: true }),
      onError: (error) => {
        setAttempt((n) => n + 1);
        if (error instanceof AuthError && error.reason === "invalid-credentials") {
          // Wait a tick so the field is editable again before selecting it.
          requestAnimationFrame(() => form.setFocus("password", { shouldSelect: true }));
        }
      },
    }),
  );

  const submitError = signIn.error
    ? signIn.error instanceof AuthError
      ? signIn.error.message
      : "Something went wrong. Please try again."
    : null;

  return (
    <AuthShell>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-8" aria-busy={pending}>
        <AuthHeading
          title="Welcome back"
          description={
            search.redirect
              ? "Sign in to pick up where you left off."
              : "Sign in with your email and password to open Convene."
          }
          icon={
            USE_MOCK_API ? (
              <Badge variant="secondary" className="mb-1 w-fit">
                Demo mode
              </Badge>
            ) : undefined
          }
        />

        <FieldGroup className="gap-5">
          <EmailField
            id="email"
            value={email}
            error={errors.email}
            autoFocus={!initialEmail}
            readOnly={pending}
            registration={form.register("email", { onChange: () => signIn.reset() })}
            onAcceptSuggestion={(next) => {
              form.setValue("email", next, { shouldValidate: true });
              form.setFocus("password");
            }}
          />

          <Field data-invalid={!!errors.password}>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Link
                to="/forgot-password"
                search={{ email: email.trim() || undefined, redirect: search.redirect }}
                className="rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              enterKeyHint="go"
              placeholder="Your password"
              autoFocus={!!initialEmail}
              readOnly={pending}
              aria-invalid={!!errors.password}
              onCapsLockChange={setCapsLock}
              {...form.register("password", { onChange: () => signIn.reset() })}
            />
            {errors.password ? (
              <FieldError errors={[errors.password]} />
            ) : capsLock ? (
              <p className="text-sm text-muted-foreground" aria-live="polite">
                Caps Lock is on.
              </p>
            ) : null}
          </Field>
        </FieldGroup>

        <div className="flex flex-col gap-4">
          <FormAlert message={submitError} attempt={attempt} />

          <Button
            type="submit"
            size="lg"
            className="h-12 rounded-full text-base"
            disabled={pending}
          >
            {pending ? (
              <>
                <Spinner data-icon="inline-start" />
                Signing in…
              </>
            ) : (
              <>
                Sign in
                <ArrowRight data-icon="inline-end" />
              </>
            )}
          </Button>

          <p className="min-h-5 text-center text-sm text-muted-foreground" aria-live="polite">
            {slow
              ? "Still working — the server can take a few seconds to wake up."
              : "No account? Desk admins create staff accounts, and guests get their sign-in details by email from the event team."}
          </p>
        </div>
      </form>
    </AuthShell>
  );
}
