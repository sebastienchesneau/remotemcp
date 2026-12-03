import readline from "node:readline/promises";
import { ChatOpenAI } from "@langchain/openai";
import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import { MemorySaver } from "@langchain/langgraph";
import { createAgent } from "langchain";

const MCP_URL = process.env.MCP_URL ?? "http://localhost:3000/mcp";
const { OPENROUTER_API_KEY, MODEL, OPENROUTER_PROVIDER } = process.env;
if (!OPENROUTER_API_KEY || !MODEL) throw new Error("OPENROUTER_API_KEY et MODEL requis (voir ../.env)");

// OpenRouter est compatible OpenAI : on pointe ChatOpenAI dessus
const model = new ChatOpenAI({
  model: MODEL.replace(/^openrouter\//, ""),
  apiKey: OPENROUTER_API_KEY,
  configuration: { baseURL: "https://openrouter.ai/api/v1" },
  modelKwargs: OPENROUTER_PROVIDER ? { provider: { only: [OPENROUTER_PROVIDER] } } : {},
});

// Client MCP (Streamable HTTP) -> tools LangChain
const mcp = new MultiServerMCPClient({
  prefixToolNameWithServerName: false,
  mcpServers: { demo: { transport: "http", url: MCP_URL } },
});
const tools = await mcp.getTools();
console.log(`🔧 Tools MCP chargés : ${tools.map((t) => t.name).join(", ")}`);
console.log('Tapez une demande (ex: "combien font 123 + 456 ?"), "exit" pour quitter.\n');

// Agent ReAct (graphe model <-> tools). Le checkpointer garde l'historique par thread_id.
const agent = createAgent({
  model,
  tools,
  systemPrompt: "Tu es un assistant. Utilise les tools disponibles pour toute addition.",
  checkpointer: new MemorySaver(),
});

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const config = { configurable: { thread_id: "chat-1" }, recursionLimit: 25 };

try {
  while (true) {
    const input = (await rl.question("Vous > ")).trim();
    if (!input) continue;
    if (input === "exit") break;

    process.stdout.write("Assistant > ");
    const stream = await agent.stream(
      { messages: [{ role: "user", content: input }] },
      { ...config, streamMode: ["messages", "updates"] },
    );
    for await (const [mode, data] of stream) {
      if (mode === "messages") {
        // data = [chunk, metadata] : on n'affiche que le texte du noeud "model_request"
        const [chunk, meta] = data as [any, any];
        if (meta.langgraph_node === "model_request" && typeof chunk.content === "string") process.stdout.write(chunk.content);
      } else {
        // updates : on repère les appels de tools décidés par le modèle
        for (const update of Object.values(data as Record<string, any>))
          for (const m of update?.messages ?? [])
            for (const c of m.tool_calls ?? []) console.log(`\n  ⚙️  ${c.name}(${JSON.stringify(c.args)})`);
      }
    }
    process.stdout.write("\n\n");
  }
} finally {
  rl.close();
  await mcp.close();
}
