import { z } from "zod";

export const accessStatusSchema = z.enum(["pending", "approved", "blocked"], {
  error: "Invalid request.",
});

export const updateUserAccessSchema = z.object({
  userId: z.string().trim().min(1, "Invalid request."),
  accessStatus: accessStatusSchema,
});

export type AccessStatus = z.infer<typeof accessStatusSchema>;
export type UpdateUserAccessInput = z.infer<typeof updateUserAccessSchema>;
