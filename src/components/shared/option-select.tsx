"use client";

import type { IconComponent } from "@/components/shared/icon-component";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  icon?: IconComponent;
}

type OptionSelectProps<T extends string> = {
  value: T;
  options: readonly SelectOption<T>[];
  onValueChange: (value: T) => void;
  size?: "sm" | "default";
  disabled?: boolean;
  /** Trigger classes, such as a width. */
  className?: string;
} & (
  | { id: string; "aria-label"?: string }
  | { id?: undefined; "aria-label": string }
);

/**
 * Pick-one dropdown whose trigger shows the chosen option from the first
 * render. A bare `SelectValue` copies the label from the list only once
 * mounted, so server-rendered pages showed a blank control until hydration.
 *
 * @example
 * <OptionSelect aria-label="Rows" value="25" options={[{ value: "25", label: "25" }]} onValueChange={setRows} />
 */
export function OptionSelect<T extends string>({
  id,
  value,
  options,
  onValueChange,
  "aria-label": ariaLabel,
  size,
  disabled,
  className,
}: Readonly<OptionSelectProps<T>>) {
  const selected = options.find((option) => option.value === value);

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        const option = options.find((candidate) => candidate.value === next);
        if (option) onValueChange(option.value);
      }}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        size={size}
        className={className}
        aria-label={ariaLabel}
      >
        <SelectValue>
          {selected ? <OptionContent option={selected} /> : null}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            <OptionContent option={option} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function OptionContent<T extends string>({
  option,
}: Readonly<{ option: SelectOption<T> }>) {
  const Icon = option.icon;
  return (
    <>
      {Icon ? <Icon aria-hidden /> : null}
      {option.label}
    </>
  );
}
