import type { ClientSettings } from "@t3tools/contracts";
import { arrayMove } from "@dnd-kit/sortable";
import { msg } from "gt-react";

// Ids are stored in client settings, so never rename one.
export const THREAD_DETAILS_ITEMS = [
  { id: "environment", label: msg("Environment"), defaultVisible: true },
  { id: "workspace", label: msg("Local checkout or worktree"), defaultVisible: true },
  { id: "branch", label: msg("Branch"), defaultVisible: true },
  { id: "pullRequests", label: msg("Pull requests"), defaultVisible: true },
  { id: "issues", label: msg("Linked issues"), defaultVisible: true },
  {
    id: "changes",
    label: msg({ context: "thread details item: version control changes" })`Changes`,
    defaultVisible: true,
  },
  { id: "repositories", label: msg("Repositories"), defaultVisible: true },
  {
    id: "servers",
    label: msg({ context: "thread details item: running dev servers" })`Servers`,
    defaultVisible: true,
  },
  { id: "automations", label: msg("Automations"), defaultVisible: true },
  {
    id: "lineage",
    label: msg({ context: "thread details item: parent and child agents" })`Lineage`,
    defaultVisible: true,
  },
  { id: "sideChats", label: msg("Side chats"), defaultVisible: true },
  { id: "tasks", label: msg("Agent tasks"), defaultVisible: false },
  { id: "context", label: msg("Context window"), defaultVisible: true },
  {
    id: "machineLoad",
    label: msg({ context: "thread details item: CPU, memory and disk use" })`Machine load`,
    defaultVisible: true,
  },
  { id: "permissions", label: msg("Permissions"), defaultVisible: true },
  { id: "working", label: msg("Working"), defaultVisible: true },
  { id: "agents", label: msg("Agents"), defaultVisible: true },
  { id: "running", label: msg("Running"), defaultVisible: true },
  { id: "openIn", label: msg("Open in editor"), defaultVisible: true },
] as const;

export type ThreadDetailsItemId = (typeof THREAD_DETAILS_ITEMS)[number]["id"];
export type ThreadDetailsVisibility = Readonly<Record<ThreadDetailsItemId, boolean>>;

type ThreadDetailsItem = (typeof THREAD_DETAILS_ITEMS)[number];
type ThreadDetailsItemSettings = Pick<ClientSettings, "threadDetailsItems">;

// Items split out of an older one start as that one was set, until changed here.
const SPLIT_FROM: Partial<Record<ThreadDetailsItemId, string>> = {
  repositories: "gitActions",
  workspace: "environment",
  agents: "lineage",
  pullRequests: "branch",
  issues: "branch",
};

function defaultVisible(item: ThreadDetailsItem, settings: ThreadDetailsItemSettings) {
  const from = SPLIT_FROM[item.id];
  return from ? (settings.threadDetailsItems[from] ?? item.defaultVisible) : item.defaultVisible;
}

export function resolveThreadDetailsVisibility(
  settings: ThreadDetailsItemSettings,
): ThreadDetailsVisibility {
  return Object.fromEntries(
    THREAD_DETAILS_ITEMS.map((item) => [
      item.id,
      settings.threadDetailsItems[item.id] ?? defaultVisible(item, settings),
    ]),
  ) as Record<ThreadDetailsItemId, boolean>;
}

/** Stores only choices that differ from the default, so a later default change reaches everyone else. */
export function setThreadDetailsItem(
  settings: ThreadDetailsItemSettings,
  item: ThreadDetailsItem,
  visible: boolean,
): ClientSettings["threadDetailsItems"] {
  const next = { ...settings.threadDetailsItems };
  if (visible === defaultVisible(item, settings)) delete next[item.id];
  else next[item.id] = visible;
  // Changing the older item would otherwise change the split one's default with it.
  for (const [split, from] of Object.entries(SPLIT_FROM)) {
    if (from === item.id) next[split] ??= settings.threadDetailsItems[item.id] ?? true;
  }
  return next;
}

function isDefaultThreadDetailsVisibility(visibility: ThreadDetailsVisibility) {
  return THREAD_DETAILS_ITEMS.every((item) => visibility[item.id] === item.defaultVisible);
}

export function isShortStatusItem(
  short: ClientSettings["threadDetailsShort"],
  id: ThreadDetailsItemId,
) {
  if (id === "pullRequests" || id === "issues") return short[id] ?? short.branch ?? false;
  return short[id] ?? (id === "openIn" || id === "machineLoad" || id === "changes");
}

export function setShortStatusItem(
  short: ClientSettings["threadDetailsShort"],
  id: ThreadDetailsItemId,
  value: boolean,
): ClientSettings["threadDetailsShort"] {
  const next = { ...short };
  delete next[id];
  if (id === "branch") {
    next.pullRequests ??= short.branch ?? false;
    next.issues ??= short.branch ?? false;
  }
  if (value !== isShortStatusItem(next, id)) next[id] = value;
  return next;
}

export function isDefaultStatusBar(settings: ClientSettings) {
  return (
    isDefaultThreadDetailsVisibility(resolveThreadDetailsVisibility(settings)) &&
    isDefaultThreadDetailsOrder(resolveThreadDetailsOrder(settings)) &&
    THREAD_DETAILS_ITEMS.every(
      ({ id }) => isShortStatusItem(settings.threadDetailsShort, id) === isShortStatusItem({}, id),
    )
  );
}

export type ThreadDetailsBlockId = ThreadDetailsItemId | "spacer";
const DEFAULT_BLOCK_ORDER: ThreadDetailsBlockId[] = THREAD_DETAILS_ITEMS.map((item) => item.id);
DEFAULT_BLOCK_ORDER.splice(DEFAULT_BLOCK_ORDER.indexOf("context"), 0, "spacer");

/** Saved order first; a block it never mentions, such as one added later, keeps its default neighbor. */
export function resolveThreadDetailsOrder(
  settings: Pick<ClientSettings, "threadDetailsOrder">,
): ReadonlyArray<ThreadDetailsBlockId> {
  const order = [
    ...new Set(
      settings.threadDetailsOrder
        .map((id) => (id === "git" ? "changes" : id === "relationships" ? "lineage" : id))
        .filter((id): id is ThreadDetailsBlockId =>
          DEFAULT_BLOCK_ORDER.includes(id as ThreadDetailsBlockId),
        ),
    ),
  ];
  DEFAULT_BLOCK_ORDER.forEach((id, index) => {
    if (order.includes(id)) return;
    const previous = DEFAULT_BLOCK_ORDER[index - 1];
    order.splice(previous === undefined ? 0 : order.indexOf(previous) + 1, 0, id);
  });
  return order;
}

/** Moves a block to where `target` is; an order equal to the default saves as `[]`. */
export function moveThreadDetailsBlock(
  order: ReadonlyArray<ThreadDetailsBlockId>,
  id: ThreadDetailsBlockId,
  target: ThreadDetailsBlockId,
): ClientSettings["threadDetailsOrder"] {
  const next = arrayMove([...order], order.indexOf(id), order.indexOf(target));
  return isDefaultThreadDetailsOrder(next) ? [] : next;
}

export function isDefaultThreadDetailsOrder(order: ReadonlyArray<ThreadDetailsBlockId>) {
  return order.join() === DEFAULT_BLOCK_ORDER.join();
}

export const RESET_THREAD_DETAILS_ITEMS = {
  threadDetailsItems: {},
  threadDetailsOrder: [],
  threadDetailsShort: {},
} satisfies Partial<ClientSettings>;
