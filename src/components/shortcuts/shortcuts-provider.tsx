"use client";

import { useEffect, useState } from "react";
import { ShortcutsHelpDialog } from "./shortcuts-help-dialog";
import {
  ShortcutsDialogOpenProvider,
  ShortcutsHelpOpenerProvider,
} from "./shortcuts-suspension-context";

interface ShortcutsProviderProps {
  children: React.ReactNode;
}

export function ShortcutsProvider({
  children,
}: Readonly<ShortcutsProviderProps>) {
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    // Ctrl+/ or ⌘/. Match the typed "/", not the physical key: on German
    // layouts that key types "-", and Ctrl+- is zoom out.
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === "/") {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <ShortcutsDialogOpenProvider shortcutsDialogOpen={shortcutsOpen}>
      <ShortcutsHelpOpenerProvider
        openShortcutsHelp={() => setShortcutsOpen(true)}
      >
        {children}
        <ShortcutsHelpDialog
          open={shortcutsOpen}
          onOpenChange={setShortcutsOpen}
        />
      </ShortcutsHelpOpenerProvider>
    </ShortcutsDialogOpenProvider>
  );
}
