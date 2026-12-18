import { T, useGT, useMessages } from "gt-react";
import {
  BotIcon,
  ChevronDownIcon,
  Clock3Icon,
  CodeXmlIcon,
  CpuIcon,
  FileDiffIcon,
  FolderGitIcon,
  FoldersIcon,
  GitBranchIcon,
  HammerIcon,
  LaptopIcon,
  ListChecksIcon,
  LoaderIcon,
  MessagesSquareIcon,
  NetworkIcon,
  ServerIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import type { SidebarPointerSensor } from "../Sidebar.pointer";
import { LayoutDialog, LayoutEditor, LayoutPreview, LayoutFormMenu } from "./LayoutEditor";

import {
  getClientSettings,
  updateClientSettings,
  useClientSettings,
} from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { LinearIcon } from "../Icons";
import { IssueGlyph } from "../issue/issuePresentation";
import { ContextRing } from "../chat/ContextRing";
import {
  isDefaultStatusBar,
  isShortStatusItem,
  isDefaultThreadDetailsOrder,
  resolveThreadDetailsOrder,
  resolveThreadDetailsVisibility,
  RESET_THREAD_DETAILS_ITEMS,
  setThreadDetailsItem,
  setShortStatusItem,
  THREAD_DETAILS_ITEMS,
  type ThreadDetailsItemId,
} from "../chat/threadDetailsItems";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

function SampleContext() {
  return <ContextRing fill={48} />;
}

const icons = {
  environment: LaptopIcon,
  workspace: FolderGitIcon,
  branch: GitBranchIcon,
  pullRequests: PullRequestGlyph.pullRequest,
  issues: IssueGlyph.issue,
  changes: FileDiffIcon,
  repositories: FoldersIcon,
  servers: ServerIcon,
  automations: Clock3Icon,
  lineage: NetworkIcon,
  sideChats: MessagesSquareIcon,
  tasks: ListChecksIcon,
  context: SampleContext,
  machineLoad: CpuIcon,
  permissions: ShieldCheckIcon,
  working: LoaderIcon,
  agents: BotIcon,
  running: HammerIcon,
  openIn: CodeXmlIcon,
};
type Item = (typeof THREAD_DETAILS_ITEMS)[number];
const lanes = ["left", "right", "hidden"] as const;
type Lane = (typeof lanes)[number];
export function ThreadDetailsItemsRow() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const isDefault = useClientSettings(isDefaultStatusBar);
  const reset = () => updateClientSettings(RESET_THREAD_DETAILS_ITEMS);
  return (
    <SettingsRow
      {...searchableSetting("thread-details-items")}
      description={gt`Choose what the status bar shows, and where.`}
      resetAction={
        isDefault ? null : (
          <SettingResetButton ariaLabel={gt`Reset status bar to default`} onClick={reset} />
        )
      }
      control={
        <LayoutDialog
          title={<T>Status bar</T>}
          description={gt`Choose what the status bar shows, and where.`}
          isDefault={isDefault}
          reset={reset}
        >
          {(sensorRef) => <StatusBarEditor sensorRef={sensorRef} />}
        </LayoutDialog>
      }
    />
  );
}

