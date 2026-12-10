import { z } from "zod";
import { LIMITS } from "@/lib/config/limits";

// Match Better Auth's email casing before app approval and quota checks.
const authEmailSchema = z
  .string()
  .trim()
  .max(
    LIMITS.authEmailMax,
    `Email must be at most ${LIMITS.authEmailMax} characters.`,
  )
  .pipe(z.email({ error: "Invalid email address." }).toLowerCase());

const authPasswordSchema = z
  .string()
  .min(
    LIMITS.authPasswordMin,
    `Password must be at least ${LIMITS.authPasswordMin} characters.`,
  )
  .max(
    LIMITS.authPasswordMax,
    `Password must be at most ${LIMITS.authPasswordMax} characters.`,
  );

export const loginSchema = z.object({
  email: authEmailSchema,
  password: authPasswordSchema,
});

export type LoginForm = z.infer<typeof loginSchema>;

export const signupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(
        LIMITS.authNameMin,
        `Name must be at least ${LIMITS.authNameMin} characters.`,
      )
      .max(
        LIMITS.authNameMax,
        `Name must be at most ${LIMITS.authNameMax} characters.`,
      ),
    email: authEmailSchema,
    password: authPasswordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type SignupForm = z.infer<typeof signupSchema>;

export const requestPasswordResetSchema = z.object({
  email: authEmailSchema,
});

export type RequestPasswordResetForm = z.infer<
  typeof requestPasswordResetSchema
>;

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, "Reset token is required."),
    password: authPasswordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type ResetPasswordForm = z.infer<typeof resetPasswordSchema>;
