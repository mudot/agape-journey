# Ágape Journey — infraestrutura sem assinatura adicional (dezembro de 2026)

## Arquitetura recomendada

O Site publicado mantém seus dados em D1; um computador Windows com Docker Desktop/WSL2 ou uma VM Linux mantida pelo proprietário executa o stack local. Nenhuma porta do Ollama, LiteLLM ou PostgreSQL precisa ser publicada. O agente inicia apenas conexões HTTPS de saída para o Site. A fila D1 tem até seis trabalhos, é criptografada com AES-GCM (chave derivada de segredo aleatório), tem escopo por conta, lease de entrega e validade de 15 minutos. Ao obter o resultado, cancelar ou expirar, o trabalho é removido (o próximo poll/heartbeat limpa trabalhos expirados). Serviços não registram conteúdo de relatos; a memória opcional só vai para o prompt quando a pessoa opta por usá-la. O próprio computador processa o texto: precisa permanecer ligado e deve estar sob controle do operador.

Não há garantia de geração instantânea em CPU; Qwen3 4B foi escolhido para reduzir RAM. Recomendação inicial: 16 GB de RAM, armazenamento livre suficiente para imagens e modelos (aprox. 25–40 GB), conexão estável; em máquinas menores, iniciar sem o perfil neural. Computação própria tem consumo elétrico/data, embora os programas e os modelos não tenham tarifa por chamada. O modelo local pode ter qualidade menor que o gerador comercial; avaliar resultados antes de trocar o padrão.

## 1. Setup no computador do operador

Pré-requisito: Docker Engine/Compose ou Docker Desktop dentro dos requisitos de uso gratuito da edição, Python 3 e acesso ao repositório privado. **Não abra portas públicas, não coloque o arquivo .env em Git e não envie segredos em chat.**

1. Obtenha de forma segura a credencial de acesso de serviço do próprio Site (Sites, header `OAI-Sites-Authorization`). A credencial existente é suficiente; não há motivo para rotacioná-la. Para uma instalação acompanhada, forneça acesso autorizado ao host para que os segredos sejam provisionados em um canal seguro.
2. No diretório `integrations/free-stack`, execute `python prepare.py`. Ele gera um arquivo local ignorado pelo Git. Em seguida, configure o valor de `AGAPE_BRIDGE_TOKEN` no ambiente **secreto** do Site e publique uma nova versão.
3. Inicie primeiro o gerador:

   ```bash
   docker compose --env-file .env.free up -d
   docker compose --env-file .env.free logs -f relay
   ```

   O modelo Qwen3 4B é baixado pelo serviço de inicialização. O relay só se anuncia disponível após detectar o modelo no Ollama e o alias local no LiteLLM. No perfil padrão, não existe nenhum provedor comercial nem fallback. O Site prefere o relay online para relatos pessoais.

4. Ative o perfil neural completo quando a máquina tiver capacidade:

   ```bash
   docker compose --env-file .env.free --profile neural up -d
   docker compose --env-file .env.free logs -f semantic
   ```

   O primeiro índice de BGE-M3 pode demorar em CPU. O perfil usa PostgreSQL + pgvector local; o conteúdo indexado é exclusivamente BLIVRE. Se `EMBEDDING_BACKEND=flag`, usa FlagEmbedding/BGE-M3; para testar Sentence Transformers com o mesmo modelo, configure `EMBEDDING_BACKEND=sentence` e recrie o serviço semantic. São backends alternativos (não é necessário duplicar modelos na RAM). O relay verifica o status antes de reivindicar trabalhos. A ausência do perfil neural não bloqueia a geração: o gerador local faz a seleção contextual, com busca LSA e referências cruzadas no Site.

5. Para avaliar qualidade com seis relatos fictícios, sem chamar APIs pagas:

   ```bash
   docker compose --env-file .env.free --profile eval run --rm eval
   ```

   O perfil instala Promptfoo e tsx dos registros oficiais e usa somente o alias local. Não configure chave OpenAI/Gemini no contêiner de avaliação. O comando `npm run test:free-infra` executa o teste de regressão sem nenhum modelo ou API. O teste real do modelo e o Docker Compose dependem do host; não foram iniciados no ambiente de publicação.

## 2. Servidor em nuvem gratuito (opcional)

Oracle Cloud Always Free oficialmente oferece, neste momento, 1.500 OCPU-h e 9.000 GB-h mensais para VM A1 (equivalente a 2 OCPU e 12 GB). A disponibilidade depende da região e instâncias ociosas podem ser retomadas. Não converter para Pay As You Go nem criar recursos fora da marca Always Free. Inscrição pode envolver verificação de cartão. O mesmo compose funciona conceitualmente em Linux ARM64, mas as imagens, dependências Python e desempenho precisam ser verificados antes de ativação. Não use Hugging Face Spaces como garantia de hospedagem grátis: a documentação atual declara que criar Spaces Gradio/Docker exige um plano pago, ainda que CPU Basic não tenha custo horário.

