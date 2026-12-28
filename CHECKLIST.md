# Checklist mestre — Ágape Journey

## 1. MVP e vídeos
- [x] Interface responsiva em português; geração temática e fallback identificado.
- [x] Estrutura completa: versículo, título, reflexão, estudo, vídeos e fontes.
- [x] Catálogo de 30 vídeos reais, miniaturas e player na própria tela.
- [x] Busca local por tema e endpoint oficial YouTube Data API v3 implementados.
- [x] Publicações v1 e v2 no Sites confirmadas em 25/12/2026.
- [x] Prévia: miniaturas e controles do player exibidos; reprodução contínua não confirmada.

## 2. Experiência profissional de leitura
- [x] Layout centrado em leitura, navegação compacta, sumário e seção de estudo.
- [x] Modo escuro/claro e tamanho da fonte persistentes, verificados na prévia.
- [x] Favoritos, filtro de salvos e anotações locais por devocional.
- [x] Anotações persistentes confirmadas após recarregar a prévia e reabrir o tema.
- [x] Texto bíblico real: 26 capítulos da Almeida 1911 (domínio público) incluídos localmente; todas as 50 referências testadas sem rede.
- [x] Geração com IA: endpoint de servidor, validação de estrutura e referências do catálogo, fallback local implementados.

## 3. Ativação final
- [x] Configurar OPENAI_API_KEY como segredo no servidor e republicar.
- [x] Confirmar geração dinâmica via API real: HTTP 200, status ok, origem ai, Romanos 12:12, em 26/12/2026.
- [ ] Ativar e testar busca YouTube em tempo real com YOUTUBE_API_KEY.
- [x] Sincronizar a versão 3 no repositório privado mudot/agape-journey; integridade verificada.
- [x] Configurar sincronização agendada Sites → GitHub a cada hora com proteção de revisão; primeira execução agendada ainda não observada.
- [ ] Avaliar Instagram/Dailymotion após confirmar credenciais e suporte a incorporação.

Critério: marcar apenas itens com evidência de implementação ou teste.


## 4. Contas e Jornada 365
- [x] Implementar perfil e isolamento por usuário no banco D1; preservar a proteção nativa do Site.
- [x] Implementar biblioteca e anotações na nuvem, importação voluntária de dados locais.
- [x] Implementar 365 dias temáticos, geração sob demanda, armazenamento e progresso.
- [x] Implementar autenticação na API de IA e limite inicial de 20 solicitações por conta/dia (UTC).
- [x] Teste local da API com SQLite e duas identidades simuladas: autenticação, biblioteca, anotações, dia 365, progresso e isolamento.
- [x] Teste em prévia: criação anual, 12 períodos, conclusão e persistência local após recarregar.
- [ ] Validar contas autenticadas reais e persistência entre dispositivos antes de abrir ao público.
- [ ] Preparar PWA instalável, política de privacidade, exclusão/exportação dos dados e proteção de custos global.
- [ ] Publicar site de apresentação e abrir o aplicativo ao público após validação.

## 5. Identidade Ágape Journey
- [x] Nova marca, paleta escura grafite com detalhes âmbar, navegação responsiva com menu inferior, ícones SVG e transições que respeitam movimento reduzido.
- [x] Cadastro por e-mail e senha, sessões revogáveis, migração pela identidade nativa autenticada e hash scrypt.
- [x] Teste local de cadastro, login, logout, senha incorreta, salt, cookies seguros, expiração, isolamento e limite de tentativas.
- [x] Validar prévia desktop das telas de leitura, modo escuro, formulário de cadastro e Jornada 365.
- [x] Teste no Worker compilado (D1 efêmero): cadastro, login, logout, biblioteca, anotações e dia 365 persistidos.
- [x] Atualizar a automação para mudot/agape-journey preservando a frequência horária.
- [ ] Confirmar e-mail e recuperar senha com provedor de e-mail transacional antes de abrir cadastro público.
- [ ] Testar persistência e fluxo completo em dois dispositivos reais.

