# Motor espiritual: integrações separadas

O worker do Sites roda em Cloudflare com D1 (SQLite); não hospeda PyTorch, Ollama, PostgreSQL ou Langfuse. O motor central é TypeScript e usa o corpus público Almeida 1911 já licenciado e presente no produto. Não se substitui D1 nem os dados existentes.

## Ativação mínima
- Configure `GEMINI_API_KEY` como segredo do Site; `GEMINI_MODEL` pode ser definido (padrão gemini-3.5-flash-lite).
- Em modo gratuito, só os temas públicos exatos do catálogo são enviados ao Gemini. Relatos livres precisam da chave já existente da OpenAI ou do gateway privado. O marcado `GEMINI_DATA_MODE=paid-approved` só deve ser configurado após confirmar contratação, condições de tratamento de dados e política de privacidade. Nunca enviar relatos ou histórico a serviço que não os autorize.
- A busca integral pelo corpus conhecido, narrativa livre, validação de referências e comparação local de repetição não precisam da infraestrutura externa.

## Serviço opcional privado
Em máquina própria, Docker Compose, RAM suficiente e uma GPU/CPU adequada:
1. Configure segredos no ambiente do servidor: POSTGRES_PASSWORD (URL-safe), SPIRITUAL_SERVICE_TOKEN, LITELLM_MASTER_KEY. Não exponha as portas diretamente na internet.
2. Em `integrations/spiritual-service`, execute `docker compose up -d --build` e `docker compose exec ollama ollama pull qwen3:8b`.
3. Publique apenas endpoints autenticados via HTTPS privado. No Site, configure SPIRITUAL_SERVICE_URL/TOKEN e, para Ollama, LITELLM_URL/API_KEY e LITELLM_PRIVATE_MODEL=journey-private.
4. O serviço usa BGE-M3 (FlagEmbedding); EMBEDDING_BACKEND=sentence ativa Sentence Transformers. pgvector indexa apenas Bíblia pública, não relatos. Sem Postgres, usa vetores em memória. Histórico e relato para similaridade/consulta são somente inputs efêmeros; não registrar corpo nem fazer analytics de conteúdo.
5. Langfuse: configure LANGFUSE_URL/PUBLIC_KEY/SECRET_KEY em ambiente autorizado; a integração só envia metadados de operação. Não ativar captura automática dos corpos.
6. Promptfoo: `npx promptfoo eval -c integrations/evals/promptfooconfig.yaml`, com AGAPE_TEST_URL e AGAPE_TEST_SESSION para sessão de testes e relatos fictícios. A proteção nativa do Sites pode exigir acesso adicional.

## Fontes e referências
SOURCES.json registra os 11 projetos solicitados, distinguindo adaptadores implementados, configurações opcionais e fontes/referências ainda não incorporadas. Bible Data e Bible JSON/XML não são copiados indiscriminadamente: a licença do código não licencia todas as traduções. O corpus atual continua Almeida 1911 (BIBLE-SOURCES.json). BibleGraphRAG e Bible Semantic Search informam a expansão futura; o sidecar implementa a busca densa própria com BGE-M3, sem depender de traduções protegidas ou da API de embeddings de terceiros. Nenhum serviço opcional foi implantado ou ativado neste passo.

O importador `python integrations/import_bible.py` normaliza JSON de livros/versículos (Bible Data e Bible JSON/XML) ou XML simples por livro em um arquivo candidato. Requer identificação da edição, fonte, licença e confirmação explícita dos direitos. Não altera a edição ativa. Para memória contextual, o leitor pode optar por enviar até três reflexões recentes somente a um provedor habilitado para relatos pessoais, sem enviar memória ao Gemini gratuito.
