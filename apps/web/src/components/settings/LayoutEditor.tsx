import {
  DndContext,
  type DragMoveEvent,
  type DragStartEvent,
  DragOverlay,
  useDraggable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { T, useGT } from "gt-react";
import { ChevronDownIcon, GripVerticalIcon } from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "~/lib/utils";
import { SidebarPointerSensor } from "../Sidebar.pointer";
import { usePortalContainer } from "../ui/portal-container";
import { Button } from "../ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "../ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";

export function LayoutDialog({
  title,
  description,
  isDefault,
  reset,
  children,
}: {
  title: ReactNode;
  description: ReactNode;
  isDefault: boolean;
  reset: () => void;
  children: (sensorRef: RefObject<SidebarPointerSensor | null>) => ReactNode;
}) {
  const doneRef = useRef<HTMLButtonElement>(null);
  const sensorRef = useRef<SidebarPointerSensor | null>(null);
  return (
    <Dialog
      onOpenChange={(open) => {
        // The editor stays mounted during the exit transition.
        if (!open) sensorRef.current?.cancel();
      }}
    >
      <DialogTrigger
        render={<Button type="button" variant="outline" size="sm" className="w-full sm:w-40" />}
      >
        <T>Customize</T>
      </DialogTrigger>
      <DialogPopup className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogPanel>{children(sensorRef)}</DialogPanel>
        <DialogFooter variant="bare">
          <Button
            type="button"
            variant="ghost"
            disabled={isDefault}
            onClick={() => {
              reset();
              // Reset disables itself, which would drop focus out of the dialog.
              doneRef.current?.focus();
            }}
          >
            <T>Reset</T>
          </Button>
          <DialogClose render={<Button ref={doneRef} type="button" />}>
            <T>Done</T>
          </DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

export function LayoutPreview({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          <T>Preview</T>
        </span>
        {actions}
      </div>
      {/* The whole box scrolls, so the wheel works anywhere over the preview. */}
      <div className="flex max-h-96 justify-center overflow-y-auto overscroll-contain rounded-lg border border-border/60 bg-muted/60 px-4 py-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
    </>
  );
}

interface LayoutItem {
  key: string;
  name: string;
  icon?: ReactNode;
  spacer?: boolean;
  required?: boolean;
  form?: string;
  menu?: ReactNode;
}

export function LayoutEditor<Line extends string>({
  sensorRef,
  lines,
  onMove,
  preview,
  actions,
  help,
  children,
}: {
  sensorRef: RefObject<SidebarPointerSensor | null>;
  lines: ReadonlyArray<{ id: Line; label: string; items: ReadonlyArray<LayoutItem> }>;
  /** Returns the key to focus after the move. */
  onMove: (key: string, line: Line, index: number) => string | null;
  preview: ReactNode;
  actions?: ReactNode;
  help: ReactNode;
  children?: ReactNode;
}) {
  const gt = useGT();
  const portal = usePortalContainer();
  const items = lines.flatMap((line) => line.items);
  const find = (key: string | number) => items.find((item) => item.key === key);
  const nameOf = (key: string | number) => find(key)?.name ?? String(key);
  // Nothing moves while dragging: an insertion mark shows the drop spot, and the layout changes once
  // on drop. Positions are measured when the drag starts so the mark cannot shift its own target.
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const geometryRef = useRef<DragGeometry | null>(null);
  const releaseRef = useRef<{ x: number; y: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const focusKeyRef = useRef<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const targetAt = (key: string, point: { x: number; y: number }) => {
    const geometry = geometryRef.current;
    return geometry ? dropTargetAt(geometry, key, find(key)?.required, point) : null;
  };
  // Dragging is pointer only: the dialog keeps arrow keys from reaching a keyboard drag, so arrows
  // move a focused item directly instead.
  const sensors = useSensors(
    useSensor(SidebarPointerSensor, {
      distance: 4,
      onAttach: (sensor) => {
        sensorRef.current = sensor;
      },
      onFinish: () => {
        sensorRef.current = null;
      },
      // dnd-kit reports moves from an effect after rendering, so a quick release can end the drag
      // before the last move arrives. The drop aims at the release point itself.
      onDrop: (point) => {
        releaseRef.current = point;
        return false;
      },
    }),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Capture Escape before child popups and release the sensor when the editor unmounts.
  useLayoutEffect(() => {
    const cancelOnEscape = (event: KeyboardEvent) => {
      const sensor = sensorRef.current;
      if (event.key !== "Escape" || dragRef.current === null || sensor === null) return;
      event.preventDefault();
      event.stopPropagation();
      sensor.cancel();
    };
    window.addEventListener("keydown", cancelOnEscape, true);
    return () => {
      window.removeEventListener("keydown", cancelOnEscape, true);
      sensorRef.current?.cancel();
    };
  }, [sensorRef]);
  const updateDrag = (next: Drag | null) => {
    // Drop and Escape can arrive before React renders the latest drag state.
    dragRef.current = next;
    setDrag(next);
  };

  const handleDragStart = ({ active, activatorEvent }: DragStartEvent) => {
    geometryRef.current = rootRef.current ? measureGeometry(rootRef.current, activatorEvent) : null;
    updateDrag({ key: String(active.id), target: null });
  };
  const handleDragMove = ({ active, delta }: DragMoveEvent) => {
    const geometry = geometryRef.current;
    if (!geometry) return;
    const key = String(active.id);
    const target = targetAt(key, {
      x: geometry.origin.x + delta.x,
      y: geometry.origin.y + delta.y,
    });
    const current = dragRef.current;
    if (
      current?.key === key &&
      current.target?.line === target?.line &&
      current.target?.index === target?.index
    )
      return;
    updateDrag({ key, target });
  };
  const endDrag = () => {
    geometryRef.current = null;
    releaseRef.current = null;
    updateDrag(null);
  };
  const handleDragEnd = () => {
    const current = dragRef.current;
    const release = releaseRef.current;
    const target = current && release ? targetAt(current.key, release) : current?.target;
    const destination = lines.find((line) => line.id === target?.line);
    if (current && target && destination) onMove(current.key, destination.id, target.index);
    endDrag();
  };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A moved item remounts in its new line; refocus it before workspace focus recovery scrolls to an older control.
  useLayoutEffect(() => {
    const key = focusKeyRef.current;
    if (key === null) return;
    const element = rootRef.current?.querySelector<HTMLElement>(
      `[data-layout-key="${CSS.escape(key)}"]`,
    );
    if (!element) return;
    focusKeyRef.current = null;
    element.focus({ preventScroll: true });
  });

  const moveWithKey = (key: string, event: ReactKeyboardEvent) => {
    const lineIndex = lines.findIndex((line) => line.items.some((item) => item.key === key));
    const source = lines[lineIndex];
    if (!source || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const index = source.items.findIndex((item) => item.key === key);
    const item = source.items[index];
    const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
    const delta = event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1;
    const destination = vertical ? lines[lineIndex + delta] : source;
    if (!destination || !item || (destination.id === "hidden" && item.required)) return;
    const position = vertical ? Math.min(index, destination.items.length) : index + delta;
    if (!vertical && (position < 0 || position >= source.items.length)) return;
    const focus = onMove(key, destination.id, position);
    focusKeyRef.current = focus;
    setAnnouncement(
      item.spacer && destination.id === "hidden"
        ? gt`Removed ${{ item: item.name }}.`
        : gt`${{ item: item.name }} moved to ${{ line: destination.label }}, position ${{ position: position + 1 }} of ${{ count: destination.items.length + Number(vertical) }}.`,
    );
  };
  const draggedToken = drag ? find(drag.key) : undefined;
  return (
    <DndContext
      sensors={sensors}
      // Scrolling mid-drag would move everything away from the measured positions.
      autoScroll={false}
      accessibility={{
        screenReaderInstructions: {
          draggable: gt`Use the arrow keys to move this item: left and right within its line, up and down to another line.`,
        },
        announcements: {
          onDragStart: ({ active }) => gt`Picked up ${{ item: nameOf(active.id) }}.`,
          onDragOver: () => undefined,
          onDragMove: () => undefined,
          onDragEnd: ({ active }) =>
            dragRef.current?.target
              ? gt`Dropped ${{ item: nameOf(active.id) }}.`
              : gt`Put ${{ item: nameOf(active.id) }} back.`,
          onDragCancel: ({ active }) => gt`Put ${{ item: nameOf(active.id) }} back.`,
        },
      }}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onDragCancel={endDrag}
    >
      <div ref={rootRef} className="flex flex-col gap-5">
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>
        <section className="flex flex-col gap-2">{preview}</section>
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              <T>Layout · drag items to move them</T>
            </span>
            {actions}
          </div>
          <div className="flex flex-col gap-1.5">
            {lines.map(({ id, label, items }) => (
              <Lane
                key={id}
                line={id}
                label={label}
                tokens={items}
                draggingKey={drag?.key ?? null}
                insertAt={drag?.target?.line === id ? drag.target.index : null}
                refusesDrag={id === "hidden" && !!draggedToken?.required}
                onKeyMove={moveWithKey}
              />
            ))}
          </div>
        </section>
        <p className="-mt-3 text-muted-foreground text-xs">{help}</p>
        {children}
      </div>
      {/* The dialog animates with a transform, which would offset a fixed overlay inside it.
          Outside it, the overlay must let the release through, or the next click closes the dialog. */}
      {createPortal(
        <DragOverlay className="pointer-events-none" dropAnimation={null} zIndex={100}>
          {draggedToken ? <ItemChip token={draggedToken} lifted /> : null}
        </DragOverlay>,
        portal ?? document.body,
      )}
    </DndContext>
  );
}

function Lane(props: {
  line: string;
  label: string;
  tokens: ReadonlyArray<LayoutItem>;
  draggingKey: string | null;
  insertAt: number | null;
  refusesDrag: boolean;
  onKeyMove: (key: string, event: ReactKeyboardEvent) => void;
}) {
  const hidden = props.line === "hidden";
  // The insertion index skips the dragged item, matching how a move removes it first.
  const nodes: ReactNode[] = [];
  let position = 0;
  const marker = <span key="insert" aria-hidden className={INSERTION_MARK_CLASS_NAME} />;
  for (const token of props.tokens) {
    if (props.insertAt === position && token.key !== props.draggingKey) nodes.push(marker);
    if (token.key !== props.draggingKey) position++;
    nodes.push(
      <DraggableChip
        key={token.key}
        token={token}
        line={props.line}
        dragging={token.key === props.draggingKey}
        onKeyMove={props.onKeyMove}
      />,
    );
  }
  if (props.insertAt !== null && props.insertAt >= position) nodes.push(marker);
  return (
    <div
      data-layout-line={props.line}
      role="group"
      aria-label={props.label}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-lg px-3 py-1.5",
        hidden ? "border border-dashed border-border" : "bg-muted/50",
        props.insertAt !== null && "bg-accent/50 ring-1 ring-ring/50 ring-inset",
        props.refusesDrag && "opacity-50",
      )}
    >
      <span className="w-14 shrink-0 text-xs text-muted-foreground">{props.label}</span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {nodes}
        {hidden && props.tokens.length === 0 && props.insertAt === null ? (
          <span className="text-xs text-muted-foreground/70">
            <T>Drop an item here to hide it.</T>
          </span>
        ) : null}
      </div>
    </div>
  );
}

function DraggableChip(props: {
  token: LayoutItem;
  line: string;
  dragging: boolean;
  onKeyMove: (key: string, event: ReactKeyboardEvent) => void;
}) {
  const gt = useGT();
  const { attributes, listeners, setNodeRef } = useDraggable({ id: props.token.key });
  const name = props.token.name;
  const chip = (
    <span
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onKeyDown={(event) => props.onKeyMove(props.token.key, event)}
      data-layout-key={props.token.key}
      data-layout-item-line={props.line}
      aria-label={gt`Move ${{ item: name }}`}
      className={cn(
        "cursor-grab touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:cursor-grabbing",
        props.token.spacer && "min-w-16 flex-1",
        props.dragging && !props.token.form && "opacity-40",
      )}
    >
      <ItemChip token={props.token} joined={!!props.token.form} />
    </span>
  );
  if (props.token.spacer) return chip;
  const tooltip = (
    <Tooltip>
      <TooltipTrigger render={chip} />
      <TooltipPopup side="top">{name}</TooltipPopup>
    </Tooltip>
  );
  if (!props.token.form) return tooltip;
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center rounded-md border border-border bg-background pe-0.5",
        props.dragging && "opacity-40",
      )}
    >
      {tooltip}
      {props.token.menu}
    </span>
  );
}

export function LayoutFormMenu<Form extends string>(props: {
  name: string;
  value: Form;
  forms: readonly Form[];
  label: (form: Form) => string;
  onChange: (form: Form) => void;
}) {
  const gt = useGT();
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            type="button"
            size="icon-xs"
            variant="ghost-muted"
            aria-label={gt`Show ${{ item: props.name }} as`}
          />
        }
      >
        <ChevronDownIcon aria-hidden />
      </MenuTrigger>
      <MenuPopup align="start">
        <MenuGroup>
          <MenuGroupLabel>{gt`Show ${{ item: props.name }} as`}</MenuGroupLabel>
          <MenuRadioGroup value={props.value} onValueChange={props.onChange}>
            {props.forms.map((form) => (
              <MenuRadioItem key={form} value={form} closeOnClick>
                <span className="flex items-center gap-3">
                  <span className="flex-1">{props.label(form)}</span>
                  <span className="flex size-3.5 shrink-0">
                    <MenuRadioItemIndicator />
                  </span>
                </span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}

/** A chip names its item; the preview above shows how the sidebar draws it. */
function ItemChip(props: { token: LayoutItem; lifted?: boolean; joined?: boolean }) {
  if (props.token.spacer) {
    return (
      <span className="flex h-7 w-full items-center justify-center rounded-md border border-dashed border-muted-foreground/35 text-xs text-muted-foreground/60">
        <T context="flexible empty space in a layout">space</T>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex h-7 max-w-56 items-center gap-1.5 rounded-md border border-border bg-background ps-1 pe-2 text-xs",
        props.lifted && "shadow-md",
        props.joined && "h-6 border-0 bg-transparent pe-0.5",
      )}
    >
      <GripVerticalIcon aria-hidden className="size-3 shrink-0 text-muted-foreground/50" />
      <span className="flex min-w-0 items-center gap-1.5">
        {props.token.icon}
        <span className="min-w-0 truncate">{props.token.name}</span>
        {props.token.form ? (
          <span className="shrink-0 text-muted-foreground/70">{props.token.form}</span>
        ) : null}
      </span>
      {props.lifted && props.token.form ? (
        <ChevronDownIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      ) : null}
    </span>
  );
}

const INSERTION_MARK_CLASS_NAME =
  // Negative margins cancel the lane's gap, so the mark does not push items aside.
  "-mx-[4px] h-5 w-0.5 shrink-0 rounded-full bg-primary";

type DropTarget = { line: string; index: number };
type Drag = { key: string; target: DropTarget | null };

interface DragGeometry {
  origin: { x: number; y: number };
  lines: ReadonlyArray<{ line: string; rect: DOMRect }>;
  items: ReadonlyArray<{ key: string; line: string; rect: DOMRect }>;
}

function measureGeometry(root: HTMLElement, activatorEvent: Event): DragGeometry {
  const pointer = activatorEvent as PointerEvent;
  return {
    origin: { x: pointer.clientX ?? 0, y: pointer.clientY ?? 0 },
    lines: [...root.querySelectorAll<HTMLElement>("[data-layout-line]")].map((element) => ({
      line: element.dataset.layoutLine ?? "",
      rect: element.getBoundingClientRect(),
    })),
    items: [...root.querySelectorAll<HTMLElement>("[data-layout-key]")].map((element) => ({
      key: element.dataset.layoutKey ?? "",
      line: element.dataset.layoutItemLine ?? "",
      rect: element.getBoundingClientRect(),
    })),
  };
}

/** The lane under the pointer, and how many of its other items sit before the pointer. */
function dropTargetAt(
  geometry: DragGeometry,
  key: string,
  required: boolean | undefined,
  point: { x: number; y: number },
): DropTarget | null {
  const lane = geometry.lines.find(
    ({ rect }) => point.y >= rect.top - 4 && point.y <= rect.bottom + 4,
  );
  if (!lane) return null;
  if (lane.line === "hidden" && required) return null;
  const index = geometry.items.filter(
    (item) =>
      item.line === lane.line &&
      item.key !== key &&
      (item.rect.bottom < point.y ||
        (item.rect.top <= point.y && item.rect.left + item.rect.width / 2 < point.x)),
  ).length;
  return { line: lane.line, index };
}