## 6. Leitor, comunidade e calendário
- [x] Configurações do perfil: nome, foto privada, troca de e-mail e senha com senha atual e revogação de sessões anteriores.
- [x] Personalização de leitura: quatro famílias tipográficas, cinco tamanhos, entrelinhas, espaço entre parágrafos, fundo e largura; sincronização na conta.
- [x] Histórico de novos devocionais, separado dos favoritos, com lista, calendário e contagem por dia.
- [x] Marca-texto e sublinhado por seleção nativa, persistidos por usuário e devocional; conferência do marca-texto por arraste na prévia.
- [x] Link compartilhável revogável, sem anotações ou marcações pessoais; editor original de Stories com três fundos fotográficos, fundo minimalista e exportação PNG 1080 × 1920.
- [x] Grupos privados por convite, leituras compartilhadas, acompanhamento individual e progresso agregado.
- [x] Calendário cristão ocidental com datas fixas e móveis, incluindo Natal, Páscoa, Pentecostes, Advento e Reforma.
- [x] Endpoint de sugestões a partir de termos em alta no Google Trends Brasil, com fallback editorial identificado; disponibilidade da fonte externa depende da rede.
- [x] Teste do Worker compilado com D1 e R2 efêmeros: perfil, foto, histórico, marcações isoladas, compartilhamento, permissões dos grupos, progresso, senha/e-mail.
- [x] Prévia desktop: configurações, história por calendário, sugestão de Natal, seleção por arraste, marca-texto, editor de Stories.
- [ ] Validação em celular físico, compartilhamento nativo com Instagram e teste de grupos entre usuários reais após liberação de acesso.

## 7. Motor contextual (novo)
- [x] Campo de relato livre até 4.000 caracteres e autorização para processamento pessoal.
- [x] Composição contextual com seleção de intervalos reais do corpus, sem tema obrigatório para IA.
- [x] Adaptador Gemini e política de uso restrita a temas públicos no modo gratuito.
- [x] Validação local de referência e texto, comparação textual com histórico da própria conta e uma tentativa de regeneração.
- [x] Não substituir silenciosamente relato pessoal por reflexão temática; busca de vídeos limitada a temas públicos.
- [x] Registro de integrações e implementação opcional de gateway LiteLLM/Ollama, serviço BGE-M3/Sentence Transformers/pgvector, Langfuse sem conteúdo e configuração Promptfoo.
- [x] Configurar chave Gemini (confirmada no ambiente do Sites).
- [ ] Confirmar uma geração real com tema público.
- [ ] Validar qualidade de relatos, memória semântica e citações em produção após ativação; calibrar limiares.
- [ ] Implantar e ativar os serviços opcionais em infraestrutura própria.
- [x] Auditar e incorporar Bíblia Livre do Bible Data; ampliar importadores JSON/XML, parser BibleGraphRAG e fluxo semântico independente.
- [x] Memória de até três reflexões recentes por opção explícita do leitor, excluída do Gemini gratuito.
- [x] Importador isolado de edições candidatas JSON/XML com registro de licença; não substitui o corpus ativo.
- [x] Build de produção e verificação mínima local do motor: 128 intervalos, 26 capítulos, rejeição de referência inválida, repetição literal e roteamento de dados pessoais.

## 8. Experiência de interação e ampliação do motor contextual
- [x] Efeito de luz radial acompanhando o cursor, com eventos delegados para menus, botões e caixas de seleção; painéis de conteúdo excluídos; foco por teclado, toque e movimento reduzido.
- [x] Bíblia Livre do Bible Data importada: 66 livros, 1.189 capítulos, 31.102 versículos; CC BY 4.0 BR e atribuição; teste de passagens e opção no leitor.
- [x] Recuperação contextual em duas etapas com capítulos de todo o cânon, expansão de contexto, grafo local de referências cruzadas e validação contra corpus exato; testes locais e Gemini simulado.
- [x] Parser MIT original de BibleGraphRAG incorporado; exportação validada de 31.102 registros; integração local de perícopes/referências.
- [x] Suporte aos esquemas JSON e XML de thiagobodruk/bible e Bible Data, sem redistribuição não autorizada.
- [x] Gemini API key confirmada configurada; roteamento gratuito restrito a temas públicos.
- [x] Implementação dos backends Sentence Transformers/BGE-M3, índice persistente pgvector e recuperação semântica privada; dependem de host externo.
- [x] Langfuse OTLP com metadados mínimos; Promptfoo configuração de seis casos de avaliação.
- [ ] Validar geração real Gemini, avaliar qualidade contextual com Promptfoo no ambiente autorizado.
- [ ] Implantar e conectar serviços externos LiteLLM, Ollama, Sentence Transformers/BGE-M3, pgvector e Langfuse; validar o funcionamento de cada stack.
- [ ] Implantar extração completa do upstream BibleGraphRAG em infraestrutura própria, se necessária; avaliar licenças dos textos adicionais.


