"use client";

import { type ReactNode, useState } from "react";
import { AccountProfileCard } from "@/components/account/account-profile-card";
import { AppearanceCard } from "@/components/account/appearance-card";
import { DangerZoneCard } from "@/components/account/danger-zone-card";
import { FlashcardOptimizationCard } from "@/components/account/flashcard-optimization-card";
import { NewCardsPerDayCard } from "@/components/account/new-cards-per-day-card";
import {
  SettingsGroup,
  SettingsPage,
  SettingsSearchProvider,
} from "@/components/account/settings-section";
import {
  type SettingsSection,
  type SettingsSectionId,
  settingsSections,
} from "@/components/account/settings-sections";
import {
  SettingsSectionSkeleton,
  type SettingsSkeletonSection,
} from "@/components/account/settings-skeleton";
import { SoundEffectsCard } from "@/components/account/sound-effects-card";
import { TimeZoneCard } from "@/components/account/time-zone-card";
import { sidebarRowTone } from "@/components/navbar/sidebar-nav-row";
import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AccountSettings } from "@/features/account/types";
import { cn } from "@/lib/utils";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeSection: SettingsSectionId;
  onSelectSection: (section: SettingsSectionId) => void;
  settings: AccountSettings | undefined;
  isLoading: boolean;
  onRetry: () => void;
}

/**
 * Settings overlay: a sidebar (search and section list) on the left and either
 * the active section's rows or cross-section search results on the right.
 *
 * @example
 * <SettingsDialog open={open} onOpenChange={setOpen} activeSection="account"
 *   onSelectSection={setSection} settings={data} isLoading={isPending}
 *   onRetry={refetch} />
 */
export function SettingsDialog({
  open,
  onOpenChange,
  activeSection,
  onSelectSection,
  settings,
  isLoading,
  onRetry,
}: Readonly<SettingsDialogProps>) {
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setQuery("");
    }
    onOpenChange(nextOpen);
  }

  function handleSelectSection(section: SettingsSectionId) {
    setQuery("");
    onSelectSection(section);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        // Lines up with the title row.
        closeButtonClassName="top-2 right-2 sm:top-3.5 sm:right-3.5"
        className="flex h-dvh w-full max-w-full flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:h-[85vh] sm:max-h-[42rem] sm:max-w-4xl sm:flex-row sm:rounded-lg sm:border"
      >
        <SettingsSidebar
          sections={settingsSections}
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          query={query}
          onQueryChange={setQuery}
        />
        <div className="min-w-0 flex-1 overflow-y-auto p-4 sm:px-8 sm:py-7">
          <DialogDescription className="sr-only">
            Manage your account, appearance, and flashcard settings.
          </DialogDescription>
          <SettingsSearchProvider query={query}>
            {searching && (
              <h2 className="mb-4 text-base font-semibold tracking-tight">
                {`"${query.trim()}"`}
              </h2>
            )}
            <SettingsSectionContent
              activeSection={searching ? "all" : activeSection}
              settings={settings}
              isLoading={isLoading}
              onRetry={onRetry}
            />
          </SettingsSearchProvider>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface SettingsSidebarProps {
  sections: SettingsSection[];
  activeSection: SettingsSectionId;
  onSelectSection: (section: SettingsSectionId) => void;
  query: string;
  onQueryChange: (query: string) => void;
}

function SettingsSidebar({
  sections,
  activeSection,
  onSelectSection,
  query,
  onQueryChange,
}: Readonly<SettingsSidebarProps>) {
  const searching = query.trim().length > 0;
  return (
    <nav className="flex shrink-0 flex-col border-b bg-sidebar p-2 sm:w-56 sm:border-r sm:border-b-0 sm:p-3">
      {/* h-9 lines the title up with the close button beside it. */}
      <DialogTitle className="mb-2 flex h-9 items-center px-2">
        Settings
      </DialogTitle>
      <SearchInput
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onClear={() => onQueryChange("")}
        placeholder="Search settings…"
        aria-label="Search settings"
        className="px-1 sm:px-0"
      />
      {searching ? null : (
        <div className="mt-2 flex gap-1 sm:mt-3 sm:grid sm:gap-0.5">
          {sections.map((section) => {
            const Icon = section.icon;
            const active = section.id === activeSection;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => onSelectSection(section.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 flex-1 items-center justify-center gap-2 rounded-md px-2 text-left text-sm font-medium transition-colors sm:flex-none sm:justify-start sm:gap-2.5 sm:px-2.5",
                  sidebarRowTone(active),
                )}
              >
                <Icon aria-hidden className="size-4.5 shrink-0" />
                {section.label}
              </button>
            );
          })}
        </div>
      )}
    </nav>
  );
}

interface SettingsSectionContentProps {
  activeSection: SettingsSectionId | "all";
  settings: AccountSettings | undefined;
  isLoading: boolean;
  onRetry: () => void;
}

function SettingsSectionContent({
  activeSection,
  settings,
  isLoading,
  onRetry,
}: Readonly<SettingsSectionContentProps>) {
  const searching = activeSection === "all";
  const shows = (section: SettingsSectionId) =>
    searching || activeSection === section;

  const appearance = (
    <SectionPage id="appearance">
      <SettingsGroup>
        <AppearanceCard />
        <SoundEffectsCard />
      </SettingsGroup>
    </SectionPage>
  );

  // Appearance needs no account data, so it shows while settings load.
  if (activeSection === "appearance") return appearance;

  if (!settings) {
    const loading = (
      <SettingsLoadingState
        section={activeSection}
        isLoading={isLoading}
        onRetry={onRetry}
      />
    );
    return searching ? (
      loading
    ) : (
      <SectionPage id={activeSection}>{loading}</SectionPage>
    );
  }

  return (
    <div className="space-y-6">
      {shows("account") && (
        <SectionPage id="account">
          <SettingsGroup>
            <AccountProfileCard
              name={settings.name}
              email={settings.email}
              memberSince={settings.memberSince}
            />
            <TimeZoneCard
              timeZone={settings.timeZone}
              options={settings.timeZoneOptions}
            />
          </SettingsGroup>
          <SettingsGroup title="Danger zone" tone="danger">
            <DangerZoneCard />
          </SettingsGroup>
        </SectionPage>
      )}
      {searching && appearance}
      {shows("flashcards") && (
        <SectionPage id="flashcards">
          <SettingsGroup>
            <NewCardsPerDayCard newCardsPerDay={settings.newCardsPerDay} />
          </SettingsGroup>
          <SettingsGroup title="Scheduler">
            <FlashcardOptimizationCard settings={settings.fsrsOptimization} />
          </SettingsGroup>
        </SectionPage>
      )}
    </div>
  );
}

function SectionPage({
  id,
  children,
}: Readonly<{ id: SettingsSectionId; children: ReactNode }>) {
  const section = settingsSections.find((entry) => entry.id === id);
  if (!section) return null;
  return <SettingsPage title={section.label}>{children}</SettingsPage>;
}

function SettingsLoadingState({
  section,
  isLoading,
  onRetry,
}: Readonly<{
  section: SettingsSkeletonSection;
  isLoading: boolean;
  onRetry: () => void;
}>) {
  if (isLoading) {
    return <SettingsSectionSkeleton section={section} />;
  }

  return (
    <div
      role="status"
      className="flex h-40 flex-col items-center justify-center gap-2 text-sm text-muted-foreground"
    >
      <p>Couldn't load your settings.</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
