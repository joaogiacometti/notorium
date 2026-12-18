import type { KeyboardEvent, SubmitEvent } from "react";
import type {
  FieldValues,
  SubmitHandler,
  UseFormReturn,
} from "react-hook-form";

/**
 * Save-on-change wiring for a settings field: Enter submits the form, and
 * leaving the field or pressing Escape (which also closes the dialog) saves
 * a dirty value, so no edit is dropped without a Save button.
 *
 * @example
 * const { save, fieldProps } = useSaveOnBlur(form, onSubmit);
 * <form onSubmit={save}><Input {...field} {...fieldProps(field.onBlur)} /></form>
 */
export function useSaveOnBlur<TInput extends FieldValues, TOutput>(
  form: UseFormReturn<TInput, unknown, TOutput>,
  onSubmit: SubmitHandler<TOutput>,
) {
  // Read during render so react-hook-form tracks these for the handlers.
  const { isDirty, isSubmitting } = form.formState;
  const save = form.handleSubmit(onSubmit);

  function saveIfDirty() {
    if (isDirty && !isSubmitting) void save();
  }

  function fieldProps(onBlur: () => void) {
    return {
      readOnly: isSubmitting,
      onBlur: () => {
        onBlur();
        saveIfDirty();
      },
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Escape") saveIfDirty();
      },
    };
  }

  return {
    save: isSubmitting
      ? (event: SubmitEvent<HTMLFormElement>) => event.preventDefault()
      : save,
    fieldProps,
  };
}
