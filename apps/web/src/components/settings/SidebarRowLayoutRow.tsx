import { T, useGT, useMessages } from "gt-react";
import {
  BotIcon,
  ClockIcon,
  FolderIcon,
  GitBranchIcon,
  LaptopIcon,
  PlusIcon,
  ShuffleIcon,
  CpuIcon,
  SquareDashedIcon,
  TerminalIcon,
  TypeIcon,
} from "lucide-react";
import { type RefObject, useRef, useState } from "react";
import { LayoutDialog, LayoutEditor, LayoutPreview, LayoutFormMenu } from "./LayoutEditor";
import { useAtomValue } from "@effect/atom-react";
import { ProviderInstanceId } from "@t3tools/contracts";

import * as Schema from "effect/Schema";

import { getLocalStorageItem } from "../../hooks/useLocalStorage";
import { useSupportsMultiplePullRequests } from "../../hooks/useSupportsMultiplePullRequests";
import { useSidebarProjectGroups } from "../../hooks/useSidebarProjectGroups";
import {
  resolveInitialThreadSidebarWidth,
  THREAD_SIDEBAR_WIDTH_STORAGE_KEY,
} from "../threadSidebarWidth";
import {
  useEnvironmentIdentities,
  useEnvironmentMachines,
  usePrimaryEnvironmentId,
} from "../../state/environments";
import { projectGroupsSpanEnvironments } from "../../sidebarProjectGrouping";
import { sidebarProviderEntriesAtom } from "../Sidebar";
import type { SidebarPointerSensor } from "../Sidebar.pointer";
import { SidebarThreadRow } from "../sidebar/SidebarThreadRow";
import {
  previewThreads,
  seededPreviewRandom,
} from "@t3tools/client-runtime/thread-row-preview-threads";

import { cn } from "~/lib/utils";
import { localSidebarRowLayoutSetAt } from "../../hooks/useDefaultTheme";
import { updateClientSettings, useClientSettings } from "../../hooks/useSettings";
import { IssueGlyph } from "../issue/issuePresentation";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import {
  DEFAULT_SIDEBAR_ROW_LAYOUT,
  SIDEBAR_ROW_ITEMS,
  type SidebarRowItemForm,
  type SidebarRowItemId,
  type SidebarRowLayout,
  type SidebarRowLine,
  findSidebarRowToken,
  insertSidebarRowSpacer,
  isDefaultSidebarRowLayout,
  moveSidebarRowToken,
  resolveSidebarRowLayout,
  setSidebarRowLineKept,
  setSidebarRowTokenForm,
  sidebarRowItemForms,
  storedSidebarRowLayout,
} from "../sidebar/sidebarRowLayout";
import { Button } from "../ui/button";
import { Radio, RadioGroup } from "../ui/radio-group";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

function saveLayout(layout: SidebarRowLayout) {
  updateClientSettings({
    sidebarRowLayout: storedSidebarRowLayout(layout),
    sidebarRowLayoutSetAt: localSidebarRowLayoutSetAt(),
  });
}

function useItemLabel() {
  const m = useMessages();
  return (id: SidebarRowItemId) =>
    m(SIDEBAR_ROW_ITEMS.find((item) => item.id === id)?.label ?? SIDEBAR_ROW_ITEMS[0].label);
}

export function SidebarRowLayoutRow() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const isDefault = isDefaultSidebarRowLayout(
    resolveSidebarRowLayout(useClientSettings((settings) => settings.sidebarRowLayout)),
  );
  const reset = () => saveLayout(DEFAULT_SIDEBAR_ROW_LAYOUT);
  return (
    <SettingsRow
      {...searchableSetting("sidebar-row-layout")}
      description={gt`Choose what sidebar thread cards show, and where.`}
      resetAction={
        isDefault ? null : (
          <SettingResetButton
            ariaLabel={gt`Reset sidebar thread rows to default`}
            onClick={reset}
          />
        )
      }
      control={
        <LayoutDialog
          title={<T>Sidebar thread rows</T>}
          description={<T>Choose what each thread row shows, and where.</T>}
          isDefault={isDefault}
          reset={reset}
        >
          {(sensorRef) => <SidebarRowLayoutEditor sensorRef={sensorRef} />}
        </LayoutDialog>
      }
    />
  );
}

const LINES = ["top", "middle", "bottom", "hidden"] as const;

