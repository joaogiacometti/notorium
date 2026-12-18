import Link from "next/link";
import { redirect } from "next/navigation";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { getOptionalSession } from "@/lib/auth/auth";
import {
  type PageParams,
  pageSearchParams,
} from "@/lib/navigation/page-params";

interface ResetPasswordPageProps {
  searchParams: Promise<PageParams>;
}

export default async function Page({
  searchParams,
}: Readonly<ResetPasswordPageProps>) {
  const session = await getOptionalSession();

  if (session) {
    redirect("/");
  }

  const params = pageSearchParams(await searchParams);
  const tokens = params.getAll("token");
  const resetToken = tokens.length === 1 ? tokens[0].trim() : undefined;
  const hasTokenError = tokens.length > 1 || params.has("error");
  const recoveryMessage = hasTokenError
    ? "This reset link is invalid or expired."
    : "A reset link is required to continue.";

  return resetToken && !hasTokenError ? (
    <ResetPasswordForm token={resetToken} />
  ) : (
    <div className="rounded-lg border bg-card p-6 text-center">
      <h1 className="text-xl font-semibold tracking-tight">
        Reset link unavailable
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">{recoveryMessage}</p>
      <p className="mt-2 text-sm text-muted-foreground">
        Request a new reset email and open the latest link.
      </p>
      <p className="mt-4 text-sm">
        <Link
          href="/forgot-password"
          className="rounded-sm text-foreground/90 underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Request a new reset link
        </Link>
      </p>
    </div>
  );
}
