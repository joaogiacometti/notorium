import type { ReactNode } from "react";

interface AssistantPanelFrameProps {
  /** Header buttons, right-aligned next to the title. */
  actions?: ReactNode;
  children: ReactNode;
  busy?: boolean;
}

/**
 * Outer surface of the study assistant panel. Kept free of the chat runtime
 * so the launcher can show it the instant it opens, before the lazily loaded
 * chat arrives.
 *
 * @example
 * <AssistantPanelFrame actions={<NewChatButton />}>{body}</AssistantPanelFrame>
 */
export function AssistantPanelFrame({
  actions,
  children,
  busy = false,
}: Readonly<AssistantPanelFrameProps>) {
  return (
    <section
      aria-label="Assistant"
      aria-busy={busy}
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-card"
    >
      <header className="flex h-14 shrink-0 items-center gap-1 border-b pr-3 pl-4">
        <h2 className="flex-1 text-sm font-semibold">Assistant</h2>
        {actions}
      </header>
      {children}
    </section>
  );
}
