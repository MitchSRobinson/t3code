/// <reference lib="dom" />
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import { CommandId, IssueTrackerKind, ProjectId, ThreadId } from "@t3tools/contracts";
import { expect } from "e2e";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";

import { T3_HOME } from "../e2e.config.ts";
import { rpcClient, runPromise, test, WEB } from "./t3.ts";

const uuid = Effect.flatMap(SecureRandom.SecureRandom, (random) => random.uuidV4());

const linkThreadItems = Effect.fn("scenario.linkThreadItems")(
  function* (origin: string, threadId: ThreadId) {
    const client = yield* rpcClient(T3_HOME, origin);
    const { thread } = yield* client["orchestration.getThreadProjection"]({ threadId });
    for (const [index, title] of [
      [1, "First linked issue"],
      [2, "Second linked issue"],
    ] as const) {
      yield* client["orchestration.dispatchCommand"]({
        type: "thread.issue.link",
        commandId: CommandId.make(yield* uuid),
        threadId,
        tracker: IssueTrackerKind.make("github"),
        host: "github.scenario.invalid",
        scope: "example/demo",
        key: String(index),
        projectId: ProjectId.make(thread.projectId),
        url: `https://github.scenario.invalid/example/demo/issues/${index}`,
        displayKey: `#${index}`,
        title,
        source: "manual",
      });
    }
    for (const [number, title, updatedAt] of [
      [101, "First pull request", "2026-01-01T00:00:00.000Z"],
      [102, "Second pull request", "2026-01-02T00:00:00.000Z"],
    ] as const) {
      const key = {
        threadId,
        host: "github.scenario.invalid",
        repository: "example/demo",
        number,
      };
      yield* client["orchestration.dispatchCommand"]({
        type: "thread.pull-request.link",
        commandId: CommandId.make(yield* uuid),
        ...key,
        url: `https://github.scenario.invalid/example/demo/pull/${number}`,
        source: "manual",
      });
      yield* client["orchestration.dispatchCommand"]({
        type: "thread.pull-request-link.sync",
        commandId: CommandId.make(yield* uuid),
        ...key,
        snapshot: {
          state: "open",
          title,
          headBranch: `change-${number}`,
          baseBranch: "main",
          isDraft: false,
          updatedAt,
          syncedAt: updatedAt,
        },
        stack: null,
      });
    }
  },
  Effect.scoped,
  Effect.provide(NodeCrypto.layer),
);

test(
  "Status bar opens linked pull requests and issues without expanding the bar",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const project = await t3.project("demo");
    const stackedThread = await t3.thread({
      project,
      title: "Stacked pull requests",
      messages: ["Stacked prompt"],
    });
    await runPromise(linkThreadItems(app.baseUrl ?? "", ThreadId.make(stackedThread.threadId)));

    await browser.setViewport({ width: 1440, height: 900 });
    await t3.open(stackedThread);

    const bar = browser.locator("[data-thread-status-bar]");
    const pr = bar.getByRole("button", /#102/);
    const issue = bar.getByRole("button", /First linked issue/);
    await pr.getByText("+ 1 more", { exact: true }).tap();
    const prs = screen.getByRole("dialog", "Pull requests");
    await prs.getByText(/#102.*Second pull request/).waitFor();
    await prs.getByText(/#101.*First pull request/).waitFor();
    await app.screenshot("linked-pull-requests");
    await browser.keyboard.press("Escape");
    await prs.waitFor({ state: "detached" });
    await issue.getByText("+ 1 more", { exact: true }).waitFor();
    await issue.tap();
    const issues = screen.getByRole("dialog", "Linked issues");
    await issues.getByText("First linked issue", { exact: true }).waitFor();
    await issues.getByText("Second linked issue", { exact: true }).waitFor();
    await app.screenshot("linked-issues");
    await browser.keyboard.press("Escape");
    await issues.waitFor({ state: "detached" });
    expect(await bar.getByText("Second linked issue").isVisible()).toBe(false);
    expect(await bar.getByText(/First pull request/).isVisible()).toBe(false);
  },
);
