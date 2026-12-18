import { useShortStatusItem } from "./ShortStatusItem";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  ThreadDetailsControl,
  ThreadDetailsLinks,
  ThreadDetailsLinksTrigger,
} from "./ThreadDetailsControl";
import type {
  EnvironmentId,
  ProjectId,
  ScopedThreadRef,
  ThreadPullRequestLink,
} from "@t3tools/contracts";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import {
  pullRequestListLines,
  resolveThreadPullRequestChains,
  threadPullRequestKeyOf,
} from "@t3tools/client-runtime/thread-pull-requests";
import { useGT, useMessages } from "gt-react";
import type { ComponentProps, MouseEvent as ReactMouseEvent } from "react";

import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import {
  findProjectForChangeRequest,
  findProjectOnChangeRequestHost,
} from "@t3tools/client-runtime/change-request-links";

import type { ComposerThreadTarget } from "~/composerDraftStore";
import { useProjects, useQuietThreadShell } from "~/state/entities";
import { useEnvironmentQuery } from "~/state/query";
import { vcsEnvironment } from "~/state/vcs";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";

import { useOpenPrLink } from "../../lib/openPullRequestLink";
import {
  resolveDisplayedThreadPr,
  useLinkedPullRequestStatus,
  prStatusIndicator,
  useThreadDisplayedPullRequest,
} from "../ThreadStatusIndicators";

import { ThreadDetailsPrRow } from "./ThreadDetailsPrRow";

function ThreadDetailsPrLinkRow({
  environmentId,
  projectId,
  link,
  onOpen,
  onActed,
  onStopWatching,
  composerTarget,
}: {
  environmentId: EnvironmentId;
  projectId: ProjectId | null;
  link: ThreadPullRequestLink;
  onOpen: (event: ReactMouseEvent<HTMLElement>) => void;
  onActed?: (() => void) | undefined;
  onStopWatching?: (() => void) | undefined;
  composerTarget?: ComposerThreadTarget | undefined;
}) {
  const m = useMessages();
  const projects = useProjects();
  const parsed = sourceControlClients.parseChangeRequestUrl(link.url)?.link;
  const project =
    parsed === undefined
      ? null
      : (findProjectOnChangeRequestHost(
          projects.filter((candidate) => candidate.environmentId === environmentId),
          parsed,
        ) ?? null);
  const linked = useLinkedPullRequestStatus(environmentId, projectId, link);
  const pr = linked?.pr ?? null;
  return (
    <ThreadDetailsPrRow
      environmentId={environmentId}
      pr={pr}
      number={link.number}
      reference={link}
      status={prStatusIndicator(pr, linked?.sourceControlProvider, m)}
      project={project}
      label={`#${link.number}${pr?.title ? `: ${pr.title}` : ""}`}
      onOpen={onOpen}
      onStopWatching={onStopWatching}
      composerTarget={composerTarget}
      {...(onActed ? { onActed } : {})}
    />
  );
}

