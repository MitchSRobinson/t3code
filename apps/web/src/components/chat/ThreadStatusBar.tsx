import { useShortStatusItem } from "./ShortStatusItem";
import type {
  EditorId,
  EnvironmentId,
  ProjectId,
  ResolvedKeybindingsConfig,
  ThreadId,
} from "@t3tools/contracts";

import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";

import type { ComposerThreadTarget, DraftId } from "../../composerDraftStore";
import { type EnvMode, type EnvironmentOption } from "../BranchToolbar.logic";
import { BranchToolbar, type BranchToolbarHandle } from "../BranchToolbar";
import GitActionsControl from "../GitActionsControl";
import { useGT } from "gt-react";
import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react";
import { observeResize } from "../../lib/observeResize";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { OpenInPicker } from "./OpenInPicker";
import { ThreadDetailsMachineLoad } from "./ThreadDetailsMachineLoad";
import { ThreadAutomationsPanel } from "./ThreadAutomationsPanel";
import { ThreadRelationshipsPanel } from "./ThreadRelationshipsControl";
import { ThreadRepositorySections } from "./ThreadRepositorySections";
import { ThreadServersPanel } from "./ThreadServersPanel";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import { ThreadDetailsContext } from "./ThreadDetailsUsage";
import { ThreadDetailsTasks } from "./ThreadDetailsTasks";
import type { TaskListPlan } from "../../session-logic";
import { ThreadDetailsItemsMenuItems } from "./ThreadDetailsItemsMenu";
import {
  resolveThreadDetailsOrder,
  resolveThreadDetailsVisibility,
  type ThreadDetailsItemId,
} from "./threadDetailsItems";
import { ThreadDetailsBlocks } from "./ThreadDetailsBlocks";
import { useClientSettings } from "../../hooks/useSettings";
import { useProject, useServerConfigs } from "../../state/entities";
import { filesystemEnvironment } from "../../state/filesystem";
import { useEnvironmentQuery } from "../../state/query";
import { ThreadDetailsThreadIssueRows } from "./ThreadDetailsIssueRows";
import { ThreadDetailsThreadPrRows } from "./ThreadDetailsPrRows";
import {
  BotIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  HammerIcon,
  LoaderIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { Menu, MenuPopup, MenuTrigger } from "../ui/menu";

interface ThreadStatusBarProps {
  branchToolbarRef?: Ref<BranchToolbarHandle>;
  connected: boolean;
  working: number;
  running: number;
  onAgents: (() => void) | undefined;
  onActivity: () => void;
  permissions: ReactNode;
  forceNewWorktree?: boolean;
  environmentId: EnvironmentId;
  threadId: ThreadId;
  projectId: ProjectId;
  worktreePath: string | null;
  isServerThread: boolean;
  draftId?: DraftId;
  composerDraftTarget: ComposerThreadTarget;
  activeProjectName: string | undefined;
  keybindings: ResolvedKeybindingsConfig;
  availableEditors: ReadonlyArray<EditorId>;
  showOpenInPicker: boolean;
  openInShortcutEnabled: boolean;
  gitCwd: string | null;
  workspaceMutationId: string | null;
  isGitRepo: boolean;
  /** False when no worktree can come from this folder, so it offers no workspace modes. */
  offersWorkspaceModes: boolean;
  envLocked: boolean;
  availableEnvironments: readonly EnvironmentOption[];
  autoEnvironmentLabel?: string | undefined;
  onAutoEnvironment?: (() => void) | undefined;
  onEnvironmentChange?: (environmentId: EnvironmentId) => void;
  onEnvModeChange: (mode: EnvMode) => void;
  envMode: EnvMode;
  activeThreadBranchOverride?: string | null;
  onActiveThreadBranchOverrideChange?: (branch: string | null) => void;
  startFromOrigin: boolean;
  onStartFromOriginChange: (startFromOrigin: boolean) => void;
  onCheckoutPullRequestRequest?: (reference: string) => void;
  onComposerFocusRequest: () => void;
  onOpenChanges: (repositoryPath?: string) => void;
  contextWindow: ContextWindowSnapshot | null;
  taskList: TaskListPlan | null;
}

export function ThreadStatusBar({ branchToolbarRef, ...props }: ThreadStatusBarProps) {
  const gt = useGT();
  const visible = useClientSettings(resolveThreadDetailsVisibility);
  const order = useClientSettings(resolveThreadDetailsOrder);

  const activeThreadRef = { environmentId: props.environmentId, threadId: props.threadId };
  const project = useProject(scopeProjectRef(props.environmentId, props.projectId));
  const serverConfig = useServerConfigs().get(props.environmentId);
  const tracksFolders = (project?.trackedFolders?.length ?? 0) > 0;
  // A worktree thread reaches tracked repositories only through its own task folder.
  const taskFolderQuery = useEnvironmentQuery(
    // Asked whatever the project tracks now: a thread keeps its task folder when that changes.
    props.isServerThread && props.worktreePath !== null
      ? filesystemEnvironment.taskFolder({
          environmentId: props.environmentId,
          input: { worktreePath: props.worktreePath },
        })
      : null,
  );
  const taskFolder = taskFolderQuery.data?.taskFolder ?? null;
  // A task folder's plain project directory can sit inside someone else's repository.
  const folderIsRepo = props.isGitRepo && taskFolder?.projectIsWorktree !== false;
  // A No project thread's folder sits inside the shared scratch root, so it must never get git.
  // Until the config and project load, a No project thread looks like any other folder.
  const offersGit =
    props.gitCwd !== null &&
    serverConfig !== undefined &&
    project !== null &&
    !isScratchProject(project, serverConfig.scratchWorkspaceRoot);
  const branchToolbarProps = {
    showGitControls: folderIsRepo,
    environmentId: props.environmentId,
    threadId: props.threadId,
    projectId: props.projectId,
    worktreePath: props.worktreePath,
    isServerThread: props.isServerThread,
    ...(props.draftId ? { draftId: props.draftId } : {}),
    onEnvModeChange: props.onEnvModeChange,
    startFromOrigin: props.startFromOrigin,
    onStartFromOriginChange: props.onStartFromOriginChange,
    envMode: props.envMode,
    ...(props.activeThreadBranchOverride !== undefined
      ? { activeThreadBranchOverride: props.activeThreadBranchOverride }
      : {}),
    ...(props.onActiveThreadBranchOverrideChange
      ? { onActiveThreadBranchOverrideChange: props.onActiveThreadBranchOverrideChange }
      : {}),
    envLocked: props.envLocked,
    forceNewWorktree: props.forceNewWorktree ?? false,
    onComposerFocusRequest: props.onComposerFocusRequest,
    ...(props.onCheckoutPullRequestRequest
      ? { onCheckoutPullRequestRequest: props.onCheckoutPullRequestRequest }
      : {}),
  };

  const show = {
    environment: visible.environment,
    workspace: visible.workspace,
    openIn: visible.openIn && props.showOpenInPicker,
    branch: offersGit && folderIsRepo && visible.branch,
    // Without a branch selector, linked pull requests and issues still need somewhere to show.
    pullRequests: !(offersGit && folderIsRepo) && visible.branch,
    // A plain folder that tracks repositories is not asked to become one itself.
    changes:
      offersGit &&
      props.activeProjectName !== undefined &&
      (folderIsRepo ? visible.changes : !tracksFolders && taskFolder === null),
    // Also for a project that tracks nothing: a thread can change a submodule.
    repositories: offersGit && visible.repositories,
  };
  const runContextProps = {
    availableEnvironments: props.availableEnvironments,
    ...(props.onEnvironmentChange ? { onEnvironmentChange: props.onEnvironmentChange } : {}),
    autoEnvironmentLabel: props.autoEnvironmentLabel,
    onAutoEnvironment: props.onAutoEnvironment,
    ...branchToolbarProps,
    // Workspace modes follow the composer's rule, not this folder's own status.
    showGitControls: props.offersWorkspaceModes,
  } satisfies ComponentProps<typeof BranchToolbar>;

  const blocks: Omit<Record<ThreadDetailsItemId, ReactNode>, "lineage" | "sideChats"> = {
    environment: show.environment ? (
      <BranchToolbar
        {...runContextProps}
        panelSection="machine"
        connected={props.connected}
        badgeWorkspaceMode={!show.workspace}
      />
    ) : null,
    workspace: show.workspace ? (
      <BranchToolbar
        {...runContextProps}
        panelSection="workspace"
        ref={show.branch ? undefined : branchToolbarRef}
        showBranchControls={folderIsRepo}
        machineRowHidden={!show.environment}
      />
    ) : null,
    branch:
      show.branch || show.pullRequests ? (
        <>
          {show.branch ? (
            <BranchToolbar ref={branchToolbarRef} panelSection="branch" {...branchToolbarProps} />
          ) : null}
          {show.pullRequests ? (
            <>
              <ThreadDetailsThreadPrRows
                threadRef={activeThreadRef}
                project={project}
                composerTarget={props.composerDraftTarget}
              />
              <ThreadDetailsThreadIssueRows threadRef={activeThreadRef} />
            </>
          ) : null}
        </>
      ) : null,
    changes:
      show.changes && props.gitCwd ? (
        <GitActionsControl
          showActions={false}
          showChanges={visible.changes}
          gitCwd={props.gitCwd}
          name={props.activeProjectName ?? ""}
          workspaceMutationId={props.workspaceMutationId}
          activeThreadRef={activeThreadRef}
          {...(props.draftId ? { draftId: props.draftId } : {})}
          onOpenChanges={() => props.onOpenChanges()}
        />
      ) : null,
    repositories: show.repositories ? (
      <ThreadRepositorySections
        environmentId={props.environmentId}
        threadId={props.threadId}
        projectId={props.projectId}
        isServerThread={props.isServerThread}
        threadCwd={props.gitCwd}
        taskFolder={taskFolder}
        reachesTracked={props.worktreePath === null ? tracksFolders : taskFolder !== null}
        onTaskFolderChange={taskFolderQuery.refresh}
        explainsEmpty={!folderIsRepo}
        onOpenRepository={props.onOpenChanges}
      />
    ) : null,
    servers:
      !props.draftId && visible.servers ? (
        <ThreadServersPanel environmentId={props.environmentId} threadId={props.threadId} />
      ) : null,
    automations:
      !props.draftId && visible.automations ? (
        <ThreadAutomationsPanel environmentId={props.environmentId} threadId={props.threadId} />
      ) : null,
    tasks: visible.tasks && props.taskList ? <ThreadDetailsTasks plan={props.taskList} /> : null,
    context:
      visible.context && props.contextWindow ? (
        <ThreadDetailsContext usage={props.contextWindow} />
      ) : null,
    machineLoad: visible.machineLoad ? (
      <ThreadDetailsMachineLoad environmentId={props.environmentId} />
    ) : null,
    openIn: show.openIn ? (
      <OpenInPicker
        keybindings={props.keybindings}
        environmentId={props.environmentId}
        availableEditors={props.availableEditors}
        openInCwd={props.gitCwd}
        enableShortcut={props.openInShortcutEnabled}
        displayMode="panel"
      />
    ) : null,
    permissions: visible.permissions ? props.permissions : null,
    working:
      visible.working && props.working > 0 ? (
        <ActivityButton
          label={gt`${{ count: props.working }} working`}
          count={props.working}
          onClick={props.onActivity}
          icon={<LoaderIcon aria-hidden />}
        />
      ) : null,
    running:
      visible.running && props.running > 0 ? (
        <ActivityButton
          label={gt`${{ count: props.running }} running`}
          count={props.running}
          onClick={props.onActivity}
          icon={<HammerIcon aria-hidden />}
        />
      ) : null,
    agents:
      visible.agents && props.onAgents ? (
        <ActivityButton
          label={gt`Agents`}
          onClick={props.onAgents}
          icon={<BotIcon aria-hidden />}
        />
      ) : null,
  };
  const renderBlocks = (lineage: ReactNode, sideChats: ReactNode) => (
    <ThreadDetailsBlocks order={order} blocks={{ ...blocks, lineage, sideChats }} />
  );
  return (
    <StatusViewport threadKey={`${props.environmentId}:${props.threadId}`}>
      {!props.draftId && (visible.lineage || visible.sideChats) ? (
        <ThreadRelationshipsPanel
          environmentId={props.environmentId}
          threadId={props.threadId}
          showLineage={visible.lineage}
          showSideChats={visible.sideChats}
        >
          {renderBlocks}
        </ThreadRelationshipsPanel>
      ) : (
        <ThreadDetailsBlocks order={order} blocks={{ ...blocks, lineage: null, sideChats: null }} />
      )}
    </StatusViewport>
  );
}

function ActivityButton({
  label,
  count,
  icon,
  onClick,
}: {
  label: string;
  count?: number;
  icon: ReactNode;

  onClick: () => void;
}) {
  const short = useShortStatusItem();
  return (
    <SharedTooltipTrigger
      label={label}
      disabled={!short}
      render={<ThreadDetailsControl aria-label={label} onClick={onClick} />}
    >
      {icon}
      {short ? count : label}
    </SharedTooltipTrigger>
  );
}

function StatusViewport({ threadKey, children }: { threadKey: string; children: ReactNode }) {
  const gt = useGT();
  const available = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const updateEdges = () => {
    const node = viewport.current;
    if (!node) return;
    const offset = Math.abs(node.scrollLeft);
    setAtStart(offset < 1);
    setAtEnd(offset + node.clientWidth >= node.scrollWidth - 1);
  };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- live controls resize independently of the chat column.
  useLayoutEffect(() => {
    const node = viewport.current;
    const row = content.current;
    const container = available.current;
    if (!node || !row || !container) return;
    return observeResize([container, node, row], () => {
      setOverflow(row.scrollWidth > container.clientWidth);
      updateEdges();
    });
  }, [updateEdges]);
  const page = (direction: number) => {
    const node = viewport.current;
    if (!node) return;
    const sign = getComputedStyle(node).direction === "rtl" ? -1 : 1;
    node.scrollBy({ left: direction * sign * Math.max(1, node.clientWidth - 64) });
  };
  const choose = gt`Choose what to show`;
  return (
    <div
      {...workspaceAreaProps("details", 3, gt`Thread details`)}
      data-thread-status-bar
      data-workspace-focus-key={`details:${threadKey}`}
      className="@container/status mb-[env(safe-area-inset-bottom)] flex h-[28px] min-w-0 shrink-0 items-center border-t border-border/50 bg-background px-1 text-2xs whitespace-nowrap text-muted-foreground tabular-nums"
      onContextMenu={(event) => {
        // Portaled popups bubble through React and keep their own menus.
        const target = event.target;
        const selection = event.currentTarget.ownerDocument.getSelection();
        if (
          event.defaultPrevented ||
          !(target instanceof Element) ||
          !event.currentTarget.contains(target) ||
          target.closest("input, textarea, [contenteditable], a[href]") ||
          (selection &&
            !selection.isCollapsed &&
            (event.currentTarget.contains(selection.anchorNode) ||
              event.currentTarget.contains(selection.focusNode)))
        )
          return;
        event.preventDefault();
        setMenuPosition({ x: event.clientX, y: event.clientY });
        setMenuOpen(true);
      }}
    >
      <div ref={available} className="flex min-w-0 flex-1 items-center">
        <div
          ref={viewport}
          onScroll={updateEdges}
          className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none]"
          onFocusCapture={(event) => {
            if (
              event.currentTarget.contains(event.target) &&
              event.target.matches(":focus-visible")
            ) {
              event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
            }
          }}
        >
          <div ref={content} className="flex h-[27px] w-max min-w-full items-center">
            {children}
          </div>
        </div>
        {overflow ? (
          <div className="flex items-center border-s border-border/60">
            <ThreadDetailsControl
              part="icon"
              disabled={atStart}
              aria-label={gt`Previous page`}
              onClick={() => page(-1)}
            >
              <ChevronLeftIcon aria-hidden className="rtl:rotate-180" />
            </ThreadDetailsControl>
            <ThreadDetailsControl
              part="icon"
              disabled={atEnd}
              aria-label={gt`Next page`}
              onClick={() => page(1)}
            >
              <ChevronRightIcon aria-hidden className="rtl:rotate-180" />
            </ThreadDetailsControl>
          </div>
        ) : null}
      </div>
      <Menu
        open={menuOpen}
        onOpenChange={(open) => {
          setMenuOpen(open);
          if (!open) setMenuPosition(null);
        }}
      >
        <SharedTooltipTrigger
          label={choose}
          render={<MenuTrigger render={<ThreadDetailsControl part="icon" aria-label={choose} />} />}
        >
          <SlidersHorizontalIcon aria-hidden />
        </SharedTooltipTrigger>
        <MenuPopup
          anchor={
            menuPosition
              ? { getBoundingClientRect: () => new DOMRect(menuPosition.x, menuPosition.y, 0, 0) }
              : undefined
          }
          align="end"
          side="top"
        >
          <ThreadDetailsItemsMenuItems />
        </MenuPopup>
      </Menu>
    </div>
  );
}
