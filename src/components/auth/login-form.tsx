"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ClockIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { loginAction } from "@/app/actions/auth";
import { AuthFormShell } from "@/components/auth/auth-form-shell";
import { handleAuthRedirect } from "@/components/auth/handle-auth-redirect";
import { PasswordField } from "@/components/auth/password-field";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";
import {
  type LoginForm as LoginFormValues,
  loginSchema,
} from "@/lib/validations/auth";

const infoTone = getStatusToneClasses("info");

export function LoginForm({
  showPendingApprovalNotice = false,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  showPendingApprovalNotice?: boolean;
}) {
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const { isSubmitting } = form.formState;

  function onSubmit(data: LoginFormValues) {
    return handleAuthRedirect(loginAction(data));
  }

  return (
    <AuthFormShell
      heading="Sign in to Notorium"
      subheading="Pick up where you left off."
      footer={
        <>
          Need an account? <Link href="/signup">Create one</Link>
        </>
      }
      className={cn(className)}
      {...props}
    >
      <form id="form-login" onSubmit={form.handleSubmit(onSubmit)}>
        <FieldGroup className="gap-4 md:gap-6">
          {showPendingApprovalNotice ? (
            <div
              role="status"
              className={cn(
                "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm",
                infoTone.border,
                infoTone.bg,
                infoTone.text,
              )}
            >
              <ClockIcon aria-hidden className="mt-0.5 size-4.5 shrink-0" />
              <div className="space-y-1">
                <p className="font-medium">Account created successfully.</p>
                <p>Your access now waits for administrator approval.</p>
              </div>
            </div>
          ) : null}
          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="form-login-email">Email</FieldLabel>
                <Input
                  {...field}
                  id="form-login-email"
                  type="email"
                  placeholder="name@school.edu"
                  aria-invalid={fieldState.invalid}
                  autoComplete="email"
                />
                {fieldState.invalid ? (
                  <FieldError errors={[fieldState.error]} />
                ) : null}
              </Field>
            )}
          />
          <Controller
            name="password"
            control={form.control}
            render={({ field, fieldState }) => (
              <PasswordField
                id="form-login-password"
                label="Password"
                value={field.value}
                onBlur={field.onBlur}
                onChange={field.onChange}
                autoComplete="current-password"
                invalid={fieldState.invalid}
                error={fieldState.error}
              />
            )}
          />
          <Field>
            <Button
              type="submit"
              form="form-login"
              disabled={isSubmitting}
              aria-busy={isSubmitting || undefined}
              className="w-full"
            >
              <AsyncButtonContent pending={isSubmitting} idleLabel="Sign in" />
            </Button>
          </Field>
        </FieldGroup>
      </form>
    </AuthFormShell>
  );
}
