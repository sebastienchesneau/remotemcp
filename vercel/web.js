import express from "express";
import { generateText, isStepCount } from "ai";
import { model } from "./model.js";
import { createMCPClient } from "@ai-sdk/mcp";

const MCP_URL = process.env.MCP_URL || "http://localhost:3000/mcp";
const PORT = process.env.WEB_PORT || 3001;

const app = express();
app.use(express.json());
app.use(express.static("public"));

// Le client garde l'historique (messages du SDK) et le renvoie à chaque tour
app.post("/api/chat", async (req, res) => {
  const mcpClient = await createMCPClient({ transport: { type: "http", url: MCP_URL } });
  try {
    const messages = req.body.messages;
    const result = await generateText({
      model: model,
      system: "Tu es un assistant. Utilise les tools disponibles pour toute addition.",
      messages,
      tools: await mcpClient.tools(),
      stopWhen: isStepCount(10), // boucle agentique : modèle -> tool MCP -> modèle
    });
    res.json({
      text: result.text,
      toolCalls: result.steps.flatMap((s) => s.toolCalls.map((c) => ({ name: c.toolName, input: c.input }))),
      messages: [...messages, ...result.responseMessages],
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    await mcpClient.close();
  }
});

app.listen(PORT, () => console.log(`💬 Chat web prêt sur http://localhost:${PORT}`));
