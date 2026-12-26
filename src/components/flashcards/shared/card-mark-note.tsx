import type { IconComponent } from "@/components/shared/icon-component";

interface CardMarkNoteProps {
  icon: IconComponent;
  label: string;
}

/**
 * A card's mark (archived or study later) as quiet metadata.
 *
 * @example <CardMarkNote icon={ClockIcon} label="Study later" />
 */
export function CardMarkNote({
  icon: Icon,
  label,
}: Readonly<CardMarkNoteProps>) {
  return (
    <p className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
      <Icon aria-hidden className="size-4" />
      {label}
    </p>
  );
}
