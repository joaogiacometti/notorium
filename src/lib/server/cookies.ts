/** Options for a first-party preference cookie that should last a year. */
export const PERSISTENT_COOKIE_OPTIONS = {
  path: "/",
  maxAge: 365 * 24 * 60 * 60,
  sameSite: "lax",
  secure: true,
} as const;
