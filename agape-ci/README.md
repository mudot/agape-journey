# Ágape Journey — CI cloud (GitHub Free)
This isolated CI directory is deployed to the existing private mudot/agape-journey repository.
Do not share user reports, history, the database or model-provider credentials with runners.
- **Qualidade contextual**: calls three predefined fictitious cases through the production
  Site, with a scoped evaluation secret and a platform access secret. The same canonical
  validation and BGE-M3 pipeline are used; one evaluation per case and prompt version per UTC day, caches
  only fictitious results for seven days. Evaluations do not start once 4,250 neurons
  of the application's 8,500-neuron daily budget are reserved. No paid judge or fallback.
  GitHub weekly schedule and manual runs, max 12 minutes. The summary and fixed fictional outputs appear in CI logs for human editorial review; no personal input is permitted;
  the CI result is structural and novelty validation, not a theological/editorial score.
- **Laboratório de modelos**: manual runs only; independent CPU runner jobs for
  Sentence Transformers + FlagEmbedding/BGE-M3 (actual embeddings and semantic ranking),
  and LiteLLM → Ollama/Qwen3 0.6B (actual model call). Max 25 + 15 standard runner minutes
  per run. No production secrets, no public port, no stored artifacts or datasets.
  These ephemeral jobs do not serve visitor requests. Cloudflare remains the production
  provider; the tiny Qwen3 is an engineering verification model, not a replacement.
- GitHub Free account budget is $0 with overage blocked; private repository retained.
- Required repo Action secrets: AGAPE_SITE_ACCESS_TOKEN, AGAPE_EVAL_TOKEN. Never commit.
- Passages in neural.py are excerpts of Bíblia Livre (BLIVRE, CC BY 4.0 BR),
  Filipenses 4:6–7, Gênesis 1:1–2, Romanos 12:17–18. Source: https://ebible.org/details.php?id=porbr2018.

### Evidência da primeira execução
- Laboratório: https://github.com/mudot/agape-journey/actions/runs/52197976907 — os dois jobs passaram.
  Sentence Transformers e FlagEmbedding geraram vetores BGE-M3 de 1024 dimensões,
  com dois pares de ranking corretos cada; LiteLLM realizou uma inferência real por Ollama.
- Avaliação: https://github.com/mudot/agape-journey/actions/runs/52198233705 — execução corrigida
  do Promptfoo concluída com sucesso (3/3 casos, 100%, verificação de diferença textual aprovada). A versão 21 do Site está publicada e recusa requisições
  sem token e fixtures não cadastradas.
