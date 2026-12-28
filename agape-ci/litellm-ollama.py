"""Real, isolated model inference through LiteLLM → local Ollama in a temporary
GitHub-hosted runner. No commercial providers, no production tokens/relatos."""
import os
import litellm
litellm.telemetry = False
litellm.drop_params = True
result = litellm.completion(
 model="ollama_chat/qwen3:0.6b",
 api_base="http://127.0.0.1:11434",
 messages=[{"role":"user","content":"Em português, escreva uma frase curta e original sobre ajudar alguém. /no_think"}],
 timeout=120,max_tokens=160,temperature=0.5,num_retries=0,think=False
)
text=result.choices[0].message.content
assert isinstance(text,str) and text.strip(), "Empty local inference"
print("LiteLLM and Ollama: real ephemeral CPU inference passed.",flush=True)
if os.getenv("GITHUB_STEP_SUMMARY"):
 with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf-8") as f:
  f.write("- LiteLLM → Ollama: inferência real de Qwen3 0,6B no runner, sem API paga.\n")
