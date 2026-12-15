import * as NodeAssert from "node:assert/strict";
import * as NodeModule from "node:module";
import * as NodeChildProcess from "node:child_process";
import * as NodeEvents from "node:events";
import * as NodeFS from "node:fs";
import * as NodeTimersPromises from "node:timers/promises";
import { runPromise as run } from "effect/Effect";

process.chdir(import.meta.dirname);
let pings = 0;
let encoding = "identity",
  wire,
  tamper = false;
globalThis.testFetch = async (url, init) => {
  const response = await fetch(url, {
    ...init,
    headers: { ...init.headers, "accept-encoding": encoding },
  });
  wire = response.headers.get("content-encoding") ?? "identity";
  if (response.headers.get("content-type") === "text/event-stream") {
    const body = response.body.pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          if (Buffer.from(chunk).includes(": ping")) pings++;
          controller.enqueue(chunk);
        },
      }),
    );
    return new Response(body, { status: response.status, headers: response.headers });
  }
  if (!tamper) return response;
  const bytes = new Uint8Array(await response.arrayBuffer());
  bytes[0] ^= 1;
  return new Response(bytes, { headers: response.headers, status: response.status });
};
NodeModule.registerHooks({
  resolve(name, context, next) {
    return name === "electron"
      ? {
          shortCircuit: true,
          url: "data:text/javascript,export const net={fetch:globalThis.testFetch}",
        }
      : next(name, context);
  },
});
const { openDevFrontend, serverFingerprint, proxyRequest } =
  await import("../desktop/src/electron/FrontendServer.ts");
const server = "http://127.0.0.1:45733";
const controller = NodeChildProcess.spawn(process.execPath, ["frontend.mjs"], {
  stdio: ["pipe", "inherit", "inherit"],
});
const done = NodeEvents.once(controller, "exit");
const send = (command) => controller.stdin.write(command + "\n");
let current,
  watch,
  selection = { server };
const request = (path, source = current.source) =>
  run(proxyRequest(new Request("t3code://app" + path), source, "app"));
async function change(mode) {
  send(mode);
  const start = Date.now();
  if (watch) await watch;
  const old = current;
  let retries = 0;
  while (!(current = await run(openDevFrontend(selection)))) {
    NodeAssert.ok(Date.now() - start < 60000, "reconnect timeout");
    retries++;
    await NodeTimersPromises.setTimeout(1000);
  }
  selection = current.selection;
  watch = run(current.watch);
  console.log(
    mode,
    serverFingerprint(selection.publicKey),
    current.source.identity.instance,
    retries,
    "misses",
    Date.now() - start,
    "ms",
  );
  if (old) {
    NodeAssert.notEqual(old.source.identity.instance, current.source.identity.instance);
    NodeAssert.equal((await request("/", old.source)).status, 503);
  }
  NodeAssert.equal(await run(openDevFrontend({ server, publicKey: "wrong" })), undefined);
  NodeAssert.equal((await request("/api/test")).status, 404);
  send("status");
}
async function get(path, accept = "identity") {
  encoding = accept;
  const response = await request(path);
  const bytes = Buffer.from(await response.arrayBuffer());
  console.log(path, accept, wire, response.status, bytes.length);
  NodeAssert.equal(response.status, 200);
  NodeAssert.equal(wire, accept);
  return bytes;
}
async function stable() {
  const dir = NodeFS.readlinkSync("../../../.frontend-spike/current");
  const html = await get("/");
  NodeAssert.deepEqual(html, NodeFS.readFileSync(dir + "/index.html"));
  const entry = html.toString().match(/src="(\/assets\/[^"]+\.js)"/)[1];
  for (const path of ["/", entry + "?v=1"]) {
    for (const accept of ["identity", "gzip", "br"]) {
      const bytes = await get(path, accept);
      NodeAssert.deepEqual(bytes, path === "/" ? html : NodeFS.readFileSync(dir + entry));
    }
  }
  const icon = await get("/icon-512x512.png");
  NodeAssert.deepEqual(icon, NodeFS.readFileSync(dir + "/icon-512x512.png"));
  tamper = true;
  NodeAssert.equal((await request(entry)).status, 503);
  tamper = false;
  return entry;
}
async function live() {
  const html = await get("/", "gzip");
  NodeAssert.ok(html.includes("/@vite/client"));
  const client = (await get("/@vite/client", "gzip")).toString();
  NodeAssert.ok(client.includes(server));
  const token = client.match(/const wsToken = "([^"]+)"/)[1];
  const socket = new WebSocket(server.replace("http:", "ws:") + "/?token=" + token, "vite-hmr");
  const file = "src/frontend-spike-" + process.pid + ".js";
  const module = (value) =>
    "export const value = " + value + "; if(import.meta.hot) import.meta.hot.accept();";
  NodeFS.writeFileSync(file, module(1), { flag: "wx" });
  try {
    const messages = [];
    socket.onmessage = (e) => messages.push(JSON.parse(e.data));
    async function waitFor(predicate) {
      for (let i = 0; i < 200; i++) {
        const found = messages.find(predicate);
        if (found) return found;
        await NodeTimersPromises.setTimeout(100);
      }
      throw Error("No HMR event: " + JSON.stringify(messages).slice(0, 300));
    }
    await waitFor((m) => m.type === "connected");
    NodeAssert.ok((await get("/" + file)).includes("value = 1"));
    NodeFS.writeFileSync(file, module(2));
    const update = await waitFor(
      (m) => m.type === "update" && m.updates.some((u) => u.path === "/" + file),
    );
    const timestamp = update.updates.find((u) => u.path === "/" + file).timestamp;
    NodeAssert.ok((await get("/" + file + "?t=" + timestamp)).includes("value = 2"));
    console.log("HMR updated", timestamp);
  } finally {
    socket.close();
    NodeFS.unlinkSync(file);
  }
}
try {
  await change("stable");
  const first = await stable();
  await change("live");
  await live();
  const start = Date.now();
  while (!pings && Date.now() - start < 18000) await NodeTimersPromises.setTimeout(200);
  NodeAssert.ok(pings > 0);
  console.log("watch pings", pings);
  if (process.argv[2]) {
    const link = "../../../.frontend-spike/current";
    const release = NodeFS.realpathSync("../../../.frontend-spike/" + process.argv[2]);
    NodeAssert.ok(
      release.startsWith(NodeFS.realpathSync("../../../.frontend-spike") + "/release-"),
    );
    NodeFS.readFileSync(release + "/index.html");
    NodeFS.symlinkSync(release, link + ".next");
    NodeFS.renameSync(link + ".next", link);
  }
  await change("stable");
  const last = await stable();
  if (process.argv[2]) NodeAssert.notEqual(first, last);
  console.log("PASS", first, last);
} finally {
  controller.stdin.end("quit\n");
  await done;
  await NodeAssert.rejects(
    fetch(server, { signal: AbortSignal.timeout(2000) }),
    (error) => error.cause?.code === "ECONNREFUSED",
  );
  console.log("Stopped, loopback refused connection");
}
