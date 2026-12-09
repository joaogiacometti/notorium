"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { updateAccount } from "@/app/actions/account";
import { SettingsRow } from "@/components/account/settings-section";
import { useSaveOnBlur } from "@/components/account/use-save-on-blur";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { AccountSettings } from "@/features/account/types";
import {
  type UpdateAccountForm,
  updateAccountSchema,
} from "@/features/account/validation";
import { invalidateAccountSettings } from "@/lib/client-cache/invalidation";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

type AccountProfileCardProps = Pick<
  AccountSettings,
  "name" | "email" | "memberSince"
>;

/** Display name (saved on Enter, blur, or Escape) and the read-only sign-in email. */
export function AccountProfileCard({
  name,
  email,
  memberSince,
}: Readonly<AccountProfileCardProps>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useForm({
    resolver: zodResolver(updateAccountSchema),
    defaultValues: { name },
  });

  async function onSubmit(data: UpdateAccountForm) {
    const result = await updateAccount(data);
    if (result.success) {
      form.reset(data);
      router.refresh();
      await invalidateAccountSettings(queryClient);
      return;
    }
    toast.error(resolveActionErrorMessage(result));
  }

  const { save, fieldProps } = useSaveOnBlur(form, onSubmit);

  return (
    <>
      <SettingsRow
        title="Display name"
        htmlFor="form-account-name"
        keywords="profile username"
        control={
          <form onSubmit={save} className="w-full sm:w-64">
            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <>
                  <Input
                    {...field}
                    {...fieldProps(field.onBlur)}
                    id="form-account-name"
                    type="text"
                    placeholder="John Doe"
                    aria-invalid={fieldState.invalid}
                    autoComplete="name"
                  />
                  {fieldState.invalid && (
                    <FieldError
                      className="mt-1.5"
                      errors={[fieldState.error]}
                    />
                  )}
                </>
              )}
            />
          </form>
        }
      />
      <SettingsRow
        title="Email"
        description={`Member since ${memberSince}`}
        keywords="email address login member since joined"
        control={
          <span className="truncate text-sm text-muted-foreground">
            {email}
          </span>
        }
      />
    </>
  );
}
