"use client";

import type {
  SearchCommand,
  SearchCommandAction,
} from "@/components/navbar/search-commands";
import { CommandGroup, CommandItem } from "@/components/ui/command";

interface SearchCommandGroupsProps {
  commands: SearchCommand[];
  onRun: (action: SearchCommandAction) => void;
}

/**
 * Renders commands under their group headings, in the order they come in.
 *
 * @example
 * <SearchCommandGroups commands={filterSearchCommands(query)} onRun={runAction} />
 */
export function SearchCommandGroups({
  commands,
  onRun,
}: Readonly<SearchCommandGroupsProps>) {
  const groups = [...new Set(commands.map((command) => command.group))];
  return groups.map((group) => (
    <CommandGroup key={group} heading={group}>
      {commands
        .filter((command) => command.group === group)
        .map((command) => (
          <SearchCommandItem key={command.id} command={command} onRun={onRun} />
        ))}
    </CommandGroup>
  ));
}

interface SearchCommandItemProps {
  command: SearchCommand;
  onRun: (action: SearchCommandAction) => void;
}

function SearchCommandItem({
  command,
  onRun,
}: Readonly<SearchCommandItemProps>) {
  const Icon = command.icon;
  return (
    <CommandItem
      value={`command:${command.id}`}
      onSelect={() => onRun(command.action)}
      className="gap-2"
    >
      <Icon className="size-4! text-muted-foreground" />
      <span>{command.label}</span>
    </CommandItem>
  );
}
