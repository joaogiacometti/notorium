"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateTimeZone } from "@/app/actions/account";
import { SettingsRow } from "@/components/account/settings-section";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverPortal,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PickerChevron, pickerTriggerClass } from "@/components/ui/select";
import { invalidateAccountSettings } from "@/lib/client-cache/invalidation";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";
import { cn } from "@/lib/utils";

function zoneLabel(zone: string): string {
  return zone.replaceAll("_", " ");
}

function utcOffset(zone: string, at: Date): string {
  const offset = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    timeZoneName: "shortOffset",
  })
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value;
  return offset === "GMT" ? "GMT+0" : (offset ?? "");
}

function localTime(zone: string, at: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
}

export function TimeZoneCard({
  timeZone,
  options,
}: Readonly<{ timeZone: string; options: string[] }>) {
  const [open, setOpen] = useState(false);
  const [now] = useState(() => new Date());
  const [saving, startSaving] = useTransition();
  const queryClient = useQueryClient();
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const suggestDevice = deviceZone !== timeZone && options.includes(deviceZone);

  function selectTimeZone(zone: string) {
    setOpen(false);
    if (zone === timeZone) return;

    startSaving(async () => {
      try {
        const result = await updateTimeZone(zone);
        if (!result.success) {
          toast.error(resolveActionErrorMessage(result));
          return;
        }
        await invalidateAccountSettings(queryClient);
      } catch {
        toast.error("Couldn't save your time zone. Try again.");
      }
    });
  }

  return (
    <SettingsRow
      title="Time zone"
      description={
        <div className="flex flex-col items-start gap-1">
          <p>
            Sets when your day starts for reviews. Your time now:{" "}
            {localTime(timeZone, now)}.
          </p>
          {suggestDevice ? (
            <Button
              type="button"
              variant="link"
              disabled={saving}
              onClick={() => selectTimeZone(deviceZone)}
              className="h-auto p-0"
            >
              Use device time zone ({zoneLabel(deviceZone)})
            </Button>
          ) : null}
        </div>
      }
      keywords="timezone region utc clock date"
      control={
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Time zone: ${timeZone}`}
              aria-busy={saving || undefined}
              disabled={saving}
              className={cn(pickerTriggerClass, "h-9 w-64 max-w-full")}
            >
              <span className="truncate">{zoneLabel(timeZone)}</span>
              <span className="ml-auto text-xs font-normal text-muted-foreground">
                {utcOffset(timeZone, now)}
              </span>
              {saving ? (
                <Loader2
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground motion-safe:animate-spin"
                />
              ) : (
                <PickerChevron />
              )}
            </button>
          </PopoverTrigger>
          <PopoverPortal>
            <PopoverContent align="end">
              <Command label="Time zones">
                <CommandInput placeholder="Search time zones…" />
                <CommandList>
                  <CommandEmpty>No matching time zones.</CommandEmpty>
                  {options.map((zone) => (
                    <CommandItem
                      key={zone}
                      value={zone}
                      keywords={[zoneLabel(zone)]}
                      onSelect={() => selectTimeZone(zone)}
                    >
                      <span className="truncate">{zoneLabel(zone)}</span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {utcOffset(zone, now)}
                      </span>
                    </CommandItem>
                  ))}
                </CommandList>
              </Command>
            </PopoverContent>
          </PopoverPortal>
        </Popover>
      }
    />
  );
}
