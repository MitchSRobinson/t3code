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
      legacy: true,
      items: { usage: false, context: false, repositories: false },
      usage: false,
      context: false,
    },
    {
      legacy: false,
      items: { usage: true, retired: false, gitActions: false },
      usage: true,
      context: true,
    },
  ])("respects overrides and the retired Usage flag: %o", (row) => {
    const visibility = resolveThreadDetailsVisibility({
      threadDetailsItems: row.items,
      threadDetailsUsageEnabled: row.legacy,
    });
    expect(visibility.usage).toBe(row.usage);
    expect(visibility.context).toBe(row.context);
    expect(visibility.servers).toBe(true);
    expect(visibility).not.toHaveProperty("gitActions");
    expect(visibility.repositories).toBe(false);
  });

  it("lets an explicit repository choice override the old Git actions preference", () => {
    const settings = {
      threadDetailsItems: { gitActions: false, scripts: true },
      threadDetailsUsageEnabled: false,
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
      "relationships",
      "tasks",
      "usage",
      "context",
      "machineLoad",
      "environment",
      "workspace",
      "branch",
      "git",
      "repositories",
      "servers",
      "automations",
    ]);
  });

  it("saves an order equal to the default as empty", () => {
    const order = resolveThreadDetailsOrder({ threadDetailsOrder: [] });
    const moved = moveThreadDetailsBlock(order, "usage", "environment");
    expect(moved[0]).toBe("usage");
    expect(
      moveThreadDetailsBlock(
        resolveThreadDetailsOrder({ threadDetailsOrder: moved }),
        "usage",
        "tasks",
      ),
    ).toEqual([]);
    expect(moveThreadDetailsBlock(order, "environment", "workspace").slice(0, 2)).toEqual([
      "workspace",
      "environment",
    ]);
  });
});
