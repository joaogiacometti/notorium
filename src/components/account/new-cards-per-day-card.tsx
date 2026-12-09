"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { updateNewCardsPerDay } from "@/app/actions/account";
import { SettingsRow } from "@/components/account/settings-section";
import { useSaveOnBlur } from "@/components/account/use-save-on-blur";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  type UpdateNewCardsPerDayForm,
  updateNewCardsPerDaySchema,
} from "@/features/flashcards/fsrs/validation";
import { invalidateAccountSettings } from "@/lib/client-cache/invalidation";
import { LIMITS } from "@/lib/config/limits";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

/** Daily new-card limit, saved on Enter, blur, or Escape. */
export function NewCardsPerDayCard({
  newCardsPerDay,
}: Readonly<{ newCardsPerDay: number }>) {
  const queryClient = useQueryClient();
  const form = useForm({
    resolver: zodResolver(updateNewCardsPerDaySchema),
    defaultValues: { newCardsPerDay },
  });

  async function onSubmit(data: UpdateNewCardsPerDayForm) {
    const result = await updateNewCardsPerDay(data);
    if (result.success) {
      form.reset(data);
      await invalidateAccountSettings(queryClient);
      return;
    }
    toast.error(resolveActionErrorMessage(result));
  }

  const { save, fieldProps } = useSaveOnBlur(form, onSubmit);

  return (
    <SettingsRow
      title="New cards per day"
      htmlFor="form-new-cards-per-day-input"
      description="Reviews of cards you've started are never limited."
      keywords="flashcard new cards daily limit workload"
      control={
        <form onSubmit={save} className="flex flex-col items-end">
          <Controller
            name="newCardsPerDay"
            control={form.control}
            render={({ field, fieldState }) => (
              <>
                <Input
                  ref={field.ref}
                  name={field.name}
                  {...fieldProps(field.onBlur)}
                  value={Number.isNaN(field.value) ? "" : field.value}
                  onChange={(event) =>
                    field.onChange(event.target.valueAsNumber)
                  }
                  id="form-new-cards-per-day-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={LIMITS.newCardsPerDayMax}
                  step={1}
                  aria-invalid={fieldState.invalid}
                  className="w-24 text-right tabular-nums"
                />
                {fieldState.invalid && (
                  <FieldError
                    className="mt-1.5"
                    errors={[
                      {
                        message: `Enter a whole number from 0 to ${LIMITS.newCardsPerDayMax}.`,
                      },
                    ]}
                  />
                )}
              </>
            )}
          />
        </form>
      }
    />
  );
}