Fontes oficiais:
- https://docs.oracle.com/pt-br/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- https://huggingface.co/docs/hub/spaces-overview
- https://docs.github.com/en/billing/concepts/product-billing/github-actions

O repositório privado não foi tornado público e nenhum runner GitHub-hosted foi iniciado. Minutos de Actions em repos privados podem ser cobrados quando a franquia termina; o agente local não usa Actions.

## 3. pgvector hospedado gratuitamente (alternativa separada)

O Supabase Free inclui banco PostgreSQL de 500 MB; projetos podem pausar por inatividade. Use `supabase/schema.sql` em projeto gratuito confirmado. Configure localmente SUPABASE_URL e SUPABASE_SERVER_KEY e rode `python supabase/seed.py` para gravar os 4.892 vetores LSA públicos. A API HTTP do Site é opcional e apenas para temas exatos e públicos do catálogo: jamais envia relato, histórico ou embedding de relato a esse banco. O banco de usuários permanece D1. Preferencialmente, aplique `supabase/scoped-access.sql` substituindo o marcador somente pelo SHA-256 do token aleatório; configure `SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_INDEX_TOKEN` como valores do servidor (o token é segredo). O RPC é SECURITY INVOKER e o RLS exige o header específico. Para seed pelo conector SQL, use `supabase/seed_sql.py --offset 0 --limit 400` e os batches seguintes. A chave administrativa não é necessária no Site com esse mecanismo. O projeto Supabase gratuito `agape-journey` foi criado em São Paulo (sa-east-1); 4.892 vetores de 96 dimensões abrangendo 1.189 capítulos foram inseridos. O banco continua exclusivo para o índice bíblico, com RLS. Para verificar a conexão do servidor sem chamar Gemini ou OpenAI, acesse `/api/devotional?check=pgvector`; `pgvectorPublicCheck.connected` deve ser true. Não há fallback pago na integração do índice; se a base pausar ou ficar indisponível, a busca semântica local permanece disponível.

https://supabase.com/kb/faqs/platform/free-postgres-for-side-projects
https://supabase.com/docs/guides/database/extensions/pgvector

## 4. Langfuse Hobby

Crie projeto Hobby sem cartão, com 50.000 unidades/mês e acesso de 30 dias. Configure LANGFUSE_URL (endpoint do projeto), LANGFUSE_PUBLIC_KEY e LANGFUSE_SECRET_KEY como segredos do Site. O Worker já registra totais por dia, provedor, modo de recuperação, resultado e duração no D1, independentemente de Langfuse. A exportação opcional OTLP transmite somente metadados operacionais e está limitada a 15.000 spans deste aplicativo por mês; não transmite conteúdo, embeddings, identidade ou histórico. A franquia total também depende de outras aplicações na mesma conta. Não fazer upgrade pago. O projeto dedicado Ágape Journey está na região EU do Langfuse, dentro do plano Hobby. A credencial de aplicação é restrita e armazenada como segredo do Site. O diagnóstico de ingestão é acessível somente com o token secreto do operador e consome a mesma franquia de spans; envia um trace sintético claramente identificado, sem dados de usuário.

https://langfuse.com/pricing

## 5. Trava de custo

`AGAPE_AI_COST_MODE=free-only` bloqueia OpenAI, gateways externos e Gemini com plano não confirmado; `AGAPE_GEMINI_FREE_CONFIRMED=true` deve ser definido **somente** após o proprietário confirmar que a chave está num projeto gratuito sem billing. No modo estrito, Gemini recebe somente temas públicos do catálogo e a geração pessoal usa o Workers AI gratuito autorizado, ou o relay privado quando online. Nenhum fallback silencioso para API paga. Sem provedor gratuito disponível, um relato pessoal é recusado em vez de gerar custo. O modo padrão mantém os provedores já configurados para não interromper o uso existente; não executamos chamadas pagas de teste. A ativação estrita é decisão do proprietário.

### Cloudflare Workers AI (sem computador ligado)
O adaptador REST usa Llama 3.3 70B FP8 Fast e BGE-M3 multilíngue de 1024 dimensões no Workers Free. O Gemini gratuito continua restrito aos temas públicos predefinidos. Relatos são enviados ao Workers AI somente com provedor autorizado; sem AI Gateway, sem registrar conteúdo no Langfuse ou no Supabase. O BGE-M3 reordena candidatos bíblicos localmente recuperados, não substitui o índice Supabase LSA-96. Uso reservado atomicamente em D1 (8.500 neurons/dia UTC; sem fallback pago); a franquia da conta Free é 10.000/dia. Limite do provedor e orçamento próprio podem encerrar o uso antes da meia-noite UTC. O modelo da nuvem substitui a necessidade de executar FlagEmbedding/Ollama para este fluxo, não instala os pacotes Python ou o gateway local.

### GitHub Actions — laboratório sem computador ligado
Veja `agape-ci/README.md`. Avaliação Promptfoo com dados sintéticos usa o endpoint de produção protegido, compartilhando a trava de custo. Os componentes Python e Ollama são executados sob demanda em runners efêmeros (não como serviços de produção), sem relatos reais ou credenciais de provedores.
