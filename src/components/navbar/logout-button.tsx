"use client";

import { SignOutIcon } from "@phosphor-icons/react/ssr";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { logoutAction } from "@/app/actions/auth";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { isNextRedirectError } from "@/lib/navigation/is-next-redirect-error";
import { forgetReadingFiles } from "@/lib/read-api/reading-file";
import {
  getActionErrorMessage,
  resolveActionErrorMessage,
} from "@/lib/server/server-action-errors";
import { clearStoredTheme } from "@/lib/theme";

export function LogoutButton() {
  const { setTheme } = useTheme();

  const handleLogout = async () => {
    try {
      const result = await logoutAction();
      toast.error(resolveActionErrorMessage(result));
    } catch (error) {
      if (isNextRedirectError(error)) {
        setTheme("system");
        clearStoredTheme();
        void forgetReadingFiles();
        return;
      }
      toast.error(getActionErrorMessage("common.generic"));
    }
  };

  return (
    <DropdownMenuItem asChild variant="destructive" onClick={handleLogout}>
      <button
        type="button"
        data-testid="account-menu-logout"
        className="flex w-full items-center gap-2 text-left"
      >
        <SignOutIcon aria-hidden />
        Log out
      </button>
    </DropdownMenuItem>
  );
}