function SidebarRowLayoutEditor({
  sensorRef,
}: {
  sensorRef: RefObject<SidebarPointerSensor | null>;
}) {
  const gt = useGT();
  const label = useItemLabel();
  const layout = resolveSidebarRowLayout(
    useClientSettings((settings) => settings.sidebarRowLayout),
  );
  const lineLabels: Record<SidebarRowLine, string> = {
    top: gt({ context: "sidebar row line" })`Top`,
    middle: gt({ context: "sidebar row line" })`Middle`,
    bottom: gt({ context: "sidebar row line" })`Bottom`,
    hidden: gt({ context: "sidebar row items that are not shown" })`Hidden`,
  };

  const formLabel = useFormLabel();
  return (
    <LayoutEditor
      sensorRef={sensorRef}
      preview={<PreviewSidebar layout={layout} />}
      lines={LINES.map((line) => ({
        id: line,
        label: lineLabels[line],
        items: layout[line].map((token) => {
          const name = label(token.id);
          if (token.id === "spacer") return { key: token.key, name, spacer: true };
          const Icon = ITEM_ICONS[token.id];
          return {
            key: token.key,
            name,
            required: token.id === "title",
            icon: <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />,
            ...(token.form
              ? {
                  form: formLabel(token.form),
                  menu: (
                    <LayoutFormMenu
                      name={name}
                      forms={sidebarRowItemForms(token.id)}
                      value={token.form}
                      label={formLabel}
                      onChange={(form) =>
                        saveLayout(setSidebarRowTokenForm(layout, token.key, form))
                      }
                    />
                  ),
                }
              : {}),
          };
        }),
      }))}
      onMove={(key, line, index) => {
        const next = moveSidebarRowToken(layout, key, line, index);
        saveLayout(next);
        // Saving renumbers spacers. Follow the moved token, or its neighbor if it was removed.
        const saved = resolveSidebarRowLayout(storedSidebarRowLayout(next));
        const source = findSidebarRowToken(layout, key);
        if (line === "hidden" && source?.token.id === "spacer") {
          const remaining = saved[source.line];
          return (remaining[source.index] ?? remaining[source.index - 1])?.key ?? null;
        }
        return saved[line][index]?.key ?? key;
      }}
      actions={
        <Button
          type="button"
          size="xs"
          variant="ghost-muted"
          onClick={() =>
            saveLayout(insertSidebarRowSpacer(layout, "bottom", Number.POSITIVE_INFINITY).layout)
          }
        >
          <PlusIcon aria-hidden />
          <T context="flexible empty space in a layout">Spacer</T>
        </Button>
      }
      help={
        <T>
          A thread's status, such as Working or Done, shows in place of its time. With the time
          hidden, the status stays at the end of the top line.
        </T>
      }
    >
      <RowHeightChoice layout={layout} />
    </LayoutEditor>
  );
}

/** What each form is called, for the chip and its menu. */
function useFormLabel() {
  const gt = useGT();
  return (form: SidebarRowItemForm) =>
    form === "compact"
      ? gt`Icon only`
      : form === "wide"
        ? gt`Icon and name`
        : form === "truncate"
          ? gt({ context: "thread title stays on one line" })`One line`
          : gt({ context: "thread title may wrap" })`Wrap to two lines`;
}

const noop = () => {};
const EMPTY_PROVIDER_ENTRIES = new Map<string, never>();

const PREVIEW_MIN_WIDTH = 13 * 16;

function readSidebarWidth() {
  try {
    return resolveInitialThreadSidebarWidth(
      getLocalStorageItem(THREAD_SIDEBAR_WIDTH_STORAGE_KEY, Schema.Finite),
    );
  } catch {
    return resolveInitialThreadSidebarWidth(null);
  }
}

/** Drags the preview's right edge like the sidebar's own resize handle; the column is centered,
 *  so it grows by twice the pointer's travel. Arrow keys step it, double-click resets it. */
