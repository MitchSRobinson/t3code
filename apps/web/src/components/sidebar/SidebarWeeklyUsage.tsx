import { useAtomValue } from "@effect/atom-react";
import type { ServerProvider } from "@t3tools/contracts";
import {
  type LimitPoolWindow,
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
} from "@t3tools/shared/usageLimits";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import { Link } from "@tanstack/react-router";
import { useGT, useMessages } from "gt-react";
import { Fragment, memo } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useQuietThreadShells } from "../../state/entities";
import { environmentPresentations } from "../../state/presentation";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { providerClients } from "../settings/providerDriverMeta";
import { readUsagePagePreferences, saveUsagePagePreferences } from "../usage/usagePagePreferences";

function nextReset(window: LimitPoolWindow, now: number) {
  return (
    window.resets.find((r) => r.at > now && r.restoresPercent > 0) ??
    window.resets.find((r) => r.at > now)
  );
}

function openLimits() {
  saveUsagePagePreferences({ ...readUsagePagePreferences(), metric: "limits" });
}

export const SidebarWeeklyUsage = memo(function SidebarWeeklyUsage() {
  const gt = useGT();
  const m = useMessages();
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const cutoff = now - 7 * 86400000;
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const threads = useQuietThreadShells();
  const active = new Set<ServerProvider["driver"]>();
  for (const thread of threads) {
    const run = thread.latestRun;
    const at = run?.completedAt ?? run?.startedAt ?? thread.latestUserMessageAt;
    if (!at || Date.parse(at) < cutoff) continue;
    const id = thread.runtime?.providerInstanceId ?? thread.providerInstanceId;
    const provider = presentations
      .get(thread.environmentId)
      ?.serverConfig?.providers.find((p) => p.instanceId === id);
    if (provider) active.add(provider.driver);
  }

  // Pool the same login across machines just as the Usage page does. Current weekly
  // spend also covers activity in archived threads and on other devices.
  const windows = new Map<ServerProvider["driver"], LimitPoolWindow>();
  const sessions = new Map<ServerProvider["driver"], LimitPoolWindow>();
  for (const pool of collectLimitPools(collectLimitAccounts(presentations), now)) {
    const shown = displayLimitWindows(pool);
    const session = shown.find((w) => w.kind === "session");
    if (pool.driver === "claudeAgent" && session) sessions.set(pool.driver, session);
    const weekly = shown.find(
      (w) => w.kind === "weekly" && (pool.driver !== "claudeAgent" || w.id === "seven_day"),
    );
    if (!weekly) continue;
    windows.set(pool.driver, weekly);
    if (
      weekly.members.some(
        ({ account, window }) =>
          window.usedPercent > 0 &&
          Date.parse(account.limits.checkedAt) >= cutoff &&
          (!window.resetsAt || Date.parse(window.resetsAt) > now),
      )
    ) {
      active.add(pool.driver);
    }
  }
  const rows = [...active]
    .map((driver) => {
      const weekly = windows.get(driver);
      const session = sessions.get(driver);
      return {
        driver,
        label: providerClients.get(driver)?.label ?? driver,
        left: weekly?.remainingPercent,
        reset: weekly && nextReset(weekly, now),
        period: weekly?.label,
        session: session && {
          left: session.remainingPercent,
          reset: nextReset(session, now),
          period: session.label,
        },
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  if (!rows.length) return null;

  return (
    <div
      aria-label={gt`Usage limits`}
      role="group"
      className="grid grid-cols-[auto_minmax(2rem,1fr)_max-content_max-content] gap-x-2 text-xs tabular-nums"
    >
      {rows.map(({ driver, label, left, reset, period, session }) => {
        const duration = reset ? formatDuration(reset.at - now, m) : null;
        const description = [
          label,
          left !== undefined && period
            ? gt`${{ label: period }}: ${{ left }}% left`
            : gt`Unavailable`,
          duration && gt`Resets in ${{ duration }}`,
        ]
          .filter(Boolean)
          .join(" · ");
        const sessionDuration = session?.reset ? formatDuration(session.reset.at - now, m) : null;
        const sessionDescription =
          session &&
          [
            label,
            gt`${{ label: session.period }}: ${{ left: session.left }}% left`,
            sessionDuration && gt`Resets in ${{ duration: sessionDuration }}`,
          ]
            .filter(Boolean)
            .join(" · ");
        return (
          <Fragment key={driver}>
            <Link
              to="/usage"
              aria-label={description}
              title={description}
              onClick={openLimits}
              className="col-span-full grid h-7 grid-cols-subgrid items-center gap-x-2 rounded-md px-2 hover:bg-accent focus-visible:ring-inset focus-visible:ring-1 focus-visible:ring-ring"
            >
              <span className="flex items-center gap-1.5">
                <ProviderInstanceIcon
                  driverKind={driver}
                  displayName={label}
                  iconClassName="size-3.5"
                />
                <span className="hidden max-w-20 truncate @min-[15rem]:block">{label}</span>
              </span>
              <span className="h-1 overflow-hidden rounded-full bg-muted-foreground/20">
                <span
                  className="block h-full rounded-full bg-foreground/55"
                  style={{ width: `${left ?? 0}%` }}
                />
              </span>
              <span className="text-end font-medium">{left === undefined ? "–" : `${left}%`}</span>
              <span className="text-end text-muted-foreground">{duration ?? "–"}</span>
            </Link>
            {session && (
              <Link
                to="/usage"
                aria-label={sessionDescription ?? undefined}
                title={sessionDescription ?? undefined}
                onClick={openLimits}
                className="col-span-full grid h-7 grid-cols-subgrid items-center gap-x-2 rounded-md px-2 text-muted-foreground hover:bg-accent focus-visible:ring-inset focus-visible:ring-1 focus-visible:ring-ring"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden className="relative size-3.5 shrink-0">
                    <span className="absolute -top-0.5 bottom-1.25 start-1.5 w-2 rounded-es-sm border-s border-b border-muted-foreground/40" />
                  </span>
                  <span className="truncate">{session.period}</span>
                </span>
                <span className="h-1 overflow-hidden rounded-full bg-muted-foreground/20">
                  <span
                    className="block h-full rounded-full bg-foreground/40"
                    style={{ width: `${session.left}%` }}
                  />
                </span>
                <span className="text-end font-medium">{session.left}%</span>
                <span className="text-end">{sessionDuration ?? "–"}</span>
              </Link>
            )}
          </Fragment>
        );
      })}
    </div>
  );
});
