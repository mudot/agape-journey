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
- [ ] Configurar chave Gemini e confirmar uma geração real com tema público.
- [ ] Validar qualidade de relatos, memória semântica e citações em produção após ativação; calibrar limiares.
- [ ] Implantar e ativar os serviços opcionais em infraestrutura própria.
- [ ] Auditar licenças e incorporar fontes Bible Data/Bible JSON/XML; avaliar grafos de conhecimento BibleGraphRAG e referência Bible Semantic Search.
- [x] Memória de até três reflexões recentes por opção explícita do leitor, excluída do Gemini gratuito.
- [x] Importador isolado de edições candidatas JSON/XML com registro de licença; não substitui o corpus ativo.
- [x] Build de produção e verificação mínima local do motor: 128 intervalos, 26 capítulos, rejeição de referência inválida, repetição literal e roteamento de dados pessoais.
