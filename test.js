import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const PORT = process.env.TEST_PORT || "3999";

// Démarre le serveur et attend qu'il soit prêt
const server = spawn("node", ["server.js"], {
  env: { ...process.env, PORT },
  stdio: ["ignore", "pipe", "inherit"],
});
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.once("exit", (code) => reject(new Error(`Serveur arrêté (code ${code})`)));
  server.stdout.on("data", (d) => d.toString().includes("prêt") && resolve());
});

const client = new Client({ name: "test-client", version: "1.0.0" }, { capabilities: {} });
let failed = false;

try {
  await client.connect(new StreamableHTTPClientTransport(`http://localhost:${PORT}/mcp`));

  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["additionner", "ping"]);
  console.log("✔ listTools : additionner, ping");

  const sum = await client.callTool({ name: "additionner", arguments: { a: 10, b: 32 } });
  assert.equal(sum.content[0].text, "Résultat: 42");
  console.log("✔ additionner(10, 32) = 42");

  const ping = await client.callTool({ name: "ping", arguments: {} });
  assert.equal(ping.content[0].text, "pong");
  console.log("✔ ping = pong");
} catch (err) {
  failed = true;
  console.error("✘", err.message);
} finally {
  await client.close().catch(() => {});
  server.removeAllListeners("exit");
  server.kill();
}
process.exit(failed ? 1 : 0);
