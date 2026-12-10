"use client";

import { createContext, type ReactNode, useContext } from "react";
import { FieldLabel, FieldTitle } from "@/components/ui/field";

/**
 * Active settings search query (already lowercased), shared so pages and rows
 * can self-filter. Empty string means "not searching" — show everything.
 */
const SettingsSearchContext = createContext("");

export function SettingsSearchProvider({
  query,
  children,
}: Readonly<{ query: string; children: ReactNode }>) {
  return (
    <SettingsSearchContext.Provider value={query.trim().toLowerCase()}>
      {children}
    </SettingsSearchContext.Provider>
  );
}

function useSettingsSearch() {
  return useContext(SettingsSearchContext);
}

const HIDE_EMPTY_WHEN_FILTERING =
  "[&[data-filtering]:not(:has([data-slot=settings-row]))]:hidden";

/**
 * One settings section: a page title above its groups. While a search is
 * active the title hides so matching rows read as one list, and a section
 * with no matching rows hides entirely.
 *
 * @example
 * <SettingsPage title="Appearance">
 *   <SettingsGroup><SettingsRow title="Theme" … /></SettingsGroup>
 * </SettingsPage>
 */
export function SettingsPage({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  const query = useSettingsSearch();
  return (
    <section
      data-filtering={query ? "" : undefined}
      className={`space-y-6 ${HIDE_EMPTY_WHEN_FILTERING}`}
    >
      {query ? null : (
        <h2 className="hidden text-xl font-semibold tracking-tight sm:block">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

/**
 * Rows separated by dividers, under an optional muted label. The group
 * hides itself when search filters out every row.
 */
export function SettingsGroup({
  title,
  children,
}: Readonly<{ title?: string; children: ReactNode }>) {
  const query = useSettingsSearch();
  return (
    <div
      data-filtering={query ? "" : undefined}
      className={HIDE_EMPTY_WHEN_FILTERING}
    >
      {title ? (
        <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
      ) : null}
      <div className="divide-y">{children}</div>
    </div>
  );
}

interface SettingsRowProps {
  title: string;
  /** What the setting does, or its current state. */
  description?: ReactNode;
  /** Id of the control the title labels, when the control is a form field. */
  htmlFor?: string;
  /** Extra terms (space-separated) the search should match this row on. */
  keywords?: string;
  /** The row's control or actions, aligned with the title. */
  control?: ReactNode;
  /** Richer content below the title, such as preview tiles. */
  children?: ReactNode;
}

/**
 * One setting: title and description on the left, its control on the right,
 * optional richer content below. The row removes itself when a search is
 * active and neither its title nor keywords match the query.
 *
 * @example
 * <SettingsRow title="Time zone" description="…" control={<Picker />} />
 */
export function SettingsRow({
  title,
  description,
  htmlFor,
  keywords,
  control,
  children,
}: Readonly<SettingsRowProps>) {
  const query = useSettingsSearch();
  if (query && !`${title} ${keywords ?? ""}`.toLowerCase().includes(query)) {
    return null;
  }

  return (
    <div data-slot="settings-row" className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-[1_1_14rem] space-y-1">
          {htmlFor ? (
            <FieldLabel htmlFor={htmlFor}>{title}</FieldLabel>
          ) : (
            <FieldTitle>{title}</FieldTitle>
          )}
          {description ? (
            <div className="text-sm text-muted-foreground">{description}</div>
          ) : null}
        </div>
        {control ? (
          <div className="flex flex-wrap items-center gap-2">{control}</div>
        ) : null}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}
