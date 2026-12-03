import { createOpenRouter } from "@openrouter/ai-sdk-provider";

// Variables lues dans .env : OPENROUTER_API_KEY, MODEL, OPENROUTER_PROVIDER
const { OPENROUTER_API_KEY, MODEL, OPENROUTER_PROVIDER } = process.env;

if (!OPENROUTER_API_KEY || !MODEL) {
  console.error("OPENROUTER_API_KEY et MODEL doivent être définies (voir .env)");
  process.exit(1);
}

const openrouter = createOpenRouter({ apiKey: OPENROUTER_API_KEY });

// "openrouter/deepseek/xxx" -> "deepseek/xxx" (l'ID attendu par OpenRouter)
const modelId = MODEL.replace(/^openrouter\//, "");

export const model = openrouter.chat(
  modelId,
  OPENROUTER_PROVIDER ? { provider: { only: [OPENROUTER_PROVIDER] } } : {}
);
