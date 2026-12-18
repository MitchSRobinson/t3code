import { describe, expect, it } from "vite-plus/test";

import {
  moveThreadDetailsBlock,
  resolveThreadDetailsOrder,
  resolveThreadDetailsVisibility,
  setThreadDetailsItem,
  THREAD_DETAILS_ITEMS,
} from "./threadDetailsItems";

describe("thread details items", () => {
  it.each([
    {
      items: { usage: false, context: false, repositories: false },
      context: false,
    },
    {
      items: { usage: true, retired: false, gitActions: false },
      context: true,
    },
  ])("respects overrides and ignores retired items: %o", (row) => {
    const visibility = resolveThreadDetailsVisibility({
      threadDetailsItems: row.items,
    });
    expect(visibility).not.toHaveProperty("usage");
    expect(visibility.context).toBe(row.context);
    expect(visibility.servers).toBe(true);
    expect(visibility).not.toHaveProperty("gitActions");
    expect(visibility.repositories).toBe(false);
  });

  it("lets an explicit repository choice override the old Git actions preference", () => {
    const settings = {
      threadDetailsItems: { gitActions: false, scripts: true },
    };
    const repositories = THREAD_DETAILS_ITEMS.find((item) => item.id === "repositories")!;
    const visibility = resolveThreadDetailsVisibility({
      ...settings,
      threadDetailsItems: setThreadDetailsItem(settings, repositories, true),
    });
    expect(visibility.repositories).toBe(true);
    expect(visibility).not.toHaveProperty("scripts");
  });

  it("orders blocks from the saved list, keeping unknown ids out and missing ones near their default neighbor", () => {
    expect(
      resolveThreadDetailsOrder({
        threadDetailsOrder: [
          "relationships",
          "openIn",
          "scripts",
          "retired",
          "environment",
          "branch",
          "relationships",
        ],
      }),
    ).toEqual([
      "lineage",
      "sideChats",
      "tasks",
      "spacer",
      "context",
      "machineLoad",
      "permissions",
      "working",
      "agents",
      "running",
      "openIn",
      "environment",
      "workspace",
      "branch",
      "pullRequests",
      "issues",
      "changes",
      "repositories",
      "servers",
      "automations",
    ]);
  });

  it("saves an order equal to the default as empty", () => {
    const order = resolveThreadDetailsOrder({ threadDetailsOrder: [] });
    const moved = moveThreadDetailsBlock(order, "context", "environment");
    expect(moved[0]).toBe("context");
    expect(
      moveThreadDetailsBlock(
        resolveThreadDetailsOrder({ threadDetailsOrder: moved }),
        "context",
        "spacer",
      ),
    ).toEqual([]);
    expect(moveThreadDetailsBlock(order, "environment", "workspace").slice(0, 2)).toEqual([
      "workspace",
      "environment",
    ]);
  });
});