function StatusBarEditor({
  sensorRef,
}: {
  sensorRef: React.RefObject<SidebarPointerSensor | null>;
}) {
  const gt = useGT();
  const m = useMessages();
  const order = useClientSettings(resolveThreadDetailsOrder);
  const visible = useClientSettings(resolveThreadDetailsVisibility);
  const short = useClientSettings((s) => s.threadDetailsShort);

  const groups: Record<Lane, Item[]> = { left: [], right: [], hidden: [] };
  const laneOf = (id: ThreadDetailsItemId) =>
    !visible[id] ? "hidden" : order.indexOf(id) < order.indexOf("spacer") ? "left" : "right";
  for (const id of order) {
    if (id !== "spacer")
      groups[laneOf(id)].push(THREAD_DETAILS_ITEMS.find((item) => item.id === id)!);
  }
  const labels = { left: gt`Left`, right: gt`Right`, hidden: gt`Hidden` };
  const forms = ["short", "full"] as const;
  const formLabel = (form: (typeof forms)[number]) => (form === "short" ? gt`Short` : gt`Full`);
  return (
    <LayoutEditor
      sensorRef={sensorRef}
      lines={lanes.map((id) => ({
        id,
        label: labels[id],
        items: groups[id].map((item) => {
          const name = m(item.label);
          const Icon = icons[item.id];
          const value = isShortStatusItem(short, item.id) ? "short" : "full";
          return {
            key: item.id,
            name,
            icon: <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />,
            form: formLabel(value),
            menu: (
              <LayoutFormMenu
                name={name}
                value={value}
                forms={forms}
                label={formLabel}
                onChange={(form) => {
                  void updateClientSettings({
                    threadDetailsShort: setShortStatusItem(
                      getClientSettings().threadDetailsShort,
                      item.id,
                      form === "short",
                    ),
                  });
                }}
              />
            ),
          };
        }),
      }))}
      onMove={(key, lane, position) => {
        const item = THREAD_DETAILS_ITEMS.find((it) => it.id === key)!;
        const before = groups[lane].filter((candidate) => candidate.id !== key)[position]?.id;
        const next = order.filter((id) => id !== item.id);
        const index = before
          ? next.indexOf(before)
          : lane === "left"
            ? next.indexOf("spacer")
            : next.length;
        next.splice(index, 0, item.id);
        void updateClientSettings({
          threadDetailsItems: setThreadDetailsItem(getClientSettings(), item, lane !== "hidden"),
          threadDetailsOrder: isDefaultThreadDetailsOrder(next) ? [] : next,
        });
        return key;
      }}
      help={<T>Sample data shows items that appear only when relevant.</T>}
      preview={
        <LayoutPreview>
          <div className="flex min-h-8 w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-md border bg-background p-2 text-2xs whitespace-nowrap text-muted-foreground">
            {(["left", "right"] as const).map((lane) => (
              <div
                key={lane}
                className={cn(
                  "flex max-w-full flex-wrap items-center gap-x-3 gap-y-2",
                  lane === "right" && "ms-auto justify-end",
                )}
              >
                {groups[lane].map(({ id }) => (
                  <Sample key={id} id={id} short={isShortStatusItem(short, id)} />
                ))}
                {lane === "right" ? <SlidersHorizontalIcon className="size-3.5 shrink-0" /> : null}
              </div>
            ))}
          </div>
        </LayoutPreview>
      }
    />
  );
}

function Sample({ id, short }: { id: ThreadDetailsItemId; short: boolean }) {
  const gt = useGT();
  const Icon = icons[id];
  const labels = {
    environment: gt`Primary`,
    workspace: gt`Worktree`,
    branch: "feature/layout",
    pullRequests: "#42",
    issues: "T3-123",
    changes: gt`Changes` + " · " + gt`Uncommitted`,
    repositories: "api · main",
    servers: gt`Servers`,
    automations: gt`Automations`,
    lineage: gt`Lineage`,
    sideChats: gt`Side chats`,
    tasks: gt`Tasks`,
    context: gt`Context`,
    machineLoad: "24%",
    permissions: gt`Full access`,
    working: gt`${{ count: 2 }} working`,
    agents: gt`Agents`,
    running: gt`${{ count: 1 }} running`,
    openIn: "VS Code",
  };
  if (id === "issues" || id === "pullRequests") {
    const LinkIcon = short && id === "issues" ? LinearIcon : Icon;
    return (
      <span className="inline-flex items-center gap-1">
        <LinkIcon className="size-3.5" />
        {short ? (
          labels[id]
        ) : id === "issues" ? (
          <>
            {gt`Status bar`} {labels.issues}
          </>
        ) : (
          <>
            {labels.pullRequests} {gt`Thread details`}
          </>
        )}
      </span>
    );
  }
  const counts: Partial<Record<ThreadDetailsItemId, number | string>> = {
    servers: 2,
    automations: 1,
    sideChats: 2,
    tasks: "3/5",
    repositories: 2,
    working: 2,
    running: 1,
  };
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {id === "changes" ? (
        <>
          {!short ? labels.changes : null}
          <span className="text-diff-addition-foreground">+84</span>
          <span className="text-diff-deletion-foreground">−12</span>
        </>
      ) : id === "context" ? (
        short ? (
          <ContextRing fill={48} />
        ) : (
          <>{labels.context} 48%</>
        )
      ) : (
        <>
          {short ||
          !["repositories", "servers", "automations", "lineage", "sideChats", "tasks"].includes(
            id,
          ) ? (
            <Icon className={cn("size-3.5", id === "environment" && short && "text-success")} />
          ) : null}
          {short ? counts[id] : labels[id]}
          {id === "environment" && !short ? (
            <span className="size-1.5 rounded-full bg-success" />
          ) : null}
          {!short && id === "tasks" ? <span>3/5</span> : null}
          {!short && id === "servers" ? <span>:5173</span> : null}
          {id === "openIn" ? <ChevronDownIcon className="size-3" /> : null}
        </>
      )}
    </span>
  );
}
