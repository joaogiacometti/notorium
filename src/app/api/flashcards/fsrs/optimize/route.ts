import { NextResponse } from "next/server";
import { getServerEnv } from "@/env";
import { optimizeAutomaticFsrsParameters } from "@/features/flashcards/fsrs/settings-mutations";
import { logServerFailure } from "@/lib/server/log-failure";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const env = getServerEnv();
  const authHeader = request.headers.get("authorization");
  const expectedToken = `Bearer ${env.CRON_SECRET}`;

  if (authHeader !== expectedToken) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const result = await optimizeAutomaticFsrsParameters();
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    logServerFailure("cron_job_failed", "flashcards.fsrsOptimize", error);
    return NextResponse.json(
      { error: "Internal error while optimizing FSRS parameters." },
      { status: 500 },
    );
  }
}
