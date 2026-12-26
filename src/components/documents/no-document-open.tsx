"use client";

import { ArrowRightIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useContext } from "react";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { ReviewActivity } from "@/components/documents/review-activity";
import {
  type ContextFreeDialog,
  searchCommands,
} from "@/components/navbar/search-commands";
import { AppPageContainer } from "@/components/shared/app-page-container";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { DueCountContext } from "@/components/shared/due-count-context";
import { useGlobalSearch } from "@/components/shared/global-search-context";
import type { IconComponent } from "@/components/shared/icon-component";
import { Noto, NotoMark } from "@/components/shared/noto";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import type { ReviewDay } from "@/features/flashcard-review/activity";
import { getReviewSessionHref } from "@/lib/navigation/detail-page-back-link";
import { resolvePlatformShortcutKeys } from "@/lib/shortcuts/format";
import { getShortcutById } from "@/lib/shortcuts/registry";
import { useIsMac } from "@/lib/shortcuts/use-is-mac";
import { cn } from "@/lib/utils";

const secondaryAction =
  "group hover:border-primary hover:bg-card hover:text-foreground motion-safe:active:translate-y-px";

/** Slides forward while the button around it (`group`) is hovered or focused. */
function ActionArrow() {
  return (
    <ArrowRightIcon
      aria-hidden
      weight="bold"
      className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1 motion-safe:group-focus-visible:translate-x-1"
    />
  );
}

const createDetails = {
  note: ["Write down an idea", "bg-(--iris)/20"],
  file: ["Read a PDF or EPUB", "bg-(--petal)/25"],
  flashcard: ["Remember a key fact", "bg-(--sunshine)/35"],
  quiz: ["Test yourself on notes or PDFs", "bg-(--leaf)/30"],
  map: ["Connect ideas from memory", "bg-(--sky)/30"],
  folder: ["Organize a subject", "bg-(--honey)/25"],
} satisfies Record<ContextFreeDialog, [string, string]>;

interface StartAction {
  label: string;
  icon: IconComponent;
  detail: string;
  tint: string;
  keys?: string[];
  run: () => void;
}

export function NoDocumentOpen({
  resumeHref,
  days = [],
}: Readonly<{ resumeHref?: string; days?: readonly ReviewDay[] }>) {
  const due = useContext(DueCountContext);
  const isMac = useIsMac();
  const { openSearch, openCreate } = useGlobalSearch();
  const assistant = useAssistantWorkspace();
  const shortcut = getShortcutById("global-search");
  const assistantShortcut = getShortcutById("global-toggle-assistant");
  const hasHistory = days.some((day) => day.reviews);
  const startFresh = !due && !resumeHref;
  const [title, body] = due
    ? [
        `${due} ${due === 1 ? "card" : "cards"} ready for review`,
        "Try to recall each answer before you flip the card. Stop whenever you like.",
      ]
    : resumeHref
      ? ["Welcome back!", "Pick up your last document or try something new."]
      : hasHistory
        ? ["All caught up", "No cards are due right now."]
        : [
            "What are you curious about?",
            "Start with a note or a book. Turn the tricky bits into questions for later.",
          ];
  const actions: StartAction[] = [];
  for (const id of [
    "create-note",
    "add-file",
    "create-flashcard",
    "create-quiz",
    "create-concept-map",
    "create-folder",
  ]) {
    const command = searchCommands.find((candidate) => candidate.id === id);
    const action = command?.action;
    if (!command || action?.kind !== "create") continue;
    const { dialog } = action;
    if (startFresh && (dialog === "note" || dialog === "file")) continue;
    const [detail, tint] = createDetails[dialog];
    actions.push({
      label: command.label,
      icon: command.icon,
      detail,
      tint,
      run: () => openCreate(dialog),
    });
  }
  actions.push({
    label: "Open assistant",
    keys: assistantShortcut
      ? resolvePlatformShortcutKeys(assistantShortcut, isMac)
      : [],
    icon: CONCEPT_ICONS.assistant,
    detail: "Ask for a hint or explanation",
    tint: "bg-(--iris)/20",
    run: () => assistant?.openComposer(),
  });

  return (
    <main className="@container">
      <AppPageContainer className="space-y-6">
        <section className="flex items-center justify-between gap-2 rounded-3xl bg-scene px-5 py-6 @xl:px-9 @3xl:px-12">
          <div className="min-w-0">
            <NotoMark className="mb-2 size-12 @lg:hidden" />
            <h2 className="text-balance text-2xl font-extrabold leading-tight tracking-tight @xl:text-3xl @3xl:text-4xl">
              {title}
            </h2>
            <p className="mt-2 max-w-sm text-pretty text-sm text-muted-foreground @xl:text-base">
              {body}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2 @max-lg:[&>*]:grow">
              {due > 0 && (
                <Button size="lg" className="group" asChild>
                  <Link href={getReviewSessionHref()}>
                    Start review <ActionArrow />
                  </Link>
                </Button>
              )}
              {resumeHref && (
                <Button
                  size="lg"
                  variant={due ? "outline" : "default"}
                  className={due ? secondaryAction : "group"}
                  asChild
                >
                  <Link href={resumeHref}>
                    Reopen document <ActionArrow />
                  </Link>
                </Button>
              )}
              {startFresh && (
                <>
                  <Button
                    size="lg"
                    className="group"
                    onClick={() => openCreate("note")}
                  >
                    Create note <ActionArrow />
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    className={secondaryAction}
                    onClick={() => openCreate("file")}
                  >
                    Add file
                  </Button>
                </>
              )}
            </div>
          </div>
          <Noto className="hidden w-2/5 max-w-56 shrink-0 @lg:block" />
        </section>
        <ReviewActivity days={days} />
        <section>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold tracking-tight">Quick start</h2>
            <Button
              variant="ghost"
              className="text-muted-foreground"
              onClick={openSearch}
            >
              <MagnifyingGlassIcon aria-hidden /> Search
              {shortcut &&
                resolvePlatformShortcutKeys(shortcut, isMac).map((key) => (
                  <Kbd key={key} className="hidden sm:inline-flex">
                    {key}
                  </Kbd>
                ))}
            </Button>
          </div>
          <ul
            className={cn(
              "grid auto-rows-fr gap-3 @lg:grid-cols-2 @3xl:gap-4",
              !startFresh && "@3xl:grid-cols-3",
            )}
          >
            {actions.map(({ label, detail, icon: Icon, tint, run, keys }) => (
              <li key={label}>
                <Button
                  variant="outline"
                  className="h-full w-full justify-start gap-3 whitespace-normal rounded-lg p-4 text-left hover:border-primary/50 hover:bg-card @3xl:gap-4"
                  onClick={run}
                >
                  <span
                    className={cn(
                      "grid size-11 shrink-0 place-items-center rounded-lg text-foreground",
                      tint,
                    )}
                  >
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <span>
                    <span className="flex flex-wrap items-center gap-2 text-base font-bold">
                      {label}
                      {keys?.map((key) => (
                        <Kbd key={key} className="hidden @4xl:inline-flex">
                          {key}
                        </Kbd>
                      ))}
                    </span>
                    <span className="block text-pretty text-sm font-normal text-muted-foreground">
                      {detail}
                    </span>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      </AppPageContainer>
    </main>
  );
}
