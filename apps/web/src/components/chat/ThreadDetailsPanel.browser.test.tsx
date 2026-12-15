import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  AuthSourceControlWriteScope,
  EnvironmentId,
  ProjectId,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
  type AuthSessionState,
  type ScopedThreadRef,
  ThreadIssueLink,
  type ThreadPullRequestLink,
  type VcsRef,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { AsyncResult, Atom } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

const decodeIssueLink = Schema.decodeUnknownSync(ThreadIssueLink);
const SCRATCH_ROOT = "/home/user/.t3/scratch";

const state = vi.hoisted(() => ({
  workspaceRoot: "",
  folder: "",
  pullRequests: [] as unknown[],
  issues: [] as unknown[],
  configLoaded: true,
  hasServerThread: true,
  statusAtom: null as unknown,
  refsAtom: null as unknown,
}));

vi.mock(import("~/state/entities"), async (importOriginal) => {
  const threadShell = (ref: unknown) =>
    ref === null || !state.hasServerThread
      ? null
      : {
          id: "thread",
          environmentId: "environment",
          projectId: "project",
          worktreePath: state.folder,
          branch: null,
          runtime: null,
          pullRequests: state.pullRequests,
          issues: state.issues,
        };
  return {
    ...(await importOriginal()),
    useProject: ((ref: unknown) =>
      ref === null
        ? null
        : {
            id: "project",
            environmentId: "environment",
            title: state.workspaceRoot === SCRATCH_ROOT ? "No project" : "plain",
            workspaceRoot: state.workspaceRoot,
            scripts: [],
          }) as never,
    useProjects: (() => []) as never,
    useQuietThreadShell: threadShell as never,
    readThreadShell: threadShell as never,
    useServerConfigs: (() =>
      new Map(
        state.configLoaded
          ? [
              [
                EnvironmentId.make("environment"),
                {
                  scratchWorkspaceRoot: SCRATCH_ROOT,
                  environment: { capabilities: { pullRequests: true } },
                },
              ],
            ]
          : [],
      )) as never,
  };
});
vi.mock(import("~/state/session"), async (importOriginal) => {
  const actual = await importOriginal();
  const session = Atom.make(
    AsyncResult.success({
      authenticated: true,
      scopes: [AuthSourceControlWriteScope],
      auth: {
        policy: "remote-reachable",
        bootstrapMethods: ["one-time-token"],
        sessionMethods: ["bearer-access-token"],
        sessionCookieName: "t3_session",
      },
    } as const satisfies AuthSessionState),
  );
  return {
    ...actual,
    environmentSession: {
      ...actual.environmentSession,
      sessionStateAtom: (() => session) as never,
    },
  };
});
// Neither folder is a repository by default, which is what the server reports for both.
vi.mock(import("~/state/vcs"), async (importOriginal) => {
  const actual = await importOriginal();
  const notARepo = Atom.make(
    AsyncResult.success({
      isRepo: false,
      hasPrimaryRemote: false,
      isDefaultRef: false,
      refName: null,
      hasWorkingTreeChanges: false,
      workingTree: { files: [], insertions: 0, deletions: 0 },
      hasUpstream: false,
      aheadCount: 0,
      behindCount: 0,
      aheadOfDefaultCount: 0,
      pr: null,
    }),
  );
  return {
    ...actual,
    vcsEnvironment: {
      ...actual.vcsEnvironment,
      status: (() => state.statusAtom ?? notARepo) as never,
      listRefs: (() => state.refsAtom) as never,
      refreshLocalStatusForPicker: {
        ...actual.vcsEnvironment.refreshLocalStatusForPicker,
        run: () => Effect.void,
      } as never,
      switchRef: {
        ...actual.vcsEnvironment.switchRef,
        run: (_registry: unknown, target: { input: { refName: string } }) =>
          Effect.succeed({ refName: target.input.refName }),
      } as never,
    },
  };
});

import { deriveLatestContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import { render } from "../../../test/render";
import { __setClientSettingsForTests, getClientSettings } from "../../hooks/useSettings";
import type { ThreadDetailsUsageInput } from "./ThreadDetailsUsage";
import { DraftId, useComposerDraftStore } from "../../composerDraftStore";
import { ThreadStatusBar } from "./ThreadStatusBar";

const threadRef: ScopedThreadRef = {
  environmentId: EnvironmentId.make("environment"),
  threadId: ThreadId.make("thread"),
};

function setup(input: {
  workspaceRoot: string;
  folder: string;
  pullRequests?: ThreadPullRequestLink[];
  issues?: ThreadIssueLink[];
  configLoaded?: boolean;
  hasServerThread?: boolean;
  repo?: { currentBranch: string; refs: readonly VcsRef[] };
  workingTree?: { insertions: number; deletions: number };
  draftId?: DraftId;
}) {
  state.configLoaded = input.configLoaded ?? true;
  state.workspaceRoot = input.workspaceRoot;
  state.folder = input.folder;
  state.pullRequests = input.pullRequests ?? [];
  state.issues = input.issues ?? [];
  state.hasServerThread = input.hasServerThread ?? true;
  state.statusAtom = input.repo
    ? Atom.make(
        AsyncResult.success({
          isRepo: true,
          hasPrimaryRemote: true,
          isDefaultRef: false,
          refName: input.repo.currentBranch,
          hasWorkingTreeChanges: input.workingTree !== undefined,
          workingTree: {
            rootPath: input.workspaceRoot,
            files: [],
            insertions: input.workingTree?.insertions ?? 0,
            deletions: input.workingTree?.deletions ?? 0,
          },
          hasUpstream: false,
          aheadCount: 0,
          behindCount: 0,
          aheadOfDefaultCount: 0,
          pr: null,
        }),
      )
    : null;
  state.refsAtom = input.repo
    ? Atom.make(
        AsyncResult.success({
          refs: input.repo.refs,
          isRepo: true,
          hasPrimaryRemote: true,
          nextCursor: null,
          totalCount: input.repo.refs.length,
        }),
      )
    : null;
  return {
    [Symbol.dispose]: () => {
      if (input.draftId) useComposerDraftStore.getState().clearDraftThread(input.draftId);
    },
  };
}

const machines = (["This Mac", "Server"] as const).map((label, index) => ({
  environmentId: EnvironmentId.make(index === 0 ? "environment" : "other"),
  projectId: ProjectId.make("project"),
  label,
  isPrimary: index === 0,
  machine: "server" as const,
}));

function StatusBar({
  draftId,
  draftEnvMode,
  worktreePath,
  isGitRepo = false,
  offersWorkspaceModes = false,
  forceNewWorktree = false,
  onMachines = false,
  onOpenChanges = () => {},
  usage,
}: {
  draftId?: DraftId;
  /** Renders an unsent draft in this mode instead of a started thread. */
  draftEnvMode?: "local" | "worktree";
  worktreePath?: string | null;
  isGitRepo?: boolean;
  offersWorkspaceModes?: boolean;
  forceNewWorktree?: boolean;
  onMachines?: boolean;
  onOpenChanges?: () => void;
  usage?: ThreadDetailsUsageInput;
}) {
  const noop = () => {};
  return (
    <ThreadStatusBar
      connected
      working={0}
      running={0}
      onAgents={undefined}
      onActivity={noop}
      permissions={null}
      environmentId={threadRef.environmentId}
      threadId={threadRef.threadId}
      projectId={ProjectId.make("project")}
      {...(draftId ? { draftId } : {})}
      composerDraftTarget={draftId ?? threadRef}
      worktreePath={
        worktreePath !== undefined ? worktreePath : draftEnvMode === undefined ? state.folder : null
      }
      isServerThread={draftEnvMode === undefined}
      activeProjectName={state.workspaceRoot === SCRATCH_ROOT ? "No project" : "plain"}
      keybindings={[]}
      availableEditors={[]}
      showOpenInPicker
      openInShortcutEnabled={false}
      gitCwd={state.folder}
      workspaceMutationId={null}
      isGitRepo={isGitRepo}
      offersWorkspaceModes={offersWorkspaceModes}
      forceNewWorktree={forceNewWorktree}
      envLocked={draftEnvMode === undefined}
      availableEnvironments={onMachines ? machines : []}
      {...(onMachines ? { onEnvironmentChange: noop } : {})}
      onEnvModeChange={noop}
      envMode={draftEnvMode ?? "local"}
      startFromOrigin={false}
      onStartFromOriginChange={noop}
      onComposerFocusRequest={noop}
      onOpenChanges={onOpenChanges}
      usage={
        usage ?? {
          model: null,
          providers: [],
          providerInstanceId: null,
          sources: [],
          contextWindow: null,
        }
      }
      taskList={null}
    />
  );
}

it("updates the draft base branch instead of checking out a previous worktree when forceNewWorktree is set", async () => {
  const worktreePath = "/work/repo/.t3/worktrees/prev";
  const draftId = DraftId.make("multi-model-draft");
  using _fixture = setup({
    workspaceRoot: "/work/repo",
    folder: worktreePath,
    hasServerThread: false,
    repo: {
      currentBranch: "t3/previous",
      refs: [
        { name: "t3/previous", current: true, isDefault: false, worktreePath },
        { name: "feature", current: false, isDefault: false, worktreePath: null },
        { name: "main", current: false, isDefault: true, worktreePath: "/work/repo" },
      ],
    },
    draftId,
  });
  const store = useComposerDraftStore.getState();
  store.setProjectDraftThreadId(
    scopeProjectRef(threadRef.environmentId, ProjectId.make("project")),
    draftId,
  );
  store.setDraftThreadContext(draftId, {
    branch: "t3/previous",
    worktreePath,
    envMode: "worktree",
  });

  await using _screen = await render(
    <StatusBar
      draftId={draftId}
      draftEnvMode="worktree"
      worktreePath={worktreePath}
      isGitRepo
      offersWorkspaceModes
      forceNewWorktree
    />,
  );

  const branchTrigger = page.getByRole("combobox", { name: /^Branch:/ });
  await expect.element(branchTrigger).toHaveAccessibleName("Branch: From t3/previous");
  expect(branchTrigger.element().closest("[data-thread-status-bar]")).not.toBeNull();
  await branchTrigger.click();
  await expect.element(page.getByRole("option", { name: "feature", exact: true })).toBeVisible();
  expect(document.querySelector("[data-thread-details-card]")).toBeNull();
  await userEvent.keyboard("{Escape}");
  await expect.element(branchTrigger).toHaveAttribute("aria-expanded", "false");
  await branchTrigger.click();
  await page.getByRole("option", { name: "feature", exact: true }).click();

  await expect.element(branchTrigger).toHaveAccessibleName("Branch: From feature");
  expect(useComposerDraftStore.getState().getDraftSession(draftId)).toMatchObject({
    branch: "feature",
    worktreePath: null,
    envMode: "worktree",
  });
});

it("keeps quota links and the current context reading in the bar as usage changes", async () => {
  using _fixture = setup({ workspaceRoot: "/work/plain", folder: "/work/plain" });
  const previous = getClientSettings();
  using cleanup = new DisposableStack();
  cleanup.defer(() => __setClientSettingsForTests(previous));
  __setClientSettingsForTests({
    ...previous,
    threadDetailsItems: { usage: true, context: true },
    usageLimitsShowUsed: false,
  });
  const instanceId = ProviderInstanceId.make("codex");
  const checkedAt = "2026-12-15T12:00:00.000Z";
  const bar = (usedPercent: number) => (
    <StatusBar
      usage={{
        providerInstanceId: instanceId,
        model: null,
        sources: [],
        providers: [
          {
            instanceId,
            driver: ProviderDriverKind.make("codex"),
            enabled: true,
            installed: true,
            version: null,
            status: "ready",
            auth: { status: "authenticated" },
            checkedAt,
            models: [],
            slashCommands: [],
            skills: [],
            usageLimits: {
              checkedAt,
              windows: [{ id: "weekly", kind: "weekly", label: "Weekly", usedPercent }],
            },
          },
        ],
        contextWindow: deriveLatestContextWindowSnapshot([], {
          updatedAt: checkedAt,
          usedTokens: usedPercent * 1000,
          maxTokens: 100000,
        }),
      }}
    />
  );
  await using screen = await render(bar(20));
  const group = page
    .getByRole("region", { name: "Usage limits" })
    .getByRole("button", { name: /Codex/i });
  await expect.element(group.getByText("80%")).toBeVisible();
  await group.click();
  const link = page.getByRole("link", { name: /Weekly: 80% left/ });
  await expect.element(link).toHaveAttribute("href", "/usage");
  expect(link.element().closest("[data-thread-status-bar]")).not.toBeNull();
  await screen.rerender(bar(35));
  await expect.element(page.getByRole("link", { name: /Weekly: 65% left/ })).toBeVisible();
  await expect.element(page.getByLabelText("Context: 35% used")).toBeVisible();
  await group.click();
});

it("shows only diff counts and opens the same diff without exposing action menus", async () => {
  using _fixture = setup({
    workspaceRoot: "/work/repo",
    folder: "/work/repo",
    repo: {
      currentBranch: "feature",
      refs: [{ name: "feature", current: true, isDefault: false, worktreePath: "/work/repo" }],
    },
    workingTree: { insertions: 84, deletions: 2 },
  });

  const openChanges = vi.fn();
  await using screen = await render(<StatusBar isGitRepo onOpenChanges={openChanges} />);

  const changes = page.getByRole("button", { name: /^Changes/ });
  await expect.element(changes).toHaveAccessibleName(/84 additions, 2 deletions/);
  expect(changes.element().textContent).toBe("+84−2");
  expect(changes.element().querySelector("svg")).toBeNull();
  await changes.click();
  expect(openChanges).toHaveBeenCalledExactlyOnceWith();

  const bar = screen.getByRole("region", { name: "Thread details" });
  await expect
    .element(bar.getByRole("button", { name: /Commit|Git action options|Project actions/ }))
    .not.toBeInTheDocument();
  const editor = bar.getByRole("group", { name: "Open in editor" });
  expect(editor.element().closest("[data-thread-details-block]")).toBeNull();
  await bar.getByRole("button", { name: "Choose what to show" }).click();
  await expect.element(page.getByRole("menuitemcheckbox", { name: "Changes" })).toBeVisible();
  await expect
    .element(page.getByRole("menuitemcheckbox", { name: /Git actions|Project scripts/ }))
    .not.toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
});

it("lists a linked issue when the project root is not a repository", async () => {
  using _fixture = setup({
    workspaceRoot: "/work/plain",
    folder: "/work/plain",
    issues: [
      decodeIssueLink({
        tracker: "jira",
        host: "example.atlassian.net",
        scope: "PROJ",
        key: "PROJ-7",
        projectId: "project",
        url: "https://example.atlassian.net/browse/PROJ-7",
        source: "agent",
        linkedAt: "2026-12-10T00:00:00.000Z",
        displayKey: "PROJ-7",
        title: "Linked from a plain folder",
      }),
    ],
  });

  await using _screen = await render(<StatusBar />);

  await expect
    .element(page.getByRole("link", { name: "Issue PROJ-7: Linked from a plain folder" }))
    .toBeInTheDocument();
});

it("opens the machine and checkout directly in a draft", async () => {
  using _fixture = setup({
    workspaceRoot: "/work/repo",
    folder: "/work/repo",
    hasServerThread: false,
  });
  await using screen = await render(
    <StatusBar draftEnvMode="local" onMachines offersWorkspaceModes />,
  );
  const bar = screen.getByRole("region", { name: "Thread details" });
  await bar.getByRole("button", { name: "Run context: This Mac" }).click();
  await expect.element(page.getByRole("menuitemradio", { name: /Server/ })).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await bar.getByRole("button", { name: "Run context: Current checkout" }).click();
  await expect.element(page.getByRole("menuitemradio", { name: /New worktree/ })).toBeVisible();
  await userEvent.keyboard("{Escape}");
});