## 9. Recuperação híbrida local e refinamento visual
- [x] Restringir o efeito de luz a controles interativos (menus, botões, seleção); remover dos painéis, campos de texto e áreas de leitura.
- [x] Importar e validar grafo derivado de 66 livros: 34.826 conexões, licença CC BY-SA e atribuição próprias.
- [x] Gerar índice latente LSA-96 de 4.892 passagens e executar busca vetorial dentro do Worker, combinada à interpretação do modelo.
- [x] Estender testes offline, modos de recuperação persistidos e configuração Promptfoo.
- [ ] Avaliar resultados reais em produção e implantar serviços neurais dedicados se houver infraestrutura autorizada.

## 10. Ativação gratuita
- [x] Agente de saída, fila assíncrona AES-GCM, escopo de conta, validade e lease; fluxo simulado em SQLite com validação.
- [x] Compose local de custo por chamada zero (LiteLLM/Ollama, perfil FlagEmbedding/Sentence Transformers e pgvector), sem portas publicadas.
- [x] Schema, seed e cliente HTTP opcionais de pgvector em Supabase Free, só dados bíblicos públicos.
- [x] Métricas D1 sem conteúdo e limite de exportação Langfuse Hobby.
- [x] Perfil Promptfoo com casos fictícios e alias local, trava de custo free-only.
- [ ] Conectar host do proprietário, configurar segredo e verificar disponibilidade real de Ollama/LiteLLM.
- [x] Conectar projeto gratuito Supabase pgvector e verificar resultados reais (5 passagens, HTTP 200).
- [x] BGE-M3 Workers AI: reranqueamento neural online confirmado; índice Python dedicado ainda opcional/offline.
- [x] Conectar projeto Langfuse Hobby e validar exportação protegida.
- [ ] Executar Promptfoo no host local e calibrar qualidade; nenhum teste real pago nesta etapa.

## 11. Workers AI (Cloudflare Free)
- [x] Conta Workers Free verificada no dashboard, token limitado a Workers AI Read/Edit, configuração server-only.
- [x] Adaptador Llama 3.3 70B e BGE-M3 com orçamento D1 diário e restrição de fallback pago; aviso sem confirmação adicional.
- [x] Produção v19: Cloudflare REST e reranqueamento BGE-M3 confirmados por diagnóstico protegido (HTTP 200); primeiro rascunho reprovado pelo validador.
- [x] Produção v20: diagnóstico protegido HTTP 200, connected=true, validDraft=true, embeddings=true, referência Tiago 1:16-21, recuperação bge-m3-hybrid-graph; relato fictício, sem histórico real.

## 12. Avaliação e laboratório em nuvem (GitHub)
- [x] Conta GitHub Free autenticada; orçamento Actions US$ 0 com bloqueio de excedente confirmado; repositório existente privado.
- [x] Endpoint de avaliação separado, casos fictícios fixos, trava atômica diária, mesmos modelo/recuperação/validador, sem dados de contas.
- [x] Workflow Promptfoo com avaliação de produção e comparação de narrativas semelhantes, sem modelo avaliador pago; laboratório manual de modelos reais.
- [x] Laboratório GitHub run 52197976907: execução real de Sentence Transformers e FlagEmbedding (1.024 dimensões, 2 pares relevantes cada) e inferência LiteLLM → Ollama Qwen3 0.6B, ambos jobs concluídos com sucesso.
- [x] Endpoint de avaliação publicado v21, autenticação e allowlist verificadas (HTTP 401 sem token / 400 caso inválido com token).
- [x] Workflow Promptfoo ativo, duas credenciais restritas cadastradas como secrets; primeiro run detectou caminho relativo inválido e foi corrigido no GitHub.
- [x] Execução Promptfoo corrigida 52198233705: 3/3 casos fictícios aprovados (100%), validação de referências, BGE-M3 e comparação antirrepetição; ambos steps concluídos com sucesso.
- [ ] Gateway Ollama/LiteLLM sempre disponível para visitantes: não é requisito da geração online ativa; aguarda host gratuito permanente compatível.
