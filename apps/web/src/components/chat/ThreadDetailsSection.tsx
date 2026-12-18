import type { LucideIcon } from "lucide-react";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { useShortStatusItem } from "./ShortStatusItem";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../../lib/utils";

export function ThreadDetailsSection({
  headingId,
  shortIcon,
  summary,
  title,
  actions,
  showHeading = true,
  children,
  ...props
}: Omit<ComponentProps<"section">, "className" | "style" | "title" | "aria-labelledby"> & {
  headingId: string;
  shortIcon?: LucideIcon;
  summary?: ReactNode;
  title: string;
  actions?: ReactNode;
  showHeading?: boolean;
}) {
  const section = (
    <section
      {...props}
      aria-labelledby={showHeading ? headingId : undefined}
      aria-label={showHeading ? undefined : title}
      className="flex items-center gap-1"
    >
      <div className={cn("flex items-center gap-1 ps-1.5", !showHeading && "hidden")}>
        <h3
          id={headingId}
          className="min-w-0 truncate text-2xs font-medium text-muted-foreground select-none"
        >
          {title}
        </h3>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
      {children}
    </section>
  );

  return shortIcon ? (
    <StatusSummary icon={shortIcon} title={title} summary={summary}>
      {section}
    </StatusSummary>
  ) : (
    section
  );
}

export function StatusSummary({
  icon: Icon,
  title,
  summary,
  children,
}: {
  icon: LucideIcon;
  title: string;
  summary?: ReactNode;
  children: ReactNode;
}) {
  const short = useShortStatusItem();
  if (!short) return children;
  return (
    <Popover>
      <SharedTooltipTrigger
        label={title}
        render={<PopoverTrigger render={<ThreadDetailsControl aria-label={title} />} />}
      >
        <Icon aria-hidden />
        {summary}
      </SharedTooltipTrigger>
      <PopoverPopup side="top" padding="compact" aria-label={title}>
        <div
          data-thread-status-bar
          className="@container/status flex w-max max-w-[min(42rem,85vw)] items-center overflow-x-auto whitespace-nowrap text-2xs"
        >
          {children}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