function PreviewWidthHandle(props: {
  width: number;
  onWidthChange: (width: number) => void;
  onReset: () => void;
}) {
  const gt = useGT();
  const dragRef = useRef<{ x: number; width: number } | null>(null);
  // The column cannot outgrow the preview box, so neither can the width it is given.
  const fit = (handle: HTMLElement, width: number) => {
    const box = handle.parentElement?.parentElement;
    const room = box ? box.clientWidth - 32 : Number.POSITIVE_INFINITY;
    props.onWidthChange(Math.min(width, room));
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={gt`Preview width`}
      aria-valuenow={props.width}
      tabIndex={0}
      className="absolute inset-y-0 -end-2 w-3 cursor-col-resize touch-none rounded-sm outline-none after:absolute after:inset-y-2 after:start-1/2 after:w-0.5 after:-translate-x-1/2 after:rounded-full after:bg-border hover:after:bg-primary/60 focus-visible:after:bg-primary"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { x: event.clientX, width: props.width };
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (drag) fit(event.currentTarget, drag.width + (event.clientX - drag.x) * 2);
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      onDoubleClick={props.onReset}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        fit(event.currentTarget, props.width + (event.key === "ArrowRight" ? 16 : -16));
      }}
    />
  );
}

/** Sample threads drawn by the sidebar's own row, so the preview cannot drift from the sidebar. */
function PreviewSidebar(props: { layout: SidebarRowLayout }) {
  const gt = useGT();
  const m = useMessages();
  const environmentId = usePrimaryEnvironmentId();
  const multiplePullRequestsSupported = useSupportsMultiplePullRequests(environmentId);
  const environments = useEnvironmentIdentities();
  const machines = useEnvironmentMachines();
  const providerEntries = useAtomValue(sidebarProviderEntriesAtom);
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const spansEnvironments = projectGroupsSpanEnvironments(useSidebarProjectGroups());
  const [several, setSeveral] = useState<boolean | null>(null);
  const [seed, setSeed] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Starts at the sidebar's own width, so the preview wraps and truncates where the sidebar does.
  const [width, setWidth] = useState(readSidebarWidth);
  const [now] = useState(() => Date.now());
  if (environmentId === null) return null;
  const entries = providerEntries.get(environmentId) ?? EMPTY_PROVIDER_ENTRIES;
  const threads = previewThreads({
    environmentId,
    providerInstanceId: ProviderInstanceId.make(entries.keys().next().value ?? "codex"),
    resolve: m,
    now,
    random: seed === null ? null : seededPreviewRandom(seed),
  });
  // With several machines, some sample threads run on a second one.
  const showsEnvironments = several ?? spansEnvironments;
  const { layout } = props;
  const localLabel =
    environments.find((environment) => environment.environmentId === environmentId)?.label ?? null;
  return (
    <LayoutPreview
      actions={
        <span className="flex flex-wrap items-center gap-1">
          {[false, true].map((value) => (
            <Button
              key={String(value)}
              type="button"
              size="xs"
              variant={showsEnvironments === value ? "secondary" : "ghost-muted"}
              aria-pressed={showsEnvironments === value}
              onClick={() => setSeveral(value)}
            >
              {value ? gt`Multiple environments` : gt`One environment`}
            </Button>
          ))}
          <Button
            type="button"
            size="xs"
            variant="ghost-muted"
            onClick={() => setSeed(Math.floor(Math.random() * 2 ** 32))}
          >
            <ShuffleIcon aria-hidden />
            <T context="make a new random set of sample threads">Randomize</T>
          </Button>
        </span>
      }
    >
      <div
        className="relative h-fit max-w-full shrink-0 rounded-md bg-sidebar text-sidebar-foreground"
        style={{ width }}
      >
        {/* Rows hover like the sidebar's, but a click only selects one: caught here before
              any row control (Settle, Snooze, a pull request link) can act on a sample thread. */}
        <ul
          role="presentation"
          className="flex flex-col p-1"
          onClickCapture={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const row = (event.target as Element).closest<HTMLElement>("[data-thread-item]");
            const id = row?.dataset.threadItem?.split(":").at(-1) ?? null;
            setSelectedId((current) => (current === id ? null : id));
          }}
          onContextMenuCapture={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onDoubleClickCapture={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          {threads.map((sample) => (
            <SidebarThreadRow
              key={sample.thread.id}
              preview
              thread={sample.thread}
              variant="card"
              layout={layout}
              variantAction="settle"
              settlementSupported
              snoozeSupported
              pinningSupported
              multiplePullRequestsSupported={multiplePullRequestsSupported}
              isPinned={sample.pinned}
              dropVerb={null}
              dragOverPinned={false}
              sweepAction={null}
              snoozeWakeLabelText={null}
              wokeAt={sample.wokeAt}
              isActive={sample.thread.id === selectedId}
              isRouteThread={false}
              readOpensPullRequestsInRightPanel={() => false}
              jumpLabel={null}
              environmentLabel={
                showsEnvironments && sample.remote
                  ? gt({ context: "sample computer name" })`Studio Mac`
                  : localLabel
              }
              environmentMachine={
                showsEnvironments && sample.remote
                  ? "laptop"
                  : (machines.get(environmentId) ?? "server")
              }
              project={sample.project}
              projectDisplayName={sample.project.title}
              providerEntryByInstanceId={entries}
              timestampFormat={timestampFormat}
              onThreadClick={noop}
              onThreadActivate={noop}
              onStartRename={noop}
              onRenameTitleChange={noop}
              onCommitRename={noop}
              onCancelRename={noop}
              isRenaming={false}
              renamingTitle=""
              onContextMenu={noop}
              onSettle={noop}
              onActionSweepStart={noop}
              onUnsettle={noop}
              onSnooze={noop}
              onUnsnooze={noop}
              onUnpin={noop}
              onAcknowledgeWoke={noop}
            />
          ))}
        </ul>
        <PreviewWidthHandle
          width={width}
          onWidthChange={(next) => setWidth(Math.max(PREVIEW_MIN_WIDTH, Math.round(next)))}
          onReset={() => setWidth(readSidebarWidth())}
        />
      </div>
    </LayoutPreview>
  );
}

const ITEM_ICONS: Record<Exclude<SidebarRowItemId, "spacer">, typeof TypeIcon> = {
  title: TypeIcon,
  projectIcon: SquareDashedIcon,
  projectName: FolderIcon,
  environment: LaptopIcon,
  branch: GitBranchIcon,
  terminals: TerminalIcon,
  subagents: BotIcon,
  pullRequest: PullRequestGlyph.pullRequest,
  issues: IssueGlyph.issue,
  agents: CpuIcon,
  time: ClockIcon,
};

/** Two sketched choices: rows that fold empty lines, or rows that all keep every line. */
function RowHeightChoice(props: { layout: SidebarRowLayout }) {
  const gt = useGT();
  const fixed = props.layout.keepLines.length > 0;
  const setFixed = (kept: boolean) =>
    saveLayout(
      setSidebarRowLineKept(setSidebarRowLineKept(props.layout, "middle", kept), "bottom", kept),
    );
  return (
    <section className="flex flex-col gap-2">
      <span id="sidebar-row-height-label" className="text-xs text-muted-foreground">
        <T>Row height</T>
      </span>
      <RadioGroup
        aria-labelledby="sidebar-row-height-label"
        value={fixed ? "same" : "fit"}
        onValueChange={(value) => setFixed(value === "same")}
        className="grid grid-cols-1 sm:grid-cols-2"
      >
        {(["fit", "same"] as const).map((choice) => (
          <label
            key={choice}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-sm",
              (choice === "same") === fixed ? "border-ring/60 bg-accent/40" : "border-border",
            )}
          >
            <HeightSketch same={choice === "same"} />
            <Radio value={choice} />
            {choice === "same" ? gt`Same height` : gt`Fit each thread`}
          </label>
        ))}
      </RadioGroup>
    </section>
  );
}

