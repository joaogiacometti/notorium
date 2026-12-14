"use client";

import { type LucideIcon, Search } from "lucide-react";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { searchCommands } from "@/components/navbar/search-commands";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { useGlobalSearch } from "@/components/shared/global-search-context";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  getShortcutById,
  resolvePlatformShortcutKeys,
} from "@/lib/shortcuts/registry";
import { useIsMac } from "@/lib/shortcuts/use-is-mac";

/** Search commands offered here, in display order. */
const CREATE_COMMAND_IDS = ["create-note", "add-file", "create-folder"];

interface EmptyStateAction {
  label: string;
  icon: LucideIcon;
  shortcutId?: string;
  run: () => void;
}

/**
 * What `/` shows when there is no document to reopen: the actions that get
 * the user into one, each with its shortcut, like an editor's empty pane.
 */
export function NoDocumentOpen() {
  const isMac = useIsMac();
  const { openSearch, openCreate } = useGlobalSearch();
  const assistant = useAssistantWorkspace();

  const createActions = CREATE_COMMAND_IDS.flatMap((id) => {
    const command = searchCommands.find((candidate) => candidate.id === id);
    const action = command?.action;
    if (!command || action?.kind !== "create") return [];
    return [
      {
        label: command.label,
        icon: command.icon,
        run: () => openCreate(action.dialog),
      },
    ];
  });

  const actions: EmptyStateAction[] = [
    {
      label: "Search",
      icon: Search,
      shortcutId: "global-search",
      run: openSearch,
    },
    ...createActions,
    {
      label: "Open assistant",
      icon: CONCEPT_ICONS.assistant,
      shortcutId: "global-toggle-assistant",
      run: () => assistant?.setOpen(true),
    },
  ];

  return (
    <main className="flex h-[calc(100dvh-3.5rem)] items-center justify-center px-6">
      <div className="w-full max-w-xs">
        <h1 className="mb-2 px-3 text-sm font-medium">No document open</h1>
        <ul aria-label="Get started" className="space-y-0.5">
          {actions.map((action) => {
            const shortcut = action.shortcutId
              ? getShortcutById(action.shortcutId)
              : undefined;
            return (
              <li key={action.label}>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground"
                  onClick={action.run}
                >
                  <action.icon className="size-4 shrink-0" />
                  <span className="flex-1 text-left">{action.label}</span>
                  {shortcut
                    ? resolvePlatformShortcutKeys(shortcut, isMac).map(
                        (key) => (
                          // Phones have no keyboard to press it with.
                          <Kbd key={key} className="hidden sm:inline-flex">
                            {key}
                          </Kbd>
                        ),
                      )
                    : null}
                </Button>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
