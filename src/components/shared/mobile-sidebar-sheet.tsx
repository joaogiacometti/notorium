"use client";

import { SidebarSimpleIcon } from "@phosphor-icons/react/ssr";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

interface MobileSidebar {
  open: () => void;
}

const MobileSidebarContext = createContext<MobileSidebar | null>(null);

interface MobileSidebarSheetProps {
  /** The app sidebar, shown in a left sheet below `lg`. */
  sidebar: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Phones and tablets reach the left menu through a sheet. Pages open it from
 * the {@link MobileMenuButton} in their own top bar, so there is one bar above
 * the content instead of a menu bar stacked over the page's. Closes on
 * navigation.
 */
export function MobileSidebarSheet({
  sidebar,
  children,
}: Readonly<MobileSidebarSheetProps>) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger — close sheet on navigation
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <MobileSidebarContext.Provider value={{ open: () => setOpen(true) }}>
      {children}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="bg-sidebar px-2 pt-0 pb-3">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          {/* The close button sits in the header row, where desktop has the collapse toggle. */}
          <div className="min-h-0 flex-1">{sidebar}</div>
        </SheetContent>
      </Sheet>
    </MobileSidebarContext.Provider>
  );
}

/**
 * Opens the left menu below `lg`. Renders nothing on pages without the app
 * sidebar, such as review sessions.
 */
export function MobileMenuButton() {
  const sidebar = useContext(MobileSidebarContext);

  if (!sidebar) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={sidebar.open}
      aria-label="Open menu"
      className="-ml-2 lg:hidden"
    >
      <SidebarSimpleIcon aria-hidden />
    </Button>
  );
}
