import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { useGT } from "gt-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import {
  THREAD_DETAILS_PANEL_ROW_CLASS,
  THREAD_DETAILS_PANEL_SELECT_ROW_CLASS,
  THREAD_DETAILS_PANEL_INLINE_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_PRIMARY_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_SECONDARY_CLASS,
  THREAD_DETAILS_PANEL_ICON_ACTION_CLASS,
  THREAD_DETAILS_PANEL_META_ACTION_CLASS,
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_SELECT_LABEL_CLASS,
  THREAD_DETAILS_PANEL_SELECT_ICON_CLASS,
} from "./threadDetailsPanelStyles";
import { ChevronDownIcon } from "lucide-react";

const parts = {
  row: THREAD_DETAILS_PANEL_ROW_CLASS,
  backgroundAgent: cn(
    THREAD_DETAILS_PANEL_ROW_CLASS,
    "group/subagent px-2 data-popup-open:bg-black/[0.035] dark:data-popup-open:bg-white/[0.08]",
  ),
  inlinePrimary: cn(
    THREAD_DETAILS_PANEL_INLINE_CLASS,
    "flex-1 justify-start hover:text-foreground max-sm:h-auto max-sm:min-h-8 max-sm:py-1.5",
  ),
  inlineMeta: cn(THREAD_DETAILS_PANEL_INLINE_CLASS, "w-8 justify-center"),
  title: cn(
    THREAD_DETAILS_PANEL_ROW_CLASS,
    "h-auto min-h-8 items-start pt-1.5 pb-0 disabled:opacity-100 sm:h-auto [&>svg]:mt-px",
  ),
  heading: cn(THREAD_DETAILS_PANEL_ROW_CLASS, "border-0 pe-1.5"),
  checks: cn(THREAD_DETAILS_PANEL_META_ACTION_CLASS, "ms-7 min-w-0 border-0 ps-2 font-normal"),
  select: THREAD_DETAILS_PANEL_SELECT_ROW_CLASS,
  primary: THREAD_DETAILS_PANEL_SPLIT_PRIMARY_CLASS,
  secondary: THREAD_DETAILS_PANEL_SPLIT_SECONDARY_CLASS,
  icon: THREAD_DETAILS_PANEL_ICON_ACTION_CLASS,
  meta: THREAD_DETAILS_PANEL_META_ACTION_CLASS,
};

export function ThreadDetailsControl({
  panel = true,
  part = "row",
  multiline = false,
  tone = "default",
  className,
  children,
  size = "default",
  variant = "default",
  render,
  ...props
}: ComponentProps<typeof Button> & {
  panel?: boolean;
  part?: keyof typeof parts;
  multiline?: boolean;
  tone?: "default" | "muted" | "primary" | "destructive";
}) {
  const control = useRender({
    defaultTagName: "button",
    render,
    props: mergeProps<"button">(
      {
        type: render ? undefined : "button",
        // The touch target stays centered within the panel's 32px rows; spilling past them makes scrolling lists overflow.
        className: cn(
          "relative inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap border outline-none transition-[box-shadow,scale] [&:not([aria-haspopup]):not(:disabled):not([aria-disabled=true])]:will-change-[scale] [&:active:not([aria-haspopup])]:scale-[0.97] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:size-full pointer-coarse:after:min-h-8 pointer-coarse:after:min-w-8 pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 disabled:pointer-events-none disabled:opacity-64 aria-disabled:cursor-not-allowed aria-disabled:opacity-64 [&_svg]:shrink-0",
          parts[part],
          multiline && "h-auto min-h-8 py-1.5 disabled:opacity-100 sm:h-auto",
          tone === "muted" && "text-muted-foreground hover:text-foreground/80",
          tone === "primary" &&
            // The row surface forces a faint hover fill with !important; the pill keeps its own.
            "bg-black/[0.035] text-foreground/80 hover:text-foreground hover:!bg-black/[0.06] data-pressed:!bg-black/[0.06] dark:bg-white/[0.08] dark:hover:!bg-white/[0.12] dark:data-pressed:!bg-white/[0.12]",
          tone === "destructive" &&
            "text-destructive hover:text-destructive data-pressed:text-destructive",
          // Keep the inset focus ring clear of the 20px PR labels.
          (part === "heading" ||
            part === "checks" ||
            (part === "meta" && (tone === "primary" || tone === "destructive"))) &&
            "h-5 focus-visible:ring-1 focus-visible:ring-offset-0 pointer-coarse:h-8",
          part === "meta" &&
            tone === "destructive" &&
            "bg-destructive/10 hover:!bg-destructive/16 data-pressed:!bg-destructive/16 dark:hover:!bg-destructive/16 dark:data-pressed:!bg-destructive/16",
          className,
          "in-data-thread-status-bar:h-6 in-data-thread-status-bar:min-h-0 in-data-thread-status-bar:w-auto in-data-thread-status-bar:max-w-64 in-data-thread-status-bar:items-center in-data-thread-status-bar:rounded in-data-thread-status-bar:py-0 in-data-thread-status-bar:text-2xs in-data-thread-status-bar:font-normal in-data-thread-status-bar:[&_svg]:size-3.5 in-data-thread-status-bar:pointer-coarse:after:min-h-0 in-data-thread-status-bar:pointer-coarse:after:min-w-0",
          part === "secondary" &&
            "in-data-thread-status-bar:w-5 in-data-thread-status-bar:pointer-coarse:w-6",
          part === "icon" && "in-data-thread-status-bar:w-6",
          part === "checks" && "in-data-thread-status-bar:ms-0",
        ),
      },
      props,
      {
        children:
          part === "select" ? (
            <>
              <span data-slot="select-label" className={THREAD_DETAILS_PANEL_SELECT_LABEL_CLASS}>
                {children}
              </span>
              <span data-slot="select-icon" className={THREAD_DETAILS_PANEL_SELECT_ICON_CLASS}>
                <ChevronDownIcon className={THREAD_DETAILS_PANEL_CHEVRON_CLASS} />
              </span>
            </>
          ) : (
            children
          ),
      },
    ),
  });
  if (!panel) {
    return (
      <Button
        {...props}
        render={render}
        size={multiline ? "sm-multiline" : size}
        variant={variant}
        className={className}
      >
        {children}
      </Button>
    );
  }
  return control;
}

export function ThreadDetailsLinksTrigger({
  remaining,
  children,
  ...props
}: ComponentProps<typeof PopoverTrigger> & { remaining: number }) {
  const gt = useGT();
  const more = gt`+ ${{ count: remaining }} more`;
  return (
    <PopoverTrigger {...props} aria-description={more}>
      {children}
      <span className="shrink-0 text-muted-foreground">{more}</span>
    </PopoverTrigger>
  );
}

export function ThreadDetailsLinks({
  title,
  children,
  renderList,
}: {
  title: string;
  children: ReactNode;
  renderList: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {children}
      <PopoverPopup side="top" align="start" width="lg" padding="none">
        <div className="max-h-[min(24rem,var(--available-height))] overflow-y-auto p-1">
          <div className="px-2 py-2">
            <PopoverTitle>{title}</PopoverTitle>
          </div>
          {renderList(() => setOpen(false))}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