function ThreadDetailsPrRows({
  threadRef,
  projectId,
  links,
  currentLink,
  onOpenLink,
  ...row
}: ComponentProps<typeof ThreadDetailsPrRow> & {
  threadRef: ScopedThreadRef;
  projectId: ProjectId | null;
  links: ReadonlyArray<ThreadPullRequestLink>;
  currentLink: ThreadPullRequestLink | null;
  onOpenLink: (event: ReactMouseEvent<HTMLElement>, url: string) => void;
}) {
  const gt = useGT();
  const short = useShortStatusItem();
  const watch = useAtomCommand(threadEnvironment.watchPullRequest, { reportFailure: true });
  const stopWatching = (link: ThreadPullRequestLink | null) =>
    link?.watch === undefined
      ? undefined
      : () =>
          void watch({
            environmentId: threadRef.environmentId,
            input: {
              threadId: threadRef.threadId,
              host: link.host,
              repository: link.repository,
              number: link.number,
              watching: false,
            },
          });
  const rest =
    currentLink === null
      ? []
      : pullRequestListLines(resolveThreadPullRequestChains(links))
          .map((line) => line.link)
          .filter((link) => threadPullRequestKeyOf(link) !== threadPullRequestKeyOf(currentLink));
  const remaining = rest.length;
  const Icon = row.status?.Icon ?? PullRequestGlyph.pullRequest;
  const currentRow = short ? (
    <SharedTooltipTrigger
      label={row.label}
      render={
        <ThreadDetailsControl
          aria-label={row.label}
          {...(remaining > 0
            ? { render: <ThreadDetailsLinksTrigger remaining={remaining} /> }
            : { onClick: row.onOpen })}
          onAuxClick={row.onOpen}
        />
      }
    >
      <Icon aria-hidden className={row.status?.colorClass} />#{row.number}
    </SharedTooltipTrigger>
  ) : (
    <ThreadDetailsPrRow {...row} remaining={remaining} onStopWatching={stopWatching(currentLink)} />
  );
  if (remaining === 0) return currentRow;
  return (
    <ThreadDetailsLinks
      key={`${threadRef.environmentId}:${threadRef.threadId}`}
      title={gt`Pull requests`}
      renderList={(close) => (
        <>
          <ThreadDetailsPrRow
            {...row}
            onStopWatching={stopWatching(currentLink)}
            onOpen={(event) => {
              row.onOpen(event);
              close();
            }}
          />
          {rest.map((link) => (
            <ThreadDetailsPrLinkRow
              key={threadPullRequestKeyOf(link)}
              environmentId={row.environmentId}
              projectId={projectId}
              link={link}
              onOpen={(event) => {
                onOpenLink(event, link.url);
                close();
              }}
              onActed={row.onActed}
              onStopWatching={stopWatching(link)}
              composerTarget={row.composerTarget}
            />
          ))}
        </>
      )}
    >
      {currentRow}
    </ThreadDetailsLinks>
  );
}

/** Linked pull requests need no repository; only the branch's own pull request comes from git. */
export function ThreadDetailsThreadPrRows({
  threadRef,
  project,
  gitCwd = null,
  threadBranch = null,
  composerTarget,
}: {
  threadRef: ScopedThreadRef;
  project: EnvironmentProject | null;
  gitCwd?: string | null;
  threadBranch?: string | null;
  composerTarget?: ComposerThreadTarget | undefined;
}) {
  const thread = useQuietThreadShell(threadRef);
  const status = useEnvironmentQuery(
    gitCwd === null
      ? null
      : vcsEnvironment.status({ environmentId: threadRef.environmentId, input: { cwd: gitCwd } }),
  );
  const branchPr = resolveDisplayedThreadPr({
    threadBranch,
    gitStatus: status.data,
    pullRequests: thread?.pullRequests,
  });
  const displayed = useThreadDisplayedPullRequest(
    threadRef.environmentId,
    thread,
    branchPr,
    status.data?.sourceControlProvider,
  );
  const openPrLink = useOpenPrLink(threadRef);
  const { currentLink, pr, number, url } = displayed;
  const projects = useProjects();
  const parsed =
    currentLink === null
      ? undefined
      : sourceControlClients.parseChangeRequestUrl(currentLink.url)?.link;
  // Merge settings belong to the project holding the linked repository, the thread's own first.
  const rowProject =
    parsed === undefined || (project !== null && findProjectForChangeRequest([project], parsed))
      ? project
      : (findProjectForChangeRequest(
          projects.filter((candidate) => candidate.environmentId === threadRef.environmentId),
          parsed,
        ) ?? project);
  if (number === undefined || url === undefined) return null;
  const label = `#${number}${pr?.title.trim() ? `: ${pr.title}` : ""}`;
  return (
    <ThreadDetailsPrRows
      threadRef={threadRef}
      projectId={thread?.projectId ?? null}
      links={thread?.pullRequests ?? []}
      currentLink={currentLink}
      onOpenLink={openPrLink}
      environmentId={threadRef.environmentId}
      pr={pr}
      number={number}
      reference={currentLink}
      status={displayed.status}
      project={rowProject}
      label={label}
      onOpen={(event) => openPrLink(event, url)}
      composerTarget={composerTarget}
      {...(gitCwd !== null ? { onActed: () => status.refresh() } : {})}
    />
  );
}
