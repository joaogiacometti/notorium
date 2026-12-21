import { z } from "zod";

const serverEnvSchema = z
  .object({
    DATABASE_URL: z.url(),
  })
  .extend({
    BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
    BETTER_AUTH_SECRET: z.string().min(32),
    BLOB_READ_WRITE_TOKEN: z.string().min(1),
    NOTORIUM_MEDIA_STORAGE_FIXTURE_DIR: z.string().min(1).optional(),
    // Set by Vercel on every deployment; only read to block test fixtures there.
    VERCEL: z.string().optional(),
    OPENROUTER_API_KEY: z.string().min(1),
    OPENROUTER_MODEL: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z.string().trim().min(1).optional(),
    ),
    OPENROUTER_REASONING_EFFORT: z
      .enum(["none", "minimal", "low", "medium", "high"])
      .optional(),
    CRON_SECRET: z.string().min(32),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .optional()
      .default("development"),
  })
  .superRefine((data, ctx) => {
    // The fixture overrides Blob storage and writes to ephemeral local disk,
    // so a stray setting on a deployment would silently lose uploads.
    if (data.VERCEL && data.NOTORIUM_MEDIA_STORAGE_FIXTURE_DIR) {
      ctx.addIssue({
        code: "custom",
        path: ["NOTORIUM_MEDIA_STORAGE_FIXTURE_DIR"],
        message: `NOTORIUM_MEDIA_STORAGE_FIXTURE_DIR is for Playwright runs only and must be unset on Vercel, got "${data.NOTORIUM_MEDIA_STORAGE_FIXTURE_DIR}"`,
      });
    }
  });

type ServerEnv = z.output<typeof serverEnvSchema>;

let cachedServerEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedServerEnv) {
    return cachedServerEnv;
  }

  const serverEnvResult = serverEnvSchema.safeParse(process.env);

  if (!serverEnvResult.success) {
    const errorMessages = serverEnvResult.error.issues.map((issue) => {
      const path = issue.path.join(".");
      return `${path}: ${issue.message}`;
    });

    throw new Error(
      `Invalid environment variables:\n${errorMessages.join("\n")}`,
    );
  }

  cachedServerEnv = serverEnvResult.data;
  return cachedServerEnv;
}
