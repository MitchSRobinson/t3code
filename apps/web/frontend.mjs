import * as NodeChildProcess from "node:child_process";
import * as NodeEvents from "node:events";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeReadline from "node:readline";

process.chdir(import.meta.dirname);
const bind = { host: "127.0.0.1", port: 45733, strictPort: true, open: false };
const state = NodePath.resolve("../../../.frontend-spike");
const stable = state + "/current";
NodeFS.mkdirSync(state, { recursive: true, mode: 0o700 });
Object.assign(process.env, {
  HOME: state,
  PORT: String(bind.port),
  HOST: "",
  T3CODE_DEV_WEB_HOST: bind.host,
  T3CODE_PORT: "",
  T3CODE_SINGLE_ORIGIN_DEV: "1",
  APP_VERSION: "0.1.16",
});

const mode = process.argv[2];
if (mode === "build") {
  const outDir = NodeFS.mkdtempSync(state + "/release-");
  const { build } = await import("vite-plus");
  await build({ build: { outDir } });
  if (!NodeFS.existsSync(outDir + "/index.html")) throw Error("Missing entry");
  NodeFS.symlinkSync(outDir, outDir + ".link");
  NodeFS.renameSync(outDir + ".link", stable);
  console.log("Built", outDir);
} else if (process.send && ["stable", "live"].includes(mode)) {
  process.on("disconnect", () => process.exit());
  const { createServer, preview } = await import("vite-plus");
  if (mode === "stable")
    await preview({ preview: bind, build: { outDir: NodeFS.readlinkSync(stable) } });
  else await (await createServer({ server: bind })).listen();
  process.send("ready");
} else {
  if (mode) throw Error("Run without arguments for the console, or with build");
  let child;
  let active = "stopped";
  async function stop() {
    if (!child) return;
    const exited = NodeEvents.once(child, "exit");
    child.disconnect(); // Our child exits on IPC close, including with an open watch.
    await exited;
  }
  console.log("Commands: stable, live, status, stop, quit");
  const lines = NodeReadline.createInterface({ input: process.stdin });
  try {
    for await (const line of lines) {
      const command = line.trim();
      if (command === "quit") break;
      if (command === "stable" && !NodeFS.existsSync(stable + "/index.html")) {
        console.error("Run node frontend.mjs build first");
        continue;
      }
      if (["live", "stable", "stop"].includes(command)) {
        await stop();
        if (command !== "stop") {
          child = NodeChildProcess.fork(import.meta.filename, [command], {
            stdio: ["ignore", "inherit", "inherit", "ipc"],
          });
          await new Promise((resolve) => {
            child.once("exit", () => {
              child = undefined;
              active = "stopped";
              resolve();
            });
            child.once("message", () => {
              active = command;
              resolve();
            });
          });
        }
      }
      console.log(active, child?.pid ?? "-", "http://127.0.0.1:" + bind.port);
    }
  } finally {
    await stop();
  }
}
