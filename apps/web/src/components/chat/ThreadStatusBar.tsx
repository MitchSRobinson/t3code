import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { ScopedThreadRef } from "@t3tools/contracts";
import type { ReactNode } from "react";
import { useGT } from "gt-react";
import { BotIcon, GitBranchIcon, HammerIcon, LoaderIcon, PlusIcon, ServerIcon } from "lucide-react";
import { selectThreadBranchBaseRef, useDiffPanelStore } from "../../diffPanelStore";
import { useClientSettings } from "../../hooks/useSettings";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import { formatContextWindowTokens } from "../../lib/contextWindow";
import { useEnvironmentQuery } from "../../state/query";
import { vcsEnvironment } from "../../state/vcs";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { useThreadChangesTotals } from "../GitActionsControl";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { PopoverTrigger, type PopoverCreateHandle } from "../ui/popover";
import { ThreadDetailsMachineLoad } from "./ThreadDetailsMachineLoad";
import { resolveThreadDetailsVisibility, type ThreadDetailsBlockId } from "./threadDetailsItems";

interface ThreadStatusBarProps {
  threadRef: ScopedThreadRef;
  handle: ReturnType<typeof PopoverCreateHandle>;
  machine: string | null;
  connected: boolean;
  branch: string | null;
  gitCwd: string | null;
  workspaceMutationId: string | null;
  pullRequest: number | null;
  working: number;
  running: number;
  context: ContextWindowSnapshot | null;
  onChanges: () => void;
  onPullRequest: () => void;
  onAgents: (() => void) | undefined;
  onActivity: () => void;
}

const itemClass =
  "flex h-6 shrink-0 items-center gap-1.5 rounded-sm px-1.5 hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none";

function DetailsTrigger({
  handle,
  block,
  label,
  children,
}: {
  handle: ThreadStatusBarProps["handle"];
  block: ThreadDetailsBlockId;
  label: string;
  children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      label={label}
      render={
        <PopoverTrigger
          render={<button type="button" className={itemClass} />}
          handle={handle}
          data-status-block={block}
          aria-label={label}
        />
      }
    >
      {children}
    </SharedTooltipTrigger>
  );
}

export function ThreadStatusBar(props: ThreadStatusBarProps) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const visible = useClientSettings(resolveThreadDetailsVisibility);
  const changesBaseRef = useDiffPanelStore((state) =>
    selectThreadBranchBaseRef(state, props.threadRef),
  );
  const { data: gitStatus } = useEnvironmentQuery(
    visible.changes && props.gitCwd
      ? vcsEnvironment.status({
          environmentId: props.threadRef.environmentId,
          input: { cwd: props.gitCwd },
        })
      : null,
  );
  const changes = useThreadChangesTotals({
    activeEnvironmentId: props.threadRef.environmentId,
    gitCwd: props.gitCwd,
    gitStatus,
    workspaceMutationId: props.workspaceMutationId,
    changesBaseRef,
    showChanges: visible.changes,
  });
  const context = props.context;
  const connection = props.connected ? gt`Connected` : gt`Offline`;
  const agents = (
    <>
      <BotIcon aria-hidden />
      <span className="hidden @min-[44rem]:inline">{gt`Agents`}</span>
    </>
  );
  return (
    <div
      data-thread-status-bar
      className="@container flex h-[28px] min-w-0 shrink-0 items-center overflow-x-auto border-t border-border/50 bg-background px-1.5 text-2xs whitespace-nowrap text-muted-foreground tabular-nums [scrollbar-width:none] [&_svg]:size-3 [&_svg]:shrink-0"
    >
      {visible.environment && props.machine ? (
        <DetailsTrigger
          handle={props.handle}
          block="environment"
          label={`${props.machine} · ${connection}`}
        >
          <ServerIcon aria-hidden />
          <span className="max-w-[16cqw] truncate @max-[32rem]:sr-only">{props.machine}</span>
          <span
            className={
              props.connected ? "size-2 rounded-full bg-success" : "size-2 rounded-full bg-warning"
            }
          />
        </DetailsTrigger>
      ) : null}
      {visible.branch && props.branch ? (
        <DetailsTrigger handle={props.handle} block="branch" label={props.branch}>
          <GitBranchIcon aria-hidden />
          <span className="max-w-[21cqw] truncate">{props.branch}</span>
        </DetailsTrigger>
      ) : null}
      {visible.changes && changes && (changes.insertions || changes.deletions) ? (
        <button
          className={itemClass}
          type="button"
          onClick={props.onChanges}
          aria-label={gt`${{ additions: changes.insertions }} additions, ${{ deletions: changes.deletions }} deletions`}
        >
          <span className="text-diff-addition-foreground">
            +{changes.insertions.toLocaleString(locale)}
          </span>
          <span className="text-diff-deletion-foreground">
            −{changes.deletions.toLocaleString(locale)}
          </span>
        </button>
      ) : null}
      {visible.branch && props.pullRequest !== null ? (
        <button className={itemClass} type="button" onClick={props.onPullRequest}>
          <PullRequestGlyph.pullRequest aria-hidden className="text-success" />#{props.pullRequest}
        </button>
      ) : null}
      {props.working ? (
        <button className={itemClass} type="button" onClick={props.onActivity}>
          <LoaderIcon aria-hidden />
          <span className="@max-[40rem]:sr-only">{gt`${{ count: props.working }} working`}</span>
        </button>
      ) : null}
      <DetailsTrigger
        handle={props.handle}
        block="scripts"
        label={visible.scripts ? gt`Project actions` : gt`Thread details`}
      >
        <PlusIcon aria-hidden />
      </DetailsTrigger>
      <div data-status-end className="ms-auto flex items-center ps-2">
        {visible.context && context ? (
          <PopoverTrigger
            render={<button type="button" className={itemClass} />}
            handle={props.handle}
            data-status-block="context"
          >
            <span className="@max-[36rem]:sr-only">{gt({
              context: "context window row label",
            })`Context`}</span>
            <span className="text-foreground">
              {context.usedPercentage === null
                ? formatContextWindowTokens(context.usedTokens, locale)
                : `${Math.round(Math.min(100, Math.max(0, context.usedPercentage)))}%`}
            </span>
          </PopoverTrigger>
        ) : null}
        {visible.machineLoad ? (
          <PopoverTrigger
            handle={props.handle}
            data-status-block="machineLoad"
            render={
              <button type="button" className={`${itemClass} empty:hidden @max-[48rem]:hidden`} />
            }
          >
            <ThreadDetailsMachineLoad environmentId={props.threadRef.environmentId} compact />
          </PopoverTrigger>
        ) : null}
        {visible.lineage ? (
          props.onAgents ? (
            <button
              className={itemClass}
              type="button"
              onClick={props.onAgents}
              aria-label={gt`Agents`}
            >
              {agents}
            </button>
          ) : (
            <DetailsTrigger handle={props.handle} block="relationships" label={gt`Agents`}>
              {agents}
            </DetailsTrigger>
          )
        ) : null}
        {props.running > 0 ? (
          <button className={itemClass} type="button" onClick={props.onActivity}>
            <HammerIcon aria-hidden />
            {gt`${{ count: props.running }} running`}
          </button>
        ) : null}
      </div>
    </div>
  );
}
