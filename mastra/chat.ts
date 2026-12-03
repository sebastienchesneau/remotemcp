import readline from "node:readline/promises";
import { Agent } from "@mastra/core/agent";
import { MCPClient } from "@mastra/mcp";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

const MCP_URL = process.env.MCP_URL ?? "http://localhost:3000/mcp";
const { OPENROUTER_API_KEY, MODEL, OPENROUTER_PROVIDER } = process.env;
if (!OPENROUTER_API_KEY || !MODEL) throw new Error("OPENROUTER_API_KEY et MODEL requis (voir ../.env)");

const openrouter = createOpenRouter({ apiKey: OPENROUTER_API_KEY });
const model = openrouter.chat(
  MODEL.replace(/^openrouter\//, ""),
  OPENROUTER_PROVIDER ? { provider: { only: [OPENROUTER_PROVIDER] } } : {},
);

// Client MCP Mastra (Streamable HTTP) -> tools Mastra (nommés "<serveur>_<tool>")
const mcp = new MCPClient({ servers: { demo: { url: new URL(MCP_URL) } } });
const tools = await mcp.listTools();
console.log(`🔧 Tools MCP chargés : ${Object.keys(tools).join(", ")}`);
console.log('Tapez une demande (ex: "combien font 123 + 456 ?"), "exit" pour quitter.\n');

const agent = new Agent({
  id: "assistant",
  name: "assistant",
  instructions: "Tu es un assistant. Utilise les tools disponibles pour toute addition.",
  model,
  tools,
});

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const messages: any[] = [];

try {
  while (true) {
    const input = (await rl.question("Vous > ")).trim();
    if (!input) continue;
    if (input === "exit") break;
    messages.push({ role: "user", content: input });

    // maxSteps = nombre max d'allers-retours modèle <-> tools (boucle agentique)
    const stream = await agent.stream(messages, {
      maxSteps: 10,
      onStepFinish: ({ toolCalls }: any) => {
        for (const c of toolCalls ?? []) {
          const p = c.payload ?? c;
          console.log(`\n  ⚙️  ${p.toolName}(${JSON.stringify(p.args ?? p.input)})`);
        }
      },
    });

    process.stdout.write("Assistant > ");
    for await (const chunk of stream.textStream) process.stdout.write(chunk);
    process.stdout.write("\n\n");

    // Historique complet (assistant + tools) renvoyé au tour suivant
    messages.push(...(await stream.response).messages);
  }
} finally {
  rl.close();
  await mcp.disconnect();
}
