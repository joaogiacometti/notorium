import { z } from "zod";
import { validThemes } from "@/lib/theme";

export const updateUserThemeSchema = z.object({
  theme: z.enum(validThemes, {
    message: "Invalid theme.",
  }),
});

export type UpdateUserThemeForm = z.infer<typeof updateUserThemeSchema>;
