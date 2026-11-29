import type { ComponentProps } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";

// Adapted from shadcn/ui Native Select (MIT) with the Console icon set and focus token.
export function NativeSelect(props: ComponentProps<"select">) {
  return (
    <span data-slot="native-select-wrapper" className="relative block">
      <select
        {...props}
        data-slot="native-select"
        className="h-8 w-full min-w-0 appearance-none rounded-md border border-input bg-background px-3 pr-8 text-sm text-foreground shadow-xs outline-none focus-visible:border-foreground disabled:opacity-50"
      />
      <CaretDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}
