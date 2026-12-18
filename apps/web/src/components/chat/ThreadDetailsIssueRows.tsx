import { threadIssueKeyOf, type ScopedThreadRef, type ThreadIssueLink } from "@t3tools/contracts";
import { useGT, useLocale, plural, part } from "gt-react";
import { MessageSquareIcon } from "lucide-react";
import type { MouseEvent } from "react";

import { cn } from "~/lib/utils";
import { useRightPanelStore } from "~/rightPanelStore";
import { useQuietThreadShell, useServerConfigs } from "~/state/entities";
import { useLinkedIssueDetail } from "~/state/issues";
import { textDirection } from "~/textDirection";

import {
  IssueGlyph,
  issueStatePresentation,
  issueTrackerPresentation,
} from "../issue/issuePresentation";
import {
  PULL_REQUEST_ROW_CLASS,
  PULL_REQUEST_ROW_NUMBER_CLASS,
  PullRequestRowLines,
} from "../pullRequest/PullRequestListRow";
import {
  PullRequestActorAvatar,
  PullRequestActorLabel,
} from "../pullRequest/pullRequestPresentation";
import { useShortStatusItem } from "./ShortStatusItem";
import {
  ThreadDetailsControl,
  ThreadDetailsLinks,
  ThreadDetailsLinksTrigger,
} from "./ThreadDetailsControl";
import { preloadIssueDetailPanel } from "./rightPanelSurfacePreload";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

function LinkedIssueRow({
  link,
  threadRef,
  compact,
  remaining = 0,
  mountScope,
  onOpen,
}: {
  link: ThreadIssueLink;
  threadRef: ScopedThreadRef;
  compact: boolean;
  remaining?: number;
  mountScope: "thread-details" | "linked-items" | "sidebar-tooltip";
  onOpen: (() => void) | undefined;
}) {
  const gt = useGT();
  const locale = useLocale();
  const configs = useServerConfigs();
  const short = useShortStatusItem() && compact;
  const detail = useLinkedIssueDetail(
    threadRef.environmentId,
    short ? undefined : link,
    mountScope,
  );
  const trackerPresentation = issueTrackerPresentation(link.tracker);
  const state = detail === null ? null : issueStatePresentation(detail.state);
  const Icon = state?.Icon ?? IssueGlyph.issue;
  const title = detail?.title ?? link.title;
  const anchorProps = {
    href: link.url,
    target: "_blank",
    rel: "noopener noreferrer",
    "aria-label": gt`Issue ${{ key: link.displayKey }}: ${{ title }}`,
    onPointerEnter: preloadIssueDetailPanel,
    onFocus: preloadIssueDetailPanel,
    onClick: (event: MouseEvent<HTMLElement>) => {
      event.stopPropagation();
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (configs.get(threadRef.environmentId)?.environment.capabilities.issues !== true) {
        if (mountScope === "thread-details") onOpen?.();
        return;
      }
      event.preventDefault();
      useRightPanelStore.getState().openIssue(threadRef, link);
      onOpen?.();
    },
  };
  const trackerIcon = (
    <trackerPresentation.Icon
      role="img"
      aria-label={trackerPresentation.providerName}
      className="size-3 shrink-0"
    />
  );
  const control =
    remaining > 0 ? (
      <ThreadDetailsControl
        aria-label={anchorProps["aria-label"]}
        render={<ThreadDetailsLinksTrigger remaining={remaining} />}
      />
    ) : (
      <ThreadDetailsControl render={<a {...anchorProps} />} />
    );
  if (short) {
    return (
      <SharedTooltipTrigger label={title} render={control}>
        {trackerIcon}
        {link.displayKey}
      </SharedTooltipTrigger>
    );
  }
  const glyph = (
    <Icon
      aria-hidden={state === null ? true : undefined}
      role={state === null ? undefined : "img"}
      aria-label={state?.label}
      className={cn("size-4 shrink-0", state?.toneClassName ?? "text-muted-foreground")}
    />
  );
  const comments =
    detail !== null && detail.commentCount > 0 ? (
      <span
        role="img"
        aria-label={gt`${plural(
          { count: detail.commentCount },
          {
            one: part`${{ count: detail.commentCount }} comment`,
            other: part`${{ count: detail.commentCount }} comments`,
          },
        )}`}
        className="inline-flex shrink-0 items-center gap-0.5 tabular-nums"
      >
        <MessageSquareIcon aria-hidden className="size-3" />
        <span aria-hidden>{detail.commentCount}</span>
      </span>
    ) : null;
  const assignedActors = detail?.assignees ?? [];
  const [firstAssignee] = assignedActors;
  const assigneeLabel = firstAssignee
    ? gt`Assignees: ${{
        names: new Intl.ListFormat(locale).format(
          assignedActors.map((assignee) => assignee.name || assignee.login),
        ),
      }}`
    : undefined;
  const assignees = firstAssignee ? (
    <SharedTooltipTrigger
      render={
        <span role="img" aria-label={assigneeLabel} className="flex shrink-0 items-center gap-1" />
      }
      label={assigneeLabel}
      disabled={mountScope === "sidebar-tooltip"}
    >
      <span className="flex items-center -space-x-1">
        {assignedActors.slice(0, 3).map((assignee) => (
          <PullRequestActorAvatar
            key={assignee.login}
            actor={assignee}
            className="ring-1 ring-background"
          />
        ))}
      </span>
      {assignedActors.length > 3 ? <span aria-hidden>+{assignedActors.length - 3}</span> : null}
    </SharedTooltipTrigger>
  ) : null;
  const status =
    assignees || comments ? (
      <>
        {assignees}
        {comments}
      </>
    ) : null;
  const lines = (
    <>
      {glyph}
      <PullRequestRowLines
        number={<span className={PULL_REQUEST_ROW_NUMBER_CLASS}>{link.displayKey}</span>}
        title={title}
        status={status}
        meta={
          <>
            {detail?.author ? (
              <PullRequestActorLabel actor={detail.author} tooltip={false} />
            ) : null}
            {trackerIcon}
            <span className="truncate">{link.scope}</span>
          </>
        }
        updatedAt={detail?.updatedAt ?? link.linkedAt}
      />
    </>
  );
  return compact ? (
    <SharedTooltipTrigger
      render={control}
      label={<div className="flex min-w-0 items-center gap-2">{lines}</div>}
      align="start"
      variant="glass"
      className="w-80 max-w-[calc(100vw-2rem)]"
    >
      {glyph}
      <span className="min-w-0 truncate text-start" dir={textDirection(title)}>
        {title}
      </span>
      <span aria-hidden className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {link.displayKey}
      </span>
      {trackerIcon}
      {status}
    </SharedTooltipTrigger>
  ) : (
    <a
      {...anchorProps}
      className={cn(
        PULL_REQUEST_ROW_CLASS,
        "px-2 hover:bg-accent/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
      )}
    >
      {lines}
    </a>
  );
}

