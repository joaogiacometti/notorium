import type { ReactNode } from "react";
import {
  SETTINGS_GROUP_CARD,
  SETTINGS_GROUP_LABEL,
} from "@/components/account/settings-section";
import type { SettingsSectionId } from "@/components/account/settings-sections";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type SettingsSkeletonSection =
  | Exclude<SettingsSectionId, "appearance">
  | "all";

function RowSkeleton({
  title,
  descriptions = [],
  control,
}: Readonly<{ title: string; descriptions?: string[]; control: string }>) {
  return (
    <div className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        {/* Line boxes match the row's title and description text. */}
        <div className="min-w-0 flex-[1_1_12rem] space-y-1">
          <div className="flex h-4.75 items-center">
            <Skeleton className={cn("h-4", title)} />
          </div>
          {descriptions.length > 0 ? (
            <div>
              {descriptions.map((width) => (
                <div key={width} className="flex h-5 items-center">
                  <Skeleton className={cn("h-3.5 max-w-full", width)} />
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <Skeleton className={control} />
      </div>
    </div>
  );
}

function GroupSkeleton({
  heading,
  children,
}: Readonly<{ heading?: string; children: ReactNode }>) {
  return (
    <div>
      {heading ? (
        <div className={cn(SETTINGS_GROUP_LABEL, "flex h-4 items-center")}>
          <Skeleton className={cn("h-3", heading)} />
        </div>
      ) : null}
      <div className={SETTINGS_GROUP_CARD}>{children}</div>
    </div>
  );
}

function ProfileGroupSkeleton() {
  return (
    <GroupSkeleton>
      <RowSkeleton title="w-21" control="h-9 w-full sm:w-64" />
      <RowSkeleton title="w-9" descriptions={["w-40"]} control="h-5 w-43" />
      <RowSkeleton
        title="w-16"
        descriptions={["w-72", "w-48"]}
        control="h-9 w-full sm:w-64"
      />
    </GroupSkeleton>
  );
}

/**
 * Mirrors the loaded `SettingsGroup` / `SettingsRow` structure while account
 * settings are fetched so the dialog avoids layout jump.
 *
 * @example
 * <SettingsSectionSkeleton section="account" />
 */
export function SettingsSectionSkeleton({
  section,
}: Readonly<{ section: SettingsSkeletonSection }>) {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">Loading settings…</span>
      {section === "flashcards" ? (
        <>
          <GroupSkeleton>
            <RowSkeleton
              title="w-29"
              descriptions={["w-96"]}
              control="h-9 w-24"
            />
          </GroupSkeleton>
          <GroupSkeleton heading="w-20">
            <RowSkeleton
              title="w-30"
              descriptions={["w-96", "w-80", "w-56"]}
              control="h-9 w-30"
            />
            <RowSkeleton
              title="w-35"
              descriptions={["w-96"]}
              control="h-4.5 w-8 rounded-full"
            />
            <RowSkeleton
              title="w-27"
              descriptions={["w-96", "w-64"]}
              control="h-9 w-35"
            />
          </GroupSkeleton>
        </>
      ) : (
        <>
          <ProfileGroupSkeleton />
          {section === "account" ? (
            <GroupSkeleton heading="w-24">
              <RowSkeleton
                title="w-23"
                descriptions={["w-96"]}
                control="h-9 w-32"
              />
            </GroupSkeleton>
          ) : null}
        </>
      )}
    </div>
  );
}
