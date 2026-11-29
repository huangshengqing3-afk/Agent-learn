import type { ComponentProps } from "react";
import * as Primitive from "@radix-ui/react-dialog";
import { XIcon } from "@phosphor-icons/react";

// shadcn/ui registry, new-york-v4/dialog (MIT). Use the Console's neutral tokens and icons.
export const Dialog = Primitive.Root;
export const DialogTitle = Primitive.Title;
export function DialogContent({
  children,
  closeLabel,
  showCloseButton = true,
  ...props
}: ComponentProps<typeof Primitive.Content> & {
  closeLabel: string;
  showCloseButton?: boolean;
}) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay
        data-slot="dialog-overlay"
        className="fixed inset-0 z-50 bg-black/36"
      />
      <Primitive.Content
        {...props}
        data-slot="dialog-content"
        aria-describedby={undefined}
        className="fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[32.5rem] -translate-x-1/2 -translate-y-1/2 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg outline-none"
      >
        {children}
        {showCloseButton && (
          <Primitive.Close
            data-slot="dialog-close"
            aria-label={closeLabel}
            className="absolute top-4 right-4 grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline"
          >
            <XIcon size={16} />
          </Primitive.Close>
        )}
      </Primitive.Content>
    </Primitive.Portal>
  );
}