export function ThreadDetailsIssueRows({
  links,
  threadRef,
  compact = true,
  mountScope = "thread-details",
  onOpen,
}: {
  links: ReadonlyArray<ThreadIssueLink>;
  threadRef: ScopedThreadRef;
  compact?: boolean;
  mountScope?: "thread-details" | "linked-items" | "sidebar-tooltip";
  onOpen?: () => void;
}) {
  const gt = useGT();
  const row = (link: ThreadIssueLink, inline: boolean, close = onOpen) => (
    <LinkedIssueRow
      key={threadIssueKeyOf(link)}
      link={link}
      threadRef={threadRef}
      compact={inline}
      remaining={inline ? links.length - 1 : 0}
      mountScope={mountScope}
      onOpen={close}
    />
  );
  const first = links[0];
  if (!compact || !first) return <>{links.map((link) => row(link, false))}</>;
  if (links.length === 1) return row(first, true);
  return (
    <ThreadDetailsLinks
      key={`${threadRef.environmentId}:${threadRef.threadId}`}
      title={gt`Linked issues`}
      renderList={(close) => links.map((link) => row(link, false, close))}
    >
      {row(first, true)}
    </ThreadDetailsLinks>
  );
}

export function ThreadDetailsThreadIssueRows({ threadRef }: { threadRef: ScopedThreadRef }) {
  const links = useQuietThreadShell(threadRef)?.issues ?? [];
  return <ThreadDetailsIssueRows links={links} threadRef={threadRef} />;
}
