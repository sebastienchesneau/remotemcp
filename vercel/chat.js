import readline from "node:readline/promises";
import { streamText, isStepCount } from "ai";
import { model } from "./model.js";
import { createMCPClient } from "@ai-sdk/mcp";

const MCP_URL = process.env.MCP_URL || "http://localhost:3000/mcp";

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
      model,
      system: "Tu es un assistant. Utilise les tools disponibles pour toute addition.",
      messages,
      tools,
      stopWhen: isStepCount(10), // défaut = 1 seul step : sans ça, pas de réponse finale après le tool
      onStepFinish: ({ toolCalls }) => {
        for (const c of toolCalls) console.log(`\n  ⚙️  ${c.toolName}(${JSON.stringify(c.input)})`);
      },
    });

    process.stdout.write("Assistant > ");
    for await (const chunk of result.textStream) process.stdout.write(chunk);
    process.stdout.write("\n\n");

    // Ajoute les messages de l'assistant et des tools de TOUS les steps à l'historique
    messages.push(...(await result.responseMessages));
  }
} finally {
  rl.close();
  await mcpClient.close();
}
