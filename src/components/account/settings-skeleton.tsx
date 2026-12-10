import type { ReactNode } from "react";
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
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-[1_1_14rem] space-y-2">
          <Skeleton className={cn("h-4", title)} />
          {descriptions.map((width) => (
            <Skeleton key={width} className={cn("h-3.5 max-w-full", width)} />
          ))}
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
      {heading ? <Skeleton className={cn("mb-1 h-4", heading)} /> : null}
      <div className="divide-y">{children}</div>
    </div>
  );
}

function ProfileGroupSkeleton() {
  return (
    <GroupSkeleton>
      <RowSkeleton title="w-24" control="h-9 w-full sm:w-64" />
      <RowSkeleton title="w-14" descriptions={["w-40"]} control="h-4 w-44" />
      <RowSkeleton
        title="w-20"
        descriptions={["w-64"]}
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
              title="w-32"
              descriptions={["w-64"]}
              control="h-9 w-24"
            />
          </GroupSkeleton>
          <GroupSkeleton heading="w-20">
            <RowSkeleton
              title="w-32"
              descriptions={["w-72", "w-56"]}
              control="h-9 w-28"
            />
            <RowSkeleton
              title="w-40"
              descriptions={["w-64"]}
              control="h-5 w-9 rounded-full"
            />
            <RowSkeleton
              title="w-32"
              descriptions={["w-64"]}
              control="h-9 w-32"
            />
          </GroupSkeleton>
        </>
      ) : (
        <>
          <ProfileGroupSkeleton />
          {section === "account" ? (
            <GroupSkeleton heading="w-24">
              <RowSkeleton
                title="w-28"
                descriptions={["w-72"]}
                control="h-9 w-32"
              />
            </GroupSkeleton>
          ) : null}
        </>
      )}
    </div>
  );
}
