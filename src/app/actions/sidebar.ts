"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { PERSISTENT_COOKIE_OPTIONS } from "@/lib/server/cookies";

const SIDEBAR_COLLAPSED_COOKIE = "notorium:sidebar-collapsed";

/**
 * Persist the desktop left-menu collapsed state in a cookie via Next.js so the
 * server can read it on the next request and render the correct initial state
 * without a visible transition.
 *
 * @example
 * await setSidebarCollapsed(true);
 */
export async function setSidebarCollapsed(collapsed: boolean): Promise<void> {
  const isCollapsed = z.boolean().parse(collapsed);
  const cookieStore = await cookies();
  cookieStore.set(
    SIDEBAR_COLLAPSED_COOKIE,
    String(isCollapsed),
    PERSISTENT_COOKIE_OPTIONS,
  );
}
