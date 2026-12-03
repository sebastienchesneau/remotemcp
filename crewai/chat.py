import os
from pathlib import Path

from dotenv import load_dotenv
from crewai import Agent, Crew, LLM, Task
from crewai_tools import MCPServerAdapter

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

MCP_URL = os.getenv("MCP_URL", "http://localhost:3000/mcp")
MODEL = os.environ["MODEL"]  # ex: openrouter/deepseek/... (format LiteLLM, utilisé tel quel)
PROVIDER = os.getenv("OPENROUTER_PROVIDER")

llm = LLM(
    model=MODEL,
    api_key=os.environ["OPENROUTER_API_KEY"],
    extra_body={"provider": {"only": [PROVIDER]}} if PROVIDER else None,
    stream=True,
)

# Client MCP (Streamable HTTP) -> tools CrewAI
with MCPServerAdapter({"url": MCP_URL, "transport": "streamable-http"}) as tools:
    print(f"🔧 Tools MCP chargés : {', '.join(t.name for t in tools)}")
    print('Tapez une demande (ex: "combien font 123 + 456 ?"), "exit" pour quitter.\n')

    assistant = Agent(
        role="Assistant",
        goal="Répondre à l'utilisateur, en utilisant les tools pour toute addition",
        backstory="Tu es un assistant concis. Utilise les tools disponibles pour toute addition.",
        tools=tools,
        llm=llm,
        verbose=False,
    )

    history: list[str] = []  # CrewAI n'a pas de chat natif : on rejoue l'historique dans la tâche
    while True:
        user = input("Vous > ").strip()
        if not user:
            continue
        if user == "exit":
            break

        context = "\n".join(history)
        task = Task(
            description=f"Conversation précédente :\n{context or '(aucune)'}\n\nDemande actuelle : {user}",
            expected_output="Une réponse claire et concise à la demande actuelle.",
            agent=assistant,
        )
        result = Crew(agents=[assistant], tasks=[task], verbose=False).kickoff()

        print(f"Assistant > {result.raw}\n")
        history += [f"Utilisateur : {user}", f"Assistant : {result.raw}"]