// Lines each sketched thread has: one full, one with only a title, one without a last line.
const SKETCH_ROWS = [
  { key: "full", lines: [true, true, true] },
  { key: "title-only", lines: [false, true, false] },
  { key: "no-last-line", lines: [true, true, false] },
] as const;
const SKETCH_LINES = ["project", "title", "details"] as const;
const SKETCH_LINE_WIDTHS = ["w-3/5", "w-full", "w-4/5"] as const;

function HeightSketch(props: { same: boolean }) {
  // Fit each thread drops a thread's empty lines; Same height keeps them as blank space.
  return (
    <span
      aria-hidden
      className="flex w-24 shrink-0 flex-col gap-1 rounded-md bg-muted p-1.5 ring-1 ring-border ring-inset"
    >
      {SKETCH_ROWS.map(({ key, lines }) => (
        <span
          key={key}
          className="flex flex-col gap-1 rounded-sm bg-background px-2 py-1.5 ring-1 ring-border/70"
        >
          {SKETCH_LINES.map((name, line) =>
            lines[line] || props.same ? (
              <span
                key={name}
                className={cn(
                  "h-1 rounded-full",
                  SKETCH_LINE_WIDTHS[line],
                  lines[line] && (line === 1 ? "bg-foreground/70" : "bg-muted-foreground/50"),
                )}
              />
            ) : null,
          )}
        </span>
      ))}
    </span>
  );
}
