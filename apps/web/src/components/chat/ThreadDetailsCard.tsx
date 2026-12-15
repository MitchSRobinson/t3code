import { useGT } from "gt-react";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { useRef, useState, type MouseEventHandler, type ReactNode, type RefObject } from "react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { ScrollArea } from "../ui/scroll-area";
import { Popover, PopoverPopup, PopoverCreateHandle } from "../ui/popover";
import { selectThreadPanelOpen, useRightPanelStore } from "../../rightPanelStore";
import { useChatCanvas } from "./ChatCanvasContext";
import { requestWorkspaceFocus } from "../../lib/workspaceFocus";
import { useOwnerWindow } from "../../lib/ownerWindow";

export function ThreadDetailsCard({
  threadRef,
  anchor,
  handle,
  onContextMenu,
  children,
}: {
  threadRef: ScopedThreadRef;
  anchor: RefObject<Element | null>;
  handle: ReturnType<typeof PopoverCreateHandle>;
  onContextMenu?: MouseEventHandler<HTMLDivElement>;
  children: ReactNode;
}) {
  const gt = useGT();
  const ownerDocument = useOwnerWindow().document;
  const detailsArea = workspaceAreaProps("details", 3, gt`Thread details`);
  const canvas = useChatCanvas();
  const topInset = canvas?.detailsCardTopInset ?? 0;
  const cardRef = useRef<HTMLDivElement>(null);
  const [statusTrigger, setStatusTrigger] = useState<Element | null>(null);
  const bar = statusTrigger?.isConnected
    ? statusTrigger.closest<HTMLElement>("[data-thread-status-bar]")
    : null;
  const popoverOpen = useRightPanelStore((state) =>
    selectThreadPanelOpen(state.threadPanelVisibilityByThreadKey, threadRef, "popover"),
  );
  return (
    <Popover
      handle={handle}
      open={popoverOpen}
      onOpenChangeComplete={(open) => {
        if (!open) setStatusTrigger(null);
      }}
      onOpenChange={(open, details) => {
        if (open) setStatusTrigger(details.trigger ?? null);
        // Escape during a block drag cancels the drag, which listens on the document.
        if (
          !open &&
          details.reason === "escape-key" &&
          details.event.target instanceof Element &&
          details.event.target.closest("[aria-roledescription='sortable'][aria-pressed='true']")
        ) {
          details.cancel();
          details.allowPropagation();
          return;
        }
        const target =
          details.reason === "focus-out"
            ? (details.event as FocusEvent).relatedTarget
            : details.reason === "outside-press"
              ? details.event.target
              : null;
        if (!open && target instanceof Element && target.closest("[data-thread-find-bar]")) {
          details.cancel();
          return;
        }
        useRightPanelStore.getState().setThreadPanelOpen(threadRef, "popover", open);
      }}
    >
      <PopoverPopup
        {...detailsArea}
        role="dialog"
        data-workspace-focus-key={`details:${threadRef.environmentId}:${threadRef.threadId}`}
        initialFocus={() => {
          const block = statusTrigger?.getAttribute("data-status-block");
          const row =
            block &&
            cardRef.current?.querySelector<HTMLElement>(
              `[data-thread-details-block-id="${block}"] [data-thread-details-block]`,
            );
          const control =
            row && row.querySelector<HTMLElement>("button:not(:disabled), [tabindex='0']");
          if (control) return control;
          requestWorkspaceFocus({ area: "details" }, ownerDocument);
          return false;
        }}
        anchor={bar ?? anchor}
        align={bar && !statusTrigger?.closest("[data-status-end]") ? "start" : "end"}
        // Account for the find panel's 8px card padding.
        alignOffset={4}
        collisionAvoidance={{ side: "shift", align: "shift", fallbackAxisSide: "none" }}
        side={bar ? "top" : "bottom"}
        sideOffset={bar ? 0 : topInset}
        variant="panel"
        padding="none"
      >
        <div data-thread-details-panel="popover" data-density="full">
          <div
            className="dropdown-glass isolate contain-paint grid max-h-[min(calc(100dvh-6.5rem),calc(var(--available-height,100dvh)-1rem))] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl"
            onContextMenu={onContextMenu}
            ref={cardRef}
            data-thread-details-card
          >
            <ScrollArea scrollFade className="min-h-0">
              {children}
            </ScrollArea>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
