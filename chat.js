import readline from "node:readline/promises";
import { streamText, stepCountIs } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { createMCPClient } from "@ai-sdk/mcp";

const MCP_URL = process.env.MCP_URL || "http://localhost:3000/mcp";
const MODEL = process.env.MODEL || "claude-sonnet-5-5";

if (!process.env.ANTHROPIC_API_KEY) {
  console.error("ANTHROPIC_API_KEY manquante (export ANTHROPIC_API_KEY=...)");
  process.exit(1);
}

// Client MCP (Streamable HTTP) -> les tools du serveur deviennent des tools du SDK Vercel
const mcpClient = await createMCPClient({
  transport: { type: "http", url: MCP_URL },
});
const tools = await mcpClient.tools();
console.log(`🔧 Tools MCP chargés : ${Object.keys(tools).join(", ")}`);
console.log('Tapez une demande (ex: "combien font 123 + 456 ?"), "exit" pour quitter.\n');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const messages = [];

try {
  while (true) {
    const input = (await rl.question("Vous > ")).trim();
    if (!input) continue;
    if (input === "exit") break;
    messages.push({ role: "user", content: input });

    // Boucle agentique : le modèle appelle les tools MCP jusqu'à avoir sa réponse finale
    const result = streamText({
      model: anthropic(MODEL),
      system: "Tu es un assistant. Utilise les tools disponibles pour toute addition.",
      messages,
      tools,
      stopWhen: stepCountIs(10),
      onStepFinish: ({ toolCalls }) => {
        for (const c of toolCalls) console.log(`  ⚙️  ${c.toolName}(${JSON.stringify(c.input)})`);
      },
    });

    process.stdout.write("Assistant > ");
    for await (const chunk of result.textStream) process.stdout.write(chunk);
    process.stdout.write("\n\n");

    // Ajoute les messages de l'assistant et des tools à l'historique
    messages.push(...(await result.response).messages);
  }
} finally {
  rl.close();
  await mcpClient.close();
}
